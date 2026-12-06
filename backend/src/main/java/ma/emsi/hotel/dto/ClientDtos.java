package ma.emsi.hotel.dto;

import jakarta.validation.constraints.*;
import ma.emsi.hotel.domain.ReservationStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public class ClientDtos {
    public record RegistrationRequest(
            @NotBlank @Size(max=100) String firstName,
            @NotBlank @Size(max=100) String lastName,
            @NotBlank @Email @Size(max=150) String email,
            @Size(max=30) String phone,
            @NotBlank @Pattern(regexp="^[A-Za-z]{3}$") String country,
            @NotBlank @Size(min=8,max=72) String password) {}

    public record Profile(Long id, String firstName, String lastName, String email,
                          String phone, String country) {}

    public record ProfileUpdateRequest(@NotBlank @Size(max=100) String firstName,
                                       @NotBlank @Size(max=100) String lastName,
                                       @Size(max=30) String phone,
                                       @Pattern(regexp="^[A-Za-z]{3}$") String country) {}

    public record Availability(Long roomTypeId, String code, String name, int maxGuests,
                               int available, BigDecimal pricePerNight, BigDecimal totalPrice) {}

    public record ReservationCreateRequest(@NotNull Long roomTypeId,
                                           @NotNull LocalDate checkInDate,
                                           @NotNull LocalDate checkOutDate,
                                           @Min(1) int adults,
                                           @Min(0) Integer children,
                                           /* ignored by server-side validation; price is never accepted */
                                           BigDecimal nightlyRate) {}

    public record ReservationView(Long id, String reference, ReservationStatus status,
                                  ma.emsi.hotel.domain.PaymentStatus paymentStatus,
                                  Long roomTypeId, String roomTypeCode, String roomTypeName,
                                  LocalDate checkInDate, LocalDate checkOutDate,
                                  int adults, int children, BigDecimal nightlyRate,
                                  int totalNights, BigDecimal totalPrice,
                                  String distributionChannel, String marketSegment,
                                  java.time.LocalDateTime createdAt, java.time.LocalDateTime updatedAt) {}
}
