package ma.emsi.hotel.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record RoomTypeRequest(
        @NotBlank @Size(max = 10) String code,
        @NotBlank @Size(max = 100) String name,
        @Min(1) int maxGuests,
        @NotNull @DecimalMin("0.0") BigDecimal baseRate) {}