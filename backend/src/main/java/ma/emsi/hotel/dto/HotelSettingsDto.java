package ma.emsi.hotel.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record HotelSettingsDto(
        String hotelName,
        Integer totalRooms,
        @NotNull @DecimalMin("0.0") @DecimalMax("1.0") BigDecimal overbookingRiskThreshold,
        @NotNull @DecimalMin("0.0") BigDecimal relocationCostPerGuest,
        BigDecimal lowRiskMax,
        BigDecimal highRiskMin) {}