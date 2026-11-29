package ma.emsi.hotel.dto;

import java.time.LocalDateTime;

public record ClientDto(Long id, String firstName, String lastName, String email, String phone, String country,
                        int previousCancellations, int previousBookingsNotCanceled, LocalDateTime createdAt) {}