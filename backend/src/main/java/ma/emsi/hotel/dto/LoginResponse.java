package ma.emsi.hotel.dto;

public record LoginResponse(String accessToken, String tokenType, long expiresIn, UserDto user) {}