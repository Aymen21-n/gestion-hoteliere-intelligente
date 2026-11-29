package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.RoomStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RoomRequest(
        @NotBlank @Size(max = 20) String number,
        Integer floor,
        @NotNull Long roomTypeId,
        RoomStatus status) {}