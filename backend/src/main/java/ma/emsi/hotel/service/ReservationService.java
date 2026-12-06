package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.*;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import ma.emsi.hotel.config.AiProperties;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional
public class ReservationService {
    private final ReservationRepository repo;
    private final ClientService clients;
    private final RoomTypeService types;
    private final RoomService rooms;
    private final PaymentService payments;

    private final AiClient aiClient;
    private final AiProperties aiProperties;

    @Transactional(readOnly = true)
    public PageResponse<ReservationDto> list(ReservationStatus status, Long clientId, LocalDate from, LocalDate to,
                                             RiskLevel risk, int page, int size) {
        var pr = PageResponse.pageRequest(page, size,
                Sort.by(Sort.Order.desc("checkInDate"), Sort.Order.desc("id")));
        return PageResponse.from(repo.search(status, clientId, from, to, risk, pr).map(r -> Mapper.toDto(r)));
    }

    @Transactional(readOnly = true)
    public ReservationDto get(Long id) { return Mapper.toDto(find(id)); }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReservationDto create(ReservationRequest q) {
        validate(q);
        Client c = clients.find(q.clientId());
        RoomType t = types.find(q.roomTypeId());
        checkCapacity(q, t);
        Room room = resolveRoom(q, t, null);

        Reservation r = new Reservation();
        Mapper.apply(q, r, c, t, room);
        r.setStatus(ReservationStatus.CONFIRMED);
        r.setReference("TMP-" + UUID.randomUUID().toString().substring(0, 26));
        r.setLeadTimeDays((int) Math.max(0, ChronoUnit.DAYS.between(LocalDate.now(), q.checkInDate())));
        r.setBookingChanges(0);
        r.setRepeatedGuest(c.getPreviousBookingsNotCanceled() > 0);
        markNotComputed(r);
        r = repo.saveAndFlush(r);
        r.setReference(String.format("RES-%d-%06d", LocalDate.now().getYear(), r.getId()));
        r = repo.save(r);
        computePrediction(r);
        return Mapper.toDto(repo.save(r));
    }


    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReservationDto update(Long id, ReservationRequest q) {
        Reservation r = repo.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
        if (r.getStatus() != ReservationStatus.CONFIRMED)
            throw new ConflictException("Seule une réservation CONFIRMED peut être modifiée");
        payments.assertReservationHasNoFinancialHistory(id);
        validate(q);
        Client c = clients.find(q.clientId());
        RoomType t = types.find(q.roomTypeId());
        checkCapacity(q, t);
        Room room = resolveRoom(q, t, r.getId());
        Mapper.apply(q, r, c, t, room);
        r.setBookingChanges(r.getBookingChanges() + 1);
        markNotComputed(r);
        r = repo.save(r);
        computePrediction(r);
        return Mapper.toDto(repo.save(r));
    }

    public ReservationDto cancel(Long id, String reason) {
        Reservation r = repo.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
        if (r.getStatus() != ReservationStatus.CONFIRMED)
            throw new ConflictException("Seule une réservation CONFIRMED peut être annulée");
        r.setStatus(ReservationStatus.CANCELED);
        r.setCancelReason(reason == null || reason.isBlank() ? null : reason.trim());
        Client c = r.getClient();
        c.setPreviousCancellations(c.getPreviousCancellations() + 1);
        payments.cancelReservationPayments(r);
        return Mapper.toDto(repo.save(r));
    }

    public ReservationDto checkIn(Long id) {
        Reservation r = repo.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
        if (r.getStatus() != ReservationStatus.CONFIRMED)
            throw new ConflictException("Check-in impossible : la réservation n'est pas CONFIRMED");
        if (r.getPaymentStatus() != PaymentStatus.PAID)
            throw new ConflictException("Check-in impossible : le solde doit être réglé");
        if (r.getRoom() == null)
            throw new ConflictException("Check-in impossible : aucune chambre assignée");
        r.setStatus(ReservationStatus.CHECKED_IN);
        return Mapper.toDto(repo.save(r));
    }

    public ReservationDto checkOut(Long id) {
        Reservation r = find(id);
        if (r.getStatus() != ReservationStatus.CHECKED_IN)
            throw new ConflictException("Check-out impossible : la réservation n'est pas CHECKED_IN");
        r.setStatus(ReservationStatus.CHECKED_OUT);
        Client c = r.getClient();
        c.setPreviousBookingsNotCanceled(c.getPreviousBookingsNotCanceled() + 1);
        return Mapper.toDto(repo.save(r));
    }

    /** Placeholder until the AI integration (step 9): returns the stored prediction. */
    @Transactional(readOnly = true)
    public PredictionDto recomputePrediction(Long id) {
        Reservation r = find(id);
        computePrediction(r);
        r = repo.save(r);
        return Mapper.prediction(r);
    }

    public int recomputeUpcomingWithoutScore() {
        List<Reservation> reservations = repo.upcomingWithoutScore(LocalDate.now());
        int computed = 0;
        for (Reservation r : reservations) {
            PredictionStatus before = r.getPredictionStatus();
            computePrediction(r);
            repo.save(r);
            if (before == PredictionStatus.NOT_COMPUTED && r.getPredictionStatus() == PredictionStatus.COMPUTED)
                computed++;
        }
        return computed;
    }

    // ----- helpers -----
    private void validate(ReservationRequest q) {
        if (!q.checkOutDate().isAfter(q.checkInDate()))
            throw new BadRequestException("checkOutDate doit être postérieure à checkInDate");
    }

    private void checkCapacity(ReservationRequest q, RoomType t) {
        int guests = q.adults() + (q.children() == null ? 0 : q.children());
        if (guests > t.getMaxGuests())
            throw new BadRequestException("Capacité dépassée : " + t.getMaxGuests() + " personnes max pour ce type");
    }

    private Room resolveRoom(ReservationRequest q, RoomType t, Long excludeId) {
        if (q.roomId() == null) return null;
        Room room = rooms.findForReservation(q.roomId());
        if (room.getStatus() != RoomStatus.AVAILABLE) throw new ConflictException("Chambre hors service");
        if (!room.getRoomType().getId().equals(t.getId()))
            throw new ConflictException("La chambre n'appartient pas au type choisi");
        if (repo.existsRoomOverlap(room.getId(), q.checkInDate(), q.checkOutDate(), RoomService.ACTIVE,
                excludeId == null ? 0L : excludeId))
            throw new ConflictException("Chambre déjà réservée sur cette période");
        return room;
    }

    private void markNotComputed(Reservation r) {
        r.setPredictionStatus(PredictionStatus.NOT_COMPUTED);
        r.setCancellationProbability(null);
        r.setRiskLevel(null);
        r.setTopFactors(null);
        r.setModelVersion(null);
        r.setPredictionComputedAt(null);
    }

    private void computePrediction(Reservation r) {
        markNotComputed(r);
        if (aiClient == null || aiProperties == null) return;
        String hotelName = ("Resort Hotel".equals(aiProperties.getHotelName())
                || "City Hotel".equals(aiProperties.getHotelName()))
                ? aiProperties.getHotelName() : "City Hotel";

        Client c = r.getClient();
        AiDtos.PredictionFeatures features = new AiDtos.PredictionFeatures(
                r.getLeadTimeDays(), r.getCheckInDate(), r.getCheckOutDate(),
                r.getAdults(), r.getChildren(), r.getBabies(),
                r.getMealPlan() == null ? "NO_MEAL" : r.getMealPlan(),
                r.getDepositType() == null ? "NO_DEPOSIT" : r.getDepositType(),
                r.getMarketSegment() == null ? "DIRECT" : r.getMarketSegment(),
                r.getDistributionChannel() == null ? "DIRECT" : r.getDistributionChannel(),
                r.getCustomerType() == null ? "TRANSIENT" : r.getCustomerType(),
                r.getRoomType().getCode(), r.getNightlyRate(), r.getSpecialRequests(), r.getParkingSpaces(),
                r.getBookingChanges(), r.isRepeatedGuest(), c.getPreviousCancellations(),
                c.getPreviousBookingsNotCanceled(), c.getCountry(), hotelName, false);

        aiClient.predict(features).ifPresent(response -> {
            double probability = response.cancellationProbability();
            r.setPredictionStatus(PredictionStatus.COMPUTED);
            r.setCancellationProbability(BigDecimal.valueOf(probability).setScale(5, java.math.RoundingMode.HALF_UP));
            r.setRiskLevel(probability < 0.30 ? RiskLevel.LOW : probability < 0.60 ? RiskLevel.MEDIUM : RiskLevel.HIGH);
            r.setTopFactors(response.topFactors());
            r.setModelVersion(response.modelVersion());
            r.setPredictionComputedAt(LocalDateTime.now());
        });
    }


    @Transactional(readOnly = true)
    public Reservation find(Long id) {
        return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
    }
}