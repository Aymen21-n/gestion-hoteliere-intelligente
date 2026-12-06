package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RiskLevel;
import ma.emsi.hotel.dto.AiBusinessDtos;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.PaymentRepository;
import ma.emsi.hotel.repository.RefundRepository;
import ma.emsi.hotel.domain.PaymentState;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.exception.BadRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KpiService {
    private final ReservationRepository reservations;
    private final RoomRepository rooms;
    private final PaymentRepository payments;
    private final InvoiceService invoiceService;
    private final RefundRepository refunds;

    private static final List<ReservationStatus> OCCUPIED =
            List.of(ReservationStatus.CONFIRMED, ReservationStatus.CHECKED_IN, ReservationStatus.CHECKED_OUT);

    public AiBusinessDtos.KpiSummary summary(LocalDate from, LocalDate to) {
        validatePeriod(from, to);
        Object[] row = reservations.kpiSummary(from, to.plusDays(1)).stream().findFirst().orElse(new Object[]{0,0,0,0});
        long total = ((Number) row[0]).longValue();
        double revenue = ((Number) row[1]).doubleValue();
        double adr = ((Number) row[2]).doubleValue();
        double lead = ((Number) row[3]).doubleValue();
        BigDecimal collected = payments.sumCapturedAmountByCreatedAtRange(
                List.of(PaymentState.SUCCEEDED, PaymentState.PARTIALLY_REFUNDED, PaymentState.REFUNDED),
                from.atStartOfDay(), to.plusDays(1).atStartOfDay())
                .subtract(refunds.sumSuccessfulRefundsByCreatedAtRange(from.atStartOfDay(),
                        to.plusDays(1).atStartOfDay())).max(BigDecimal.ZERO);
        BigDecimal outstanding = reservations.search(null, null, from, to, null,
                        PageRequest.of(0, 10000, Sort.by("id")))
                .stream()
                .filter(reservation -> reservation.getStatus() != ReservationStatus.CANCELED
                        && reservation.getStatus() != ReservationStatus.NO_SHOW)
                .map(reservation -> {
                    BigDecimal paid = payments.findAllByReservationIdOrderByCreatedAtDesc(reservation.getId()).stream()
                            .filter(payment -> payment.getStatus() == PaymentState.SUCCEEDED
                                    || payment.getStatus() == PaymentState.PARTIALLY_REFUNDED)
                            .map(payment -> payment.getAmount().subtract(
                                    refunds.sumSuccessfulRefundsForPayment(payment.getId())).max(BigDecimal.ZERO))
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    return invoiceService.calculate(reservation).total().subtract(paid).max(BigDecimal.ZERO);
                }).reduce(BigDecimal.ZERO, BigDecimal::add);

        long canceled = reservations.kpiByStatus(from, to.plusDays(1)).stream()
                .filter(r -> r[0] == ReservationStatus.CANCELED).mapToLong(r -> ((Number) r[1]).longValue()).sum();
        long allStatusCount = reservations.kpiByStatus(from, to.plusDays(1)).stream()
                .mapToLong(r -> ((Number) r[1]).longValue()).sum();
        double cancellationRate = allStatusCount == 0 ? 0 : (double) canceled / allStatusCount;

        int capacity = (int) rooms.countByStatus(RoomStatus.AVAILABLE);
        long days = Math.max(1, ChronoUnit.DAYS.between(from, to.plusDays(1)));
        double occupiedRoomNights = occupiedRoomNights(from, to.plusDays(1), null);
        double occupancy = capacity == 0 ? 0 : occupiedRoomNights / (capacity * days);
        double revpar = capacity == 0 ? 0 : revenue / (capacity * days);

        Map<String, Long> byStatus = new LinkedHashMap<>();
        reservations.kpiByStatus(from, to.plusDays(1)).forEach(r -> byStatus.put(r[0].toString(), ((Number) r[1]).longValue()));
        Map<String, Long> byChannel = new LinkedHashMap<>();
        reservations.kpiByChannel(from, to.plusDays(1)).forEach(r -> byChannel.put(r[0].toString(), ((Number) r[1]).longValue()));
        Map<String, Long> bySegment = new LinkedHashMap<>();
        reservations.kpiBySegment(from, to.plusDays(1)).forEach(r -> bySegment.put(r[0].toString(), ((Number) r[1]).longValue()));
        Map<String, Long> byRoomType = new LinkedHashMap<>();
        reservations.kpiByRoomType(from, to.plusDays(1)).forEach(r -> byRoomType.put(r[0].toString(), ((Number) r[1]).longValue()));

        return new AiBusinessDtos.KpiSummary(from, to, total, occupancy, adr, revpar,
                cancellationRate, revenue, collected.doubleValue(), outstanding.doubleValue(), lead,
                byStatus, byChannel, bySegment, byRoomType);
    }

    public AiBusinessDtos.KpiDistribution distribution(LocalDate from, LocalDate to) {
        validatePeriod(from, to);
        Map<String, Long> channels = new LinkedHashMap<>();
        reservations.kpiByChannel(from, to.plusDays(1)).forEach(r -> channels.put(r[0].toString(), ((Number) r[1]).longValue()));
        Map<String, Long> segments = new LinkedHashMap<>();
        reservations.kpiBySegment(from, to.plusDays(1)).forEach(r -> segments.put(r[0].toString(), ((Number) r[1]).longValue()));
        Map<String, Long> roomTypes = new LinkedHashMap<>();
        reservations.kpiByRoomType(from, to.plusDays(1)).forEach(r -> roomTypes.put(r[0].toString(), ((Number) r[1]).longValue()));
        return new AiBusinessDtos.KpiDistribution(channels, segments, roomTypes);
    }

    public List<AiBusinessDtos.TimeSeriesPoint> timeSeries(String metric, LocalDate from, LocalDate to,
                                                           String granularity, Long roomTypeId) {
        validatePeriod(from, to);
        int step = "MONTH".equals(granularity) ? 30 : "WEEK".equals(granularity) ? 7 : 1;
        List<AiBusinessDtos.TimeSeriesPoint> result = new ArrayList<>();
        for (LocalDate point = from; !point.isAfter(to); point = point.plusDays(step)) {
            LocalDate pointEnd = granularity.equals("MONTH") ? point.plusMonths(1).minusDays(1)
                    : point.plusDays(step).minusDays(1);
            if (pointEnd.isAfter(to)) pointEnd = to;
            double value = timeSeriesValue(metric, point, pointEnd.plusDays(1), roomTypeId);
            result.add(new AiBusinessDtos.TimeSeriesPoint(point, value));
        }
        return result;
    }

    public Map<String, Object> riskOverview(LocalDate from, LocalDate to, RiskLevel minLevel) {
        LocalDate arrivalFrom = from != null ? from : LocalDate.now();
        LocalDate arrivalTo = to != null ? to : arrivalFrom.plusDays(365);
        var page = reservations.search(null, null, arrivalFrom, arrivalTo, minLevel,
                PageRequest.of(0, 1000, Sort.by(Sort.Order.desc("cancellationProbability"))));
        Map<String, Integer> counts = new LinkedHashMap<>();
        counts.put("low", 0); counts.put("medium", 0); counts.put("high", 0);
        double expectedCancel = 0;
        double revenueAtRisk = 0;
        List<ma.emsi.hotel.dto.ReservationDto> dtos = new ArrayList<>();
        for (Reservation r : page) {
            if (r.getRiskLevel() != null) {
                counts.put(r.getRiskLevel().name().toLowerCase(), counts.get(r.getRiskLevel().name().toLowerCase()) + 1);
            }
            if (r.getCancellationProbability() != null)
                expectedCancel += r.getCancellationProbability().doubleValue();
            revenueAtRisk += r.getCancellationProbability() == null ? 0
                    : r.getTotalPrice().doubleValue() * r.getCancellationProbability().doubleValue();
            dtos.add(Mapper.toDto(r));
        }
        return Map.of("summary", counts,
                "totals", Map.of("expectedCancellations", expectedCancel, "revenueAtRisk", revenueAtRisk),
                "reservations", dtos);
    }

    private void validatePeriod(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from))
            throw new BadRequestException("Période KPI invalide: from doit précéder ou égaler to");
    }

    private double occupiedRoomNights(LocalDate from, LocalDate to, Long roomTypeId) {
        double occupied = 0;
        for (LocalDate d = from; d.isBefore(to); d = d.plusDays(1))
            occupied += reservations.countOccupiedAt(d, OCCUPIED, roomTypeId);
        return occupied;
    }

    private double timeSeriesValue(String metric, LocalDate from, LocalDate to, Long roomTypeId) {
        Object[] row = reservations.kpiSummary(from, to).stream().findFirst().orElse(new Object[]{0,0,0,0});
        long count = ((Number) row[0]).longValue();
        double revenue = ((Number) row[1]).doubleValue();
        double adr = ((Number) row[2]).doubleValue();
        int capacity = roomTypeId == null ? (int) rooms.countByStatus(RoomStatus.AVAILABLE)
                : (int) rooms.countByStatusAndRoomTypeId(RoomStatus.AVAILABLE, roomTypeId);
        long days = Math.max(1, ChronoUnit.DAYS.between(from, to));
        return switch (metric) {
            case "OCCUPANCY_RATE" -> capacity == 0 ? 0 : occupiedRoomNights(from, to, roomTypeId) / (capacity * days);
            case "ADR" -> adr;
            case "REVPAR" -> capacity == 0 ? 0 : revenue / (capacity * days);
            case "CANCELLATION_RATE" -> {
                long canceled = reservations.kpiByStatus(from, to).stream()
                        .filter(r -> r[0] == ReservationStatus.CANCELED)
                        .mapToLong(r -> ((Number) r[1]).longValue()).sum();
                yield count == 0 ? 0 : (double) canceled / count;
            }
            case "REVENUE" -> revenue;
            case "RESERVATIONS" -> count;
            default -> throw new BadRequestException("Métrique KPI inconnue: " + metric);
        };
    }
}
