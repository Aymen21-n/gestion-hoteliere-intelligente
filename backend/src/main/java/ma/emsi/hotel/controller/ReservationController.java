package ma.emsi.hotel.controller;

import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RiskLevel;
import ma.emsi.hotel.dto.*;
import ma.emsi.hotel.service.ReservationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/reservations")
@RequiredArgsConstructor
public class ReservationController {
    private final ReservationService service;

    @GetMapping
    public PageResponse<ReservationDto> list(
            @RequestParam(required = false) ReservationStatus status,
            @RequestParam(required = false) Long clientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate arrivalFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate arrivalTo,
            @RequestParam(required = false) RiskLevel riskLevel,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return service.list(status, clientId, arrivalFrom, arrivalTo, riskLevel, page, size);
    }

    @GetMapping("/{id}")
    public ReservationDto get(@PathVariable Long id) { return service.get(id); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationDto create(@Valid @RequestBody ReservationRequest r) { return service.create(r); }

    @PutMapping("/{id}")
    public ReservationDto update(@PathVariable Long id, @Valid @RequestBody ReservationRequest r) {
        return service.update(id, r);
    }

    @PostMapping("/{id}/cancel")
    public ReservationDto cancel(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest body) {
        return service.cancel(id, body == null ? null : body.reason());
    }

    @PostMapping("/{id}/check-in")
    public ReservationDto checkIn(@PathVariable Long id) { return service.checkIn(id); }

    @PostMapping("/{id}/check-out")
    public ReservationDto checkOut(@PathVariable Long id) { return service.checkOut(id); }

    @PostMapping("/{id}/prediction")
    public PredictionDto prediction(@PathVariable Long id) { return service.recomputePrediction(id); }

    @PreAuthorize("hasAnyRole('MANAGER','ADMIN')")
    @PostMapping("/predictions/recompute-all")
    public Map<String, Integer> recomputeAll() {
        return Map.of("recomputed", service.recomputeUpcomingWithoutScore());
    }
}