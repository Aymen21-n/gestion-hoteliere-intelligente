package ma.emsi.hotel.service;

import ma.emsi.hotel.config.AiProperties;
import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.dto.AiBusinessDtos;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OverbookingServiceTest {
    @Mock ReservationRepository reservations;
    @Mock RoomRepository rooms;
    @Mock AiClient ai;
    @Mock AiProperties properties;
    @InjectMocks OverbookingService service;

    @Test
    void buildsCapacityAndFallbackProbabilityWithoutCanceledReservations() {
        LocalDate date = LocalDate.of(2026, 12, 1);
        Reservation scored = new Reservation();
        scored.setCancellationProbability(new BigDecimal("0.20"));
        Reservation unscored = new Reservation();
        unscored.setCancellationProbability(null);

        when(rooms.countByStatus(RoomStatus.AVAILABLE)).thenReturn(10L);
        when(reservations.activeAt(eq(date), anyCollection(), isNull())).thenReturn(List.of(scored, unscored));
        when(properties.getRiskThreshold()).thenReturn(new BigDecimal("0.05"));
        when(properties.getRelocationCost()).thenReturn(new BigDecimal("100"));
        when(properties.getRevenuePerRoom()).thenReturn(new BigDecimal("100"));
        when(properties.getDefaultCancellationProbability()).thenReturn(new BigDecimal("0.30"));
        when(properties.getSeed()).thenReturn(42);
        when(ai.overbooking(any())).thenReturn(Map.of("recommended_extra", 1, "expected_shows", 1.5,
                "expected_gain", 100.0, "risk_table", List.of(Map.of("k", 1, "refusal_risk", 0.04, "expected_gain", 100.0))));

        Map<String, Object> result = service.recommend(new AiBusinessDtos.OverbookingRequest(null, date, null, null, 20, 1000));

        assertEquals(10, result.get("capacity"));
        ArgumentCaptor<ma.emsi.hotel.dto.AiDtos.OverbookingRequestAi> captor = ArgumentCaptor.forClass(ma.emsi.hotel.dto.AiDtos.OverbookingRequestAi.class);
        verify(ai).overbooking(captor.capture());
        assertEquals(10, captor.getValue().capacity());
        assertEquals(0.20, captor.getValue().bookings().get(0).cancel_probability(), 0.0001);
        assertEquals(0.30, captor.getValue().bookings().get(1).cancel_probability(), 0.0001);
        verify(reservations).activeAt(eq(date), argThat(statuses ->
                statuses != null && statuses.contains(ReservationStatus.CONFIRMED)
                        && statuses.contains(ReservationStatus.CHECKED_IN)
                        && !statuses.contains(ReservationStatus.CANCELED)), isNull());
    }
}
