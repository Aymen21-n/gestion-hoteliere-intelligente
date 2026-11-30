package ma.emsi.hotel.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.ClientDtos;
import ma.emsi.hotel.dto.LoginRequest;
import ma.emsi.hotel.dto.LoginResponse;
import ma.emsi.hotel.dto.UserDto;
import ma.emsi.hotel.service.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AuthService service;

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return service.login(request);
    }

    @GetMapping("/me")
    public UserDto currentUser(Authentication authentication) {
        return service.currentUser(authentication.getName());
    }

    @PostMapping("/register-client")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginResponse registerClient(@Valid @RequestBody ClientDtos.RegistrationRequest request) {
        return service.registerClient(request);
    }
}