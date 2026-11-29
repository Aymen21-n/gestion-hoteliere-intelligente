package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.LoginRequest;
import ma.emsi.hotel.dto.LoginResponse;
import ma.emsi.hotel.dto.UserDto;
import ma.emsi.hotel.exception.InvalidCredentialsException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.UserRepository;
import ma.emsi.hotel.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AuthService {
    private final AuthenticationManager authenticationManager;
    private final UserRepository users;
    private final JwtService jwtService;

    @Value("${app.jwt.expiration-seconds:3600}")
    private long expirationSeconds;

    public LoginResponse login(LoginRequest request) {
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.username(), request.password()));
        } catch (AuthenticationException e) {
            throw new InvalidCredentialsException();
        }

        var user = users.findByUsername(request.username())
                .orElseThrow(InvalidCredentialsException::new);
        if (!user.isActive()) throw new InvalidCredentialsException();
        return new LoginResponse(jwtService.generateToken(user), "Bearer", expirationSeconds, Mapper.toDto(user));
    }

    public UserDto currentUser(String username) {
        return users.findByUsername(username)
                .map(Mapper::toDto)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", username));
    }
}
