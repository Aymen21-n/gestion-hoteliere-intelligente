package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.ClientDtos;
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
import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.domain.Role;
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.ClientRepository;
import org.springframework.security.crypto.password.PasswordEncoder;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AuthService {
    private final AuthenticationManager authenticationManager;
    private final UserRepository users;
    private final JwtService jwtService;
    private final ClientRepository clientRepository;
    private final PasswordEncoder passwordEncoder;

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

    @Transactional
    public LoginResponse registerClient(ClientDtos.RegistrationRequest request) {
        String email = request.email().trim().toLowerCase();
        if (users.existsByUsername(email)) throw new ConflictException("Adresse e-mail déjà utilisée");
        if (clientRepository.existsByEmail(email)) throw new ConflictException("Adresse e-mail déjà utilisée");

        User user = new User();
        user.setUsername(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName((request.firstName().trim() + " " + request.lastName().trim()).trim());
        user.setRole(Role.CLIENT);
        user.setActive(true);
        user = users.save(user);

        Client client = new Client();
        client.setUser(user);
        client.setFirstName(request.firstName().trim());
        client.setLastName(request.lastName().trim());
        client.setEmail(email);
        client.setPhone(request.phone() == null ? null : request.phone().trim());
        client.setCountry(request.country() == null ? null : request.country().toUpperCase());
        clientRepository.save(client);

        return new LoginResponse(jwtService.generateToken(user), "Bearer", expirationSeconds, Mapper.toDto(user));
    }
}