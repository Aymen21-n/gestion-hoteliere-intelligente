package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record ReservationDto(
        Long id, String reference, ReservationStatus status,
        PaymentStatus paymentStatus,
        ClientDto client, RoomTypeDto roomType, RoomDto room,
        Long clientId, Long roomTypeId, Long roomId,
        LocalDate checkInDate, LocalDate checkOutDate,
        int adults, int children, int babies,
        MealPlan mealPlan, DepositType depositType, MarketSegment marketSegment,
        DistributionChannel distributionChannel, CustomerType customerType,
        BigDecimal nightlyRate, int specialRequests, int parkingSpaces,
        int totalNights, BigDecimal totalPrice, int leadTimeDays, int bookingChanges,
        boolean isRepeatedGuest, LocalDateTime createdAt, LocalDateTime updatedAt,
        PredictionDto prediction) {}