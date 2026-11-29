package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.*;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public record ReservationRequest(
        @NotNull Long clientId,
        @NotNull Long roomTypeId,
        Long roomId,
        @NotNull LocalDate checkInDate,
        @NotNull LocalDate checkOutDate,
        @Min(1) int adults,
        @Min(0) Integer children,
        @Min(0) Integer babies,
        MealPlan mealPlan,
        DepositType depositType,
        MarketSegment marketSegment,
        DistributionChannel distributionChannel,
        CustomerType customerType,
        @NotNull @DecimalMin("0.0") BigDecimal nightlyRate,
        @Min(0) Integer specialRequests,
        @Min(0) Integer parkingSpaces) {}