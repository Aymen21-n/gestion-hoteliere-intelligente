package ma.emsi.hotel.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.CancelRequest;
import ma.emsi.hotel.dto.ClientDtos;
import ma.emsi.hotel.service.ClientSelfServiceService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequiredArgsConstructor
public class ClientSelfServiceController {
    private final ClientSelfServiceService service;

    @GetMapping("/api/public/availability")
    public List<ClientDtos.Availability> availability(@RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate checkIn,
                                                       @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate checkOut,
                                                       @RequestParam int guests) {
        return service.availability(checkIn, checkOut, guests);
    }

    @GetMapping("/api/me/profile")
    public ClientDtos.Profile profile(Authentication authentication) {
        return service.profile(authentication.getName());
    }

    @PutMapping("/api/me/profile")
    public ClientDtos.Profile updateProfile(Authentication authentication, @Valid @RequestBody ClientDtos.ProfileUpdateRequest request) {
        return service.updateProfile(authentication.getName(), request);
    }

    @GetMapping("/api/me/reservations")
    public List<ClientDtos.ReservationView> reservations(Authentication authentication) {
        return service.listReservations(authentication.getName());
    }

    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("/api/me/reservations")
    public ClientDtos.ReservationView createReservation(Authentication authentication,
                                                         @Valid @RequestBody ClientDtos.ReservationCreateRequest request) {
        return service.createReservation(authentication.getName(), request);
    }

    @GetMapping("/api/me/reservations/{id}")
    public ClientDtos.ReservationView reservation(Authentication authentication, @PathVariable Long id) {
        return service.getReservation(authentication.getName(), id);
    }

    @PostMapping("/api/me/reservations/{id}/cancel")
    public ClientDtos.ReservationView cancel(Authentication authentication, @PathVariable Long id,
                                              @RequestBody(required=false) CancelRequest request) {
        return service.cancel(authentication.getName(), id, request == null ? null : request.reason());
    }
}
