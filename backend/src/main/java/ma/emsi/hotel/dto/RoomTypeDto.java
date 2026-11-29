package ma.emsi.hotel.dto;

import java.math.BigDecimal;

public record RoomTypeDto(Long id, String code, String name, int maxGuests, BigDecimal baseRate) {}