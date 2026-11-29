package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.Role;
import jakarta.validation.constraints.Size;

public record UserUpdateRequest(
        @Size(max = 100) String fullName,
        Role role,
        Boolean active,
        @Size(min = 8, max = 72) String password) {}