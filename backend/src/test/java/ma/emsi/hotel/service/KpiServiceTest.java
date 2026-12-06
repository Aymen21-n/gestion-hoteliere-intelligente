package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KpiServiceTest {
    @Mock ReservationRepository reservations;
    @Mock RoomRepository rooms;
    @Mock ma.emsi.hotel.repository.PaymentRepository payments;
    @Mock InvoiceService invoiceService;
    @Mock ma.emsi.hotel.repository.RefundRepository refunds;
    @InjectMocks KpiService service;

    @Test
    void calculatesKnownPeriodKpisManually() {
        LocalDate from = LocalDate.of(2026, 12, 1);
        LocalDate to = LocalDate.of(2026, 12, 2);

        java.util.List<Object[]> summaryRow = new java.util.ArrayList<>();
        summaryRow.add(new Object[]{3L, 600.0, 200.0, 5.0});
        java.util.List<Object[]> statusRow = new java.util.ArrayList<>();
        statusRow.add(new Object[]{ReservationStatus.CONFIRMED, 2L});
        statusRow.add(new Object[]{ReservationStatus.CANCELED, 1L});

        when(reservations.kpiSummary(eq(from), eq(to.plusDays(1))))
                .thenReturn(summaryRow);
        when(reservations.kpiByStatus(eq(from), eq(to.plusDays(1))))
                .thenReturn(statusRow);
        when(reservations.kpiByChannel(any(), any())).thenReturn(List.of());
        when(reservations.kpiBySegment(any(), any())).thenReturn(List.of());
        when(reservations.kpiByRoomType(any(), any())).thenReturn(List.of());
        when(rooms.countByStatus(RoomStatus.AVAILABLE)).thenReturn(10L);
        when(payments.sumCapturedAmountByCreatedAtRange(anyList(), any(), any()))
                .thenReturn(java.math.BigDecimal.ZERO);
        when(refunds.sumSuccessfulRefundsByCreatedAtRange(any(), any())).thenReturn(java.math.BigDecimal.ZERO);
        when(reservations.search(isNull(), isNull(), eq(from), eq(to), isNull(), any()))
                .thenReturn(org.springframework.data.domain.Page.empty());
        when(reservations.countOccupiedAt(any(), anyCollection(), isNull())).thenReturn(5L);

        var result = service.summary(from, to);

        assertEquals(3, result.totalReservations());
        assertEquals(200.0, result.adr(), 0.0001);
        assertEquals(600.0, result.revenue(), 0.0001);
        assertEquals(1.0 / 3.0, result.cancellationRate(), 0.0001);
        assertEquals(30.0, result.revpar(), 0.0001);
    }
}
