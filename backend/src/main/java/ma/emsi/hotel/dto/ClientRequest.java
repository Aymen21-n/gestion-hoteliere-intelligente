package ma.emsi.hotel.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ClientRequest(
        @NotBlank @Size(max = 100) String firstName,
        @NotBlank @Size(max = 100) String lastName,
        @Email @Size(max = 150) String email,
        @Size(max = 30) String phone,
        @Pattern(regexp = "^[A-Za-z]{3}$", message = "code pays ISO alpha-3 attendu") String country) {}