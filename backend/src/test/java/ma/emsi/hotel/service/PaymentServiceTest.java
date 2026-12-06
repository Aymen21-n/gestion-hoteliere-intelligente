package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.PaymentDtos;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {
    @Mock PaymentRepository payments;
    @Mock RefundRepository refunds;
    @Mock PaymentEventRepository events;
    @Mock ReservationRepository reservations;
    @Mock UserRepository users;
    @Mock ClientRepository clients;
    @Mock InvoiceService invoices;
    @Mock PaymentGateway gateway;
    @InjectMocks PaymentService service;

    private final List<Payment> storedPayments = new ArrayList<>();
    private Reservation reservation;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "depositPercent", new BigDecimal("30"));
        Client client = new Client();
        client.setId(8L);
        reservation = new Reservation();
        reservation.setId(4L);
        reservation.setClient(client);
        reservation.setStatus(ReservationStatus.CONFIRMED);
        reservation.setTotalPrice(new BigDecimal("1000.00"));
        reservation.setAdults(2);
        reservation.setChildren(0);
        reservation.setBabies(0);
        reservation.setTotalNights(3);
        lenient().when(reservations.findByIdForUpdate(4L)).thenReturn(Optional.of(reservation));
        lenient().when(invoices.calculate(reservation)).thenReturn(new InvoiceService.Amounts(
                new BigDecimal("1000.00"), new BigDecimal("100.00"),
                new BigDecimal("90.00"), new BigDecimal("1190.00")));
        lenient().when(payments.findAllByReservationIdAndStatus(anyLong(), any()))
                .thenAnswer(invocation -> storedPayments.stream()
                        .filter(payment -> payment.getStatus() == invocation.getArgument(1))
                        .toList());
        lenient().when(payments.findAllByReservationIdOrderByCreatedAtDesc(anyLong()))
                .thenAnswer(invocation -> storedPayments);
        lenient().when(payments.findByIdempotencyKey(anyString()))
                .thenAnswer(invocation -> storedPayments.stream()
                        .filter(payment -> invocation.getArgument(0).equals(payment.getIdempotencyKey()))
                        .findFirst());
        lenient().when(payments.saveAndFlush(any())).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            payment.setId((long) storedPayments.size() + 1);
            storedPayments.add(payment);
            return payment;
        });
        lenient().when(payments.findById(anyLong())).thenAnswer(invocation -> storedPayments.stream()
                .filter(payment -> payment.getId().equals(invocation.getArgument(0))).findFirst());
        lenient().when(payments.findByIdForUpdate(anyLong())).thenAnswer(invocation -> storedPayments.stream()
                .filter(payment -> payment.getId().equals(invocation.getArgument(0))).findFirst());
        lenient().when(gateway.createPaymentIntent(any())).thenReturn("sim_intent");
    }

    @Test
    void calculatesDepositOnServerAndIdempotencyDoesNotCreateSecondPayment() {
        var request = new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.DEPOSIT);
        var first = service.createClient(4L, 8L, "request-1", request);
        var replay = service.createClient(4L, 8L, "request-1", request);

        assertEquals(1, storedPayments.size());
        assertEquals(new BigDecimal("357.00"), first.amount());
        assertEquals(first.id(), replay.id());
        assertEquals(new BigDecimal("1190.00"), first.totalTtc());
        assertEquals(new BigDecimal("357.00"), first.selectedOptionAmount());
    }

    @Test
    void pendingPaymentsReserveBalanceAndCannotExceedTotal() {
        var deposit = service.createClient(4L, 8L, "request-deposit",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.DEPOSIT));
        var balance = service.createClient(4L, 8L, "request-balance",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.FULL));

        assertEquals(new BigDecimal("357.00"), deposit.amount());
        assertEquals(new BigDecimal("833.00"), balance.amount());
        assertThrows(ConflictException.class, () -> service.createClient(4L, 8L, "request-extra",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.FULL)));
        assertTrue(storedPayments.stream().map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).compareTo(new BigDecimal("1190.00")) <= 0);
    }

    @Test
    void fullCashPaymentImmediatelyMarksReservationPaid() {
        var paid = service.createStaff(4L, "staff-cash",
                new PaymentDtos.CreateRequest(PaymentMethod.CASH, PaymentOption.FULL));

        assertEquals(new BigDecimal("1190.00"), paid.amount());
        assertEquals(PaymentState.SUCCEEDED, paid.status());
        assertEquals(PaymentStatus.PAID, reservation.getPaymentStatus());
        verify(invoices).markPaidForReservation(4L);
    }

    @Test
    void processesSignedWebhookEventOnlyOnce() {
        var created = service.createClient(4L, 8L, "webhook-payment",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.FULL));
        when(events.existsByEventId("event-1")).thenReturn(false, true);
        PaymentDtos.WebhookEvent event = new PaymentDtos.WebhookEvent(
                "event-1", "payment.succeeded", created.id(), PaymentState.SUCCEEDED);

        assertTrue(service.processWebhook(event));
        assertFalse(service.processWebhook(event));
        assertEquals(PaymentState.SUCCEEDED, storedPayments.get(0).getStatus());
        assertEquals(PaymentStatus.PAID, reservation.getPaymentStatus());
        verify(events, times(1)).saveAndFlush(any(PaymentEvent.class));
    }

    @Test
    void declinedCardLeavesReservationUnpaid() {
        var intent = service.createClient(4L, 8L, "declined-card",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.FULL));
        when(gateway.confirm(any(), eq("4000000000000002"))).thenReturn(PaymentState.FAILED);

        var failed = service.confirm(intent.id(), 8L, "4000000000000002");

        assertEquals(PaymentState.FAILED, failed.status());
        assertEquals(PaymentStatus.UNPAID, reservation.getPaymentStatus());
    }

    @Test
    void successfulDepositThenCashBalanceMovesPartialToPaid() {
        var deposit = service.createClient(4L, 8L, "sequence-deposit",
                new PaymentDtos.CreateRequest(PaymentMethod.CARD, PaymentOption.DEPOSIT));
        when(gateway.confirm(any(), eq("4111111111111111"))).thenReturn(PaymentState.SUCCEEDED);
        var confirmed = service.confirm(deposit.id(), 8L, "4111111111111111");
        assertEquals(PaymentStatus.PARTIAL, reservation.getPaymentStatus());
        assertEquals(new BigDecimal("357.00"), confirmed.alreadyPaid());

        var balance = service.createStaff(4L, "sequence-balance",
                new PaymentDtos.CreateRequest(PaymentMethod.CASH, PaymentOption.FULL));

        assertEquals(new BigDecimal("833.00"), balance.amount());
        assertEquals(PaymentStatus.PAID, reservation.getPaymentStatus());
        assertEquals(new BigDecimal("1190.00"), balance.alreadyPaid());
    }

    @Test
    void cancellationContinuesAndRecordsPendingRefundWhenGatewayFails() {
        Payment payment = new Payment();
        payment.setId(99L);
        payment.setReservation(reservation);
        payment.setAmount(new BigDecimal("100.00"));
        payment.setStatus(PaymentState.SUCCEEDED);
        storedPayments.add(payment);
        when(refunds.findAllByPaymentId(99L)).thenReturn(List.of());
        when(refunds.saveAndFlush(any())).thenAnswer(invocation -> {
            Refund refund = invocation.getArgument(0);
            refund.setId(10L);
            return refund;
        });
        when(gateway.refund(eq(payment), any())).thenThrow(new IllegalStateException("simulated outage"));

        assertDoesNotThrow(() -> service.cancelReservationPayments(reservation));

        assertEquals(PaymentStatus.REFUNDED, reservation.getPaymentStatus());
        verify(invoices).creditForCancellation(reservation);
        ArgumentCaptor<Refund> refund = ArgumentCaptor.forClass(Refund.class);
        verify(refunds).saveAndFlush(refund.capture());
        assertEquals("PENDING", refund.getValue().getStatus());
    }
}
