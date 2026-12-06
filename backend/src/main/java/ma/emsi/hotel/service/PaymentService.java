package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.PaymentDtos;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.repository.*;
import ma.emsi.hotel.repository.UserRepository;
import ma.emsi.hotel.repository.ClientRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final PaymentEventRepository events;
    private final ReservationRepository reservations;
    private final UserRepository users;
    private final ClientRepository clients;
    private final InvoiceService invoices;
    private final PaymentGateway gateway;

    @Value("${hotel.payment.deposit-percent:30}")
    private BigDecimal depositPercent;

    public PaymentDtos.PaymentView createClient(Long reservationId, Long customerId, String idempotencyKey,
                                                 PaymentDtos.CreateRequest request) {
        if (request.method() != PaymentMethod.CARD)
            throw new BadRequestException("Le client doit utiliser un paiement par carte");
        Reservation reservation = loadLocked(reservationId);
        assertOwner(reservation, customerId);
        return create(reservation, idempotencyKey, request, false);
    }

    public PaymentDtos.PaymentView createStaff(Long reservationId, String idempotencyKey,
                                                PaymentDtos.CreateRequest request) {
        Reservation reservation = loadLocked(reservationId);
        PaymentDtos.PaymentView result = create(reservation, idempotencyKey, request, true);
        Payment payment = payments.findById(result.id()).orElseThrow();
        return view(payment, reservation);
    }

    private PaymentDtos.PaymentView create(Reservation reservation, String idempotencyKey,
                                           PaymentDtos.CreateRequest request, boolean staff) {
        validateDepositPercent();
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 100)
            throw new BadRequestException("L'en-tête Idempotency-Key est obligatoire (100 caractères maximum)");
        Payment existing = payments.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing != null) {
            if (!existing.getReservation().getId().equals(reservation.getId()))
                throw new ConflictException("Cette clé d'idempotence est déjà utilisée");
            return view(existing, reservation);
        }
        if (reservation.getStatus() == ReservationStatus.CANCELED
                || reservation.getStatus() == ReservationStatus.CHECKED_OUT)
            throw new ConflictException("Cette réservation n'accepte plus de paiement");
        if (reservation.getStatus() == ReservationStatus.CHECKED_IN)
            throw new ConflictException("Le solde doit être réglé avant le check-in");
        BigDecimal total = invoices.calculate(reservation).total();
        BigDecimal succeeded = paidAmount(reservation.getId());
        BigDecimal pending = payments.findAllByReservationIdAndStatus(reservation.getId(), PaymentState.PENDING)
                .stream().map(Payment::getAmount).reduce(ZERO, BigDecimal::add);
        BigDecimal available = money(total.subtract(succeeded).subtract(pending));
        if (available.signum() <= 0) throw new ConflictException("Un paiement est déjà en cours ou le total est réglé");

        BigDecimal amount = request.paymentOption() == PaymentOption.DEPOSIT
                ? money(total.multiply(depositPercent).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP)
                    .subtract(succeeded.add(pending)).max(ZERO).min(available))
                : available;
        if (amount.signum() <= 0) throw new ConflictException("L'acompte prévu est déjà intégralement réglé");

        Payment payment = new Payment();
        payment.setReservation(reservation);
        payment.setAmount(amount);
        payment.setMethod(request.method());
        payment.setPaymentOption(request.paymentOption());
        payment.setIdempotencyKey(idempotencyKey);
        payment.setStatus(staff && request.method() != PaymentMethod.CARD
                ? PaymentState.SUCCEEDED : PaymentState.PENDING);
        payment.setGatewayReference(request.method() == PaymentMethod.CARD
                ? gateway.createPaymentIntent(payment) : "manual_" + UUID.randomUUID());
        payment = payments.saveAndFlush(payment);
        if (payment.getStatus() == PaymentState.SUCCEEDED) updateReservationPaymentStatus(reservation);
        return view(payment, reservation);
    }

    public PaymentDtos.PaymentView confirm(Long paymentId, Long customerId, String testCardNumber) {
        if (testCardNumber == null || testCardNumber.length() > 32)
            throw new BadRequestException("Carte de test invalide");
        Payment payment = findPayment(paymentId);
        Reservation reservation = loadLocked(payment.getReservation().getId());
        payment = findPaymentForUpdate(paymentId);
        if (customerId != null) assertOwner(payment.getReservation(), customerId);
        if (payment.getMethod() != PaymentMethod.CARD) throw new ConflictException("Ce paiement n'est pas par carte");
        if (payment.getStatus() != PaymentState.PENDING) throw new ConflictException("Ce paiement n'est plus en attente");
        if (reservation.getStatus() == ReservationStatus.CANCELED
                || reservation.getStatus() == ReservationStatus.CHECKED_OUT)
            throw new ConflictException("La réservation n'accepte plus de paiement");
        try {
            applyGatewayResult(payment, gateway.confirm(payment, testCardNumber));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Carte de test inconnue");
        }
        return view(payment, payment.getReservation());
    }

    public synchronized boolean processWebhook(PaymentDtos.WebhookEvent event) {
        if (event == null || event.event_id() == null || event.event_id().isBlank()
                || event.event_id().length() > 100 || event.type() == null || event.payment_id() == null)
            throw new BadRequestException("Evenement webhook invalide");
        if (events.existsByEventId(event.event_id())) return false;
        if (event.status() != PaymentState.SUCCEEDED && event.status() != PaymentState.FAILED)
            throw new BadRequestException("Statut webhook invalide");
        String expectedType = event.status() == PaymentState.SUCCEEDED ? "payment.succeeded" : "payment.failed";
        if (!expectedType.equals(event.type()))
            throw new BadRequestException("Type d'événement webhook invalide");
        Payment candidate = findPayment(event.payment_id());
        Reservation reservation = loadLocked(candidate.getReservation().getId());
        Payment payment = findPaymentForUpdate(event.payment_id());
        if (payment.getStatus() != PaymentState.PENDING)
            throw new ConflictException("Transition de paiement invalide");
        if (reservation.getStatus() == ReservationStatus.CANCELED
                || reservation.getStatus() == ReservationStatus.CHECKED_OUT)
            throw new ConflictException("La réservation n'accepte plus de paiement");
        PaymentEvent paymentEvent = new PaymentEvent();
        paymentEvent.setEventId(event.event_id());
        paymentEvent.setType(event.type());
        try {
            events.saveAndFlush(paymentEvent);
        } catch (DataIntegrityViolationException e) {
            return false;
        }
        applyGatewayResult(payment, event.status());
        return true;
    }

    public PaymentDtos.RefundView refund(Long paymentId, String reason) {
        Payment candidate = findPayment(paymentId);
        loadLocked(candidate.getReservation().getId());
        Payment payment = findPaymentForUpdate(paymentId);
        if (payment.getStatus() != PaymentState.SUCCEEDED
                && payment.getStatus() != PaymentState.PARTIALLY_REFUNDED)
            throw new ConflictException("Seul un paiement encaissé peut être remboursé");
        Refund pending = pendingRefund(paymentId);
        if (pending != null) return refundView(pending);
        BigDecimal alreadyRefunded = refundedAmount(paymentId);
        BigDecimal remaining = money(payment.getAmount().subtract(alreadyRefunded));
        if (remaining.signum() <= 0) throw new ConflictException("Ce paiement est déjà intégralement remboursé");
        return performRefund(payment, remaining, reason);
    }

    public List<PaymentDtos.PaymentView> forReservation(Long reservationId) {
        Reservation reservation = reservations.findById(reservationId)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", reservationId));
        return payments.findAllByReservationIdOrderByCreatedAtDesc(reservationId).stream()
                .map(payment -> view(payment, reservation)).toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentDtos.PaymentView> forCustomer(Long customerId) {
        return payments.findAllByReservationClientIdOrderByCreatedAtDesc(customerId).stream()
                .map(payment -> view(payment, payment.getReservation())).toList();
    }

    @Transactional(readOnly = true)
    public Long customerId(String username) {
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", username));
        if (user.getRole() != Role.CLIENT)
            throw new ResourceNotFoundException("Profil client", username);
        return clients.findByUserId(user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Profil client", username)).getId();
    }

    public void cancelReservationPayments(Reservation reservation) {
        List<Payment> successfulPayments = payments.findAllByReservationIdOrderByCreatedAtDesc(reservation.getId())
                .stream().filter(payment -> payment.getStatus() == PaymentState.SUCCEEDED
                        || payment.getStatus() == PaymentState.PARTIALLY_REFUNDED
                        || payment.getStatus() == PaymentState.REFUNDED).toList();
        for (Payment payment : successfulPayments) {
            Payment lockedPayment = findPaymentForUpdate(payment.getId());
            BigDecimal remaining = money(lockedPayment.getAmount().subtract(refundedAmount(lockedPayment.getId())));
            if (remaining.signum() > 0)
                performRefund(lockedPayment, remaining, "Annulation de la réservation");
        }
        payments.findAllByReservationIdAndStatus(reservation.getId(), PaymentState.PENDING)
                .forEach(payment -> payment.setStatus(PaymentState.FAILED));
        if (!successfulPayments.isEmpty()) {
            reservation.setPaymentStatus(PaymentStatus.REFUNDED);
            invoices.creditForCancellation(reservation);
        }
    }

    public void assertReservationHasNoFinancialHistory(Long reservationId) {
        if (payments.existsByReservationId(reservationId) || invoices.hasInvoiceForReservation(reservationId))
            throw new ConflictException("Une réservation avec des paiements ou une facture ne peut pas être modifiée");
    }

    private PaymentDtos.RefundView performRefund(Payment payment, BigDecimal amount, String reason) {
        Refund pending = pendingRefund(payment.getId());
        if (pending != null) return refundView(pending);
        Refund refund = new Refund();
        refund.setPayment(payment);
        refund.setAmount(amount);
        refund.setReason(reason);
        refund.setStatus("PENDING");
        refunds.saveAndFlush(refund);
        try {
            refund.setGatewayReference(gateway.refund(payment, amount));
            refund.setStatus("SUCCEEDED");
            BigDecimal totalRefunded = refundedAmount(payment.getId()).add(amount);
            payment.setStatus(totalRefunded.compareTo(payment.getAmount()) >= 0
                    ? PaymentState.REFUNDED : PaymentState.PARTIALLY_REFUNDED);
            updateReservationPaymentStatus(payment.getReservation());
        } catch (RuntimeException e) {
            refund.setStatus("PENDING");
            log.warn("Remboursement en attente pour le paiement {}: {}", payment.getId(), e.getMessage());
        }
        return refundView(refund);
    }

    private void applyGatewayResult(Payment payment, PaymentState state) {
        if (state != PaymentState.SUCCEEDED && state != PaymentState.FAILED)
            throw new ConflictException("Transition de paiement interdite");
        payment.setStatus(state);
        if (state == PaymentState.SUCCEEDED) updateReservationPaymentStatus(payment.getReservation());
    }

    private void updateReservationPaymentStatus(Reservation reservation) {
        BigDecimal paid = paidAmount(reservation.getId());
        BigDecimal total = invoices.calculate(reservation).total();
        boolean refunded = payments.findAllByReservationIdOrderByCreatedAtDesc(reservation.getId()).stream()
                .anyMatch(payment -> payment.getStatus() == PaymentState.REFUNDED
                        || payment.getStatus() == PaymentState.PARTIALLY_REFUNDED);
        reservation.setPaymentStatus(paid.compareTo(total) >= 0 ? PaymentStatus.PAID
                : paid.signum() > 0 ? PaymentStatus.PARTIAL : refunded ? PaymentStatus.REFUNDED : PaymentStatus.UNPAID);
        if (reservation.getPaymentStatus() == PaymentStatus.PAID) invoices.markPaidForReservation(reservation.getId());
    }

    private BigDecimal paidAmount(Long reservationId) {
        return payments.findAllByReservationIdOrderByCreatedAtDesc(reservationId).stream()
                .filter(payment -> payment.getStatus() == PaymentState.SUCCEEDED
                        || payment.getStatus() == PaymentState.PARTIALLY_REFUNDED)
                .map(payment -> payment.getAmount().subtract(refundedAmount(payment.getId())).max(ZERO))
                .reduce(ZERO, BigDecimal::add);
    }

    private BigDecimal refundedAmount(Long paymentId) {
        return refunds.findAllByPaymentId(paymentId).stream()
                .filter(refund -> "SUCCEEDED".equals(refund.getStatus()))
                .map(Refund::getAmount).reduce(ZERO, BigDecimal::add);
    }

    @Transactional(readOnly = true)
    public List<PaymentDtos.RefundView> refunds(Long paymentId) {
        findPayment(paymentId);
        return refunds.findAllByPaymentId(paymentId).stream()
                .map(refund -> new PaymentDtos.RefundView(refund.getId(), paymentId, refund.getAmount(),
                        refund.getReason(), refund.getStatus(), refund.getGatewayReference(), refund.getCreatedAt()))
                .toList();
    }

    private PaymentDtos.PaymentView view(Payment payment, Reservation reservation) {
        validateDepositPercent();
        BigDecimal paid = paidAmount(reservation.getId());
        BigDecimal total = invoices.calculate(reservation).total();
        BigDecimal remaining = money(total.subtract(paid).max(ZERO));
        return new PaymentDtos.PaymentView(payment.getId(), reservation.getId(), payment.getAmount(),
                payment.getCurrency(), payment.getMethod(), payment.getPaymentOption(), payment.getStatus(),
                payment.getCreatedAt(), total, paid, remaining, payment.getAmount());
    }

    private Reservation loadLocked(Long id) {
        return reservations.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
    }

    private Payment findPayment(Long id) {
        return payments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Paiement", id));
    }

    private Payment findPaymentForUpdate(Long id) {
        return payments.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Paiement", id));
    }

    private Refund pendingRefund(Long paymentId) {
        return refunds.findAllByPaymentId(paymentId).stream()
                .filter(refund -> "PENDING".equals(refund.getStatus())).findFirst().orElse(null);
    }

    private PaymentDtos.RefundView refundView(Refund refund) {
        return new PaymentDtos.RefundView(refund.getId(), refund.getPayment().getId(), refund.getAmount(),
                refund.getReason(), refund.getStatus(), refund.getGatewayReference(), refund.getCreatedAt());
    }

    private void assertOwner(Reservation reservation, Long customerId) {
        if (!reservation.getClient().getId().equals(customerId))
            throw new ResourceNotFoundException("Réservation", reservation.getId());
    }

    private BigDecimal money(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private void validateDepositPercent() {
        if (depositPercent == null || depositPercent.signum() <= 0
                || depositPercent.compareTo(new BigDecimal("100")) > 0)
            throw new IllegalStateException("Le pourcentage d'acompte doit être supérieur à 0 et inférieur ou égal à 100");
    }
}
