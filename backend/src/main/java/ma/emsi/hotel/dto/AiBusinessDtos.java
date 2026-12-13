package ma.emsi.hotel.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class AiBusinessDtos {
    private AiBusinessDtos() {}

    public record OverbookingRequest(Long roomTypeId, @NotNull LocalDate date,
                                     @DecimalMin("0") @DecimalMax("1") Double riskThreshold,
                                     @DecimalMin("0") BigDecimal relocationCost,
                                     @Min(1) Integer maxExtraBookings,
                                     @Min(1000) @Max(100000) Integer runs) {}

    public record SimulationRequest(Long roomTypeId, @NotNull LocalDate date,
                                    @DecimalMin(value = "0", inclusive = false)
                                    @DecimalMax(value = "1", inclusive = false) Double riskThreshold,
                                    @DecimalMin("0") BigDecimal relocationCost,
                                    @Min(1) Integer maxExtraBookings,
                                    @Min(1000) @Max(100000) Integer runs,
                                    @DecimalMin("0") Double cancellationProbabilityMultiplier,
                                    @Min(0) Integer roomsOutOfService,
                                    Integer capacityOverride,
                                    @Min(0) @NotNull Integer extraBookings) {}

    public record TimeSeriesPoint(LocalDate date, double value) {}

    public record KpiSummary(LocalDate from, LocalDate to, long totalReservations,
                             double occupancyRate, double adr, double revpar,
                             double cancellationRate, double revenue, double revenueCollected,
                             double amountOutstanding, double averageLeadTimeDays,
                             Map<String, Long> reservationsByStatus,
                             Map<String, Long> reservationsByChannel,
                             Map<String, Long> reservationsBySegment,
                             Map<String, Long> reservationsByRoomType) {}

    public record KpiDistribution(Map<String, Long> byChannel, Map<String, Long> bySegment,
                                  Map<String, Long> byRoomType) {}

    public record RiskOverview(Map<String, Integer> summary, Map<String, Double> totals,
                               List<ReservationDto> reservations) {}
}
