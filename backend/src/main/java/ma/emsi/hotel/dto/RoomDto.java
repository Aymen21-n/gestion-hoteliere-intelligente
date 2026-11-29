package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.RoomStatus;

public record RoomDto(Long id, String number, Integer floor, Long roomTypeId, RoomStatus status, RoomTypeDto roomType) {}