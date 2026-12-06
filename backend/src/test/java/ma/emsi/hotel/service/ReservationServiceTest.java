package ma.emsi.hotel.service;

import ma.emsi.hotel.config.AiProperties;
import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.AiDtos;
import ma.emsi.hotel.dto.ReservationRequest;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.ReservationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReservationServiceTest {
    @Mock ReservationRepository repo;
    @Mock ClientService clients;
    @Mock RoomTypeService types;
    @Mock RoomService rooms;
    @Mock AiProperties aiProperties;
    @Mock AiClient aiClient;
    @Mock PaymentService payments;
    @InjectMocks ReservationService service;

    private Client client;
    private RoomType type;
    private Room room;

    @BeforeEach
    void setUp() {
        client = new Client();
        client.setId(11L);
        client.setPreviousBookingsNotCanceled(2);
        client.setPreviousCancellations(0);

        type = new RoomType();
        type.setId(22L);
        type.setMaxGuests(3);

        room = new Room();
        room.setId(33L);
        room.setRoomType(type);
        room.setStatus(RoomStatus.AVAILABLE);

        lenient().when(clients.find(11L)).thenReturn(client);
        lenient().when(types.find(22L)).thenReturn(type);
    }

    @Test
    void createComputesReservationFieldsAndReference() {
        LocalDate checkIn = LocalDate.now().plusDays(20);
        ReservationRequest request = request(checkIn, checkIn.plusDays(3), 2, 1, 33L);
        when(rooms.findForReservation(33L)).thenReturn(room);
        when(repo.existsRoomOverlap(anyLong(), any(), any(), anyCollection(), anyLong())).thenReturn(false);
        when(repo.saveAndFlush(any())).thenAnswer(invocation -> {
            Reservation reservation = invocation.getArgument(0);
            reservation.setId(7L);
            return reservation;
        });
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.create(request);

        assertEquals(ReservationStatus.CONFIRMED, result.status());
        assertEquals("RES-" + LocalDate.now().getYear() + "-000007", result.reference());
        assertEquals(3, result.totalNights());
        assertEquals(new BigDecimal("375.00"), result.totalPrice());
        assertEquals(20, result.leadTimeDays());
        assertEquals(PredictionStatus.NOT_COMPUTED, result.prediction().status());
        assertTrue(result.isRepeatedGuest());
        verify(repo).saveAndFlush(any(Reservation.class));
    }

    @Test
    void rejectsCheckoutNotAfterCheckin() {
        LocalDate date = LocalDate.now().plusDays(1);
        assertThrows(BadRequestException.class, () -> service.create(request(date, date, 1, 0, null)));
    }

    @Test
    void rejectsGuestCountAboveRoomTypeCapacity() {
        LocalDate date = LocalDate.now().plusDays(1);
        assertThrows(BadRequestException.class, () -> service.create(request(date, date.plusDays(1), 3, 1, null)));
    }

    @Test
    void rejectsOverlappingRoom() {
        LocalDate date = LocalDate.now().plusDays(1);
        when(rooms.findForReservation(33L)).thenReturn(room);
        when(repo.existsRoomOverlap(anyLong(), any(), any(), anyCollection(), anyLong())).thenReturn(true);
        assertThrows(ConflictException.class,
                () -> service.create(request(date, date.plusDays(1), 1, 0, 33L)));
    }

    @Test
    void rejectsRoomOfAnotherType() {
        LocalDate date = LocalDate.now().plusDays(1);
        Room otherRoom = new Room();
        otherRoom.setId(33L);
        RoomType otherType = new RoomType();
        otherType.setId(99L);
        otherRoom.setRoomType(otherType);
        otherRoom.setStatus(RoomStatus.AVAILABLE);
        when(rooms.findForReservation(33L)).thenReturn(otherRoom);
        assertThrows(ConflictException.class,
                () -> service.create(request(date, date.plusDays(1), 1, 0, 33L)));
    }

    @Test
    void rejectsOutOfServiceRoom() {
        LocalDate date = LocalDate.now().plusDays(1);
        room.setStatus(RoomStatus.OUT_OF_SERVICE);
        when(rooms.findForReservation(33L)).thenReturn(room);
        assertThrows(ConflictException.class,
                () -> service.create(request(date, date.plusDays(1), 1, 0, 33L)));
    }

    @Test
    void updateIncrementsChangesAndClearsPrediction() {
        Reservation reservation = reservation(ReservationStatus.CONFIRMED, room);
        reservation.setBookingChanges(2);
        reservation.setPredictionStatus(PredictionStatus.COMPUTED);
        reservation.setCancellationProbability(new BigDecimal("0.4"));
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation));
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        LocalDate date = LocalDate.now().plusDays(2);

        var result = service.update(5L, request(date, date.plusDays(2), 1, 0, null));

        assertEquals(3, result.bookingChanges());
        assertEquals(PredictionStatus.NOT_COMPUTED, result.prediction().status());
        assertNull(result.prediction().cancellationProbability());
    }

    @Test
    void updateOnlyAllowsConfirmedReservation() {
        Reservation reservation = reservation(ReservationStatus.CANCELED, room);
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation));
        LocalDate date = LocalDate.now().plusDays(2);
        assertThrows(ConflictException.class,
                () -> service.update(5L, request(date, date.plusDays(1), 1, 0, null)));
    }

    @Test
    void updateRejectsReservationsWithPaymentsOrInvoices() {
        Reservation reservation = reservation(ReservationStatus.CONFIRMED, room);
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation));
        doThrow(new ConflictException("Une réservation avec des paiements ou une facture ne peut pas être modifiée"))
                .when(payments).assertReservationHasNoFinancialHistory(5L);

        LocalDate date = LocalDate.now().plusDays(2);
        assertThrows(ConflictException.class,
                () -> service.update(5L, request(date, date.plusDays(2), 1, 0, null)));
        verify(repo, never()).save(any());
    }

    @Test
    void cancelOnlyAllowsConfirmedAndIncrementsClientCancellations() {
        Reservation reservation = reservation(ReservationStatus.CONFIRMED, room);
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation));
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.cancel(5L, " changed plans ");

        assertEquals(ReservationStatus.CANCELED, result.status());
        assertEquals("changed plans", reservation.getCancelReason());
        assertEquals(1, client.getPreviousCancellations());
    }

    @ParameterizedTest
    @EnumSource(value = ReservationStatus.class, names = {"CHECKED_IN", "CHECKED_OUT", "CANCELED", "NO_SHOW"})
    void cancelRejectsEveryNonConfirmedStatus(ReservationStatus status) {
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation(status, room)));
        assertThrows(ConflictException.class, () -> service.cancel(5L, null));
    }

    @Test
    void checkInRequiresConfirmedReservationAndAssignedRoom() {
        Reservation reservation = reservation(ReservationStatus.CONFIRMED, room);
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation));
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        assertEquals(ReservationStatus.CHECKED_IN, service.checkIn(5L).status());

        reservation.setStatus(ReservationStatus.CONFIRMED);
        reservation.setRoom(null);
        ConflictException exception = assertThrows(ConflictException.class, () -> service.checkIn(5L));
        assertTrue(exception.getMessage().contains("aucune chambre assignée"));
    }

    @ParameterizedTest
    @EnumSource(value = ReservationStatus.class, names = {"CHECKED_IN", "CHECKED_OUT", "CANCELED", "NO_SHOW"})
    void checkInRejectsEveryNonConfirmedStatus(ReservationStatus status) {
        when(repo.findByIdForUpdate(5L)).thenReturn(Optional.of(reservation(status, room)));
        assertThrows(ConflictException.class, () -> service.checkIn(5L));
    }

    @Test
    void checkOutRequiresCheckedInAndIncrementsCompletedBookings() {
        Reservation reservation = reservation(ReservationStatus.CHECKED_IN, room);
        when(repo.findById(5L)).thenReturn(Optional.of(reservation));
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        assertEquals(ReservationStatus.CHECKED_OUT, service.checkOut(5L).status());
        assertEquals(3, client.getPreviousBookingsNotCanceled());
    }

    @ParameterizedTest
    @EnumSource(value = ReservationStatus.class, names = {"CONFIRMED", "CHECKED_OUT", "CANCELED", "NO_SHOW"})
    void checkOutRejectsEveryNonCheckedInStatus(ReservationStatus status) {
        when(repo.findById(5L)).thenReturn(Optional.of(reservation(status, room)));
        assertThrows(ConflictException.class, () -> service.checkOut(5L));
    }

    @Test
    void createRecordsComputedScoreWhenAiAvailable() {
        LocalDate date = LocalDate.now().plusDays(10);
        ReservationRequest request = request(date, date.plusDays(2), 1, 0, null);
        when(aiProperties.getHotelName()).thenReturn("City Hotel");
        when(aiClient.predict(any(AiDtos.PredictionFeatures.class))).thenReturn(Optional.of(
                new AiDtos.PredictionResponse(0.42, java.util.List.of(java.util.Map.of("feature", "lead_time")), "v2")));
        when(repo.saveAndFlush(any())).thenAnswer(invocation -> { Reservation r = invocation.getArgument(0); r.setId(8L); return r; });
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.create(request);

        assertEquals(PredictionStatus.COMPUTED, result.prediction().status());
        assertEquals(new BigDecimal("0.42000"), result.prediction().cancellationProbability());
        assertEquals(RiskLevel.MEDIUM, result.prediction().riskLevel());
    }

    @Test
    void createLeavesPredictionNotComputedWhenAiUnavailable() {
        LocalDate date = LocalDate.now().plusDays(10);
        ReservationRequest request = request(date, date.plusDays(2), 1, 0, null);
        when(aiClient.predict(any(AiDtos.PredictionFeatures.class))).thenReturn(Optional.empty());
        when(aiProperties.getHotelName()).thenReturn("City Hotel");
        when(repo.saveAndFlush(any())).thenAnswer(invocation -> { Reservation r = invocation.getArgument(0); r.setId(9L); return r; });
        when(repo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.create(request);

        assertEquals(PredictionStatus.NOT_COMPUTED, result.prediction().status());
        assertNull(result.prediction().cancellationProbability());
        assertNull(result.prediction().modelVersion());
        assertNull(result.prediction().computedAt());
    }

    private ReservationRequest request(LocalDate checkIn, LocalDate checkOut, int adults, int children, Long roomId) {
        return new ReservationRequest(11L, 22L, roomId, checkIn, checkOut, adults, children, 0,
                null, null, null, null, null, new BigDecimal("125.00"), 0, 0);
    }

    private Reservation reservation(ReservationStatus status, Room assignedRoom) {
        Reservation reservation = new Reservation();
        reservation.setId(5L);
        reservation.setReference("RES-2026-000005");
        reservation.setClient(client);
        reservation.setRoomType(type);
        reservation.setRoom(assignedRoom);
        reservation.setStatus(status);
        reservation.setPaymentStatus(PaymentStatus.PAID);
        reservation.setCheckInDate(LocalDate.now().plusDays(2));
        reservation.setCheckOutDate(LocalDate.now().plusDays(3));
        reservation.setAdults(1);
        reservation.setChildren(0);
        reservation.setBabies(0);
        reservation.setNightlyRate(new BigDecimal("100.00"));
        reservation.setTotalNights(1);
        reservation.setTotalPrice(new BigDecimal("100.00"));
        reservation.setPredictionStatus(PredictionStatus.NOT_COMPUTED);
        reservation.setBookingChanges(0);
        return reservation;
    }
}