package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.Role;

public record UserDto(Long id, String username, String fullName, Role role, boolean active) {}