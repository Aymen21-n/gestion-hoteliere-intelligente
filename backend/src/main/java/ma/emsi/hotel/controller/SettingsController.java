package ma.emsi.hotel.controller;

import ma.emsi.hotel.dto.HotelSettingsDto;
import ma.emsi.hotel.service.HotelSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings/hotel")
@RequiredArgsConstructor
public class SettingsController {
    private final HotelSettingsService service;

    @GetMapping
    public HotelSettingsDto get() { return service.get(); }

    @PutMapping
    public HotelSettingsDto update(@Valid @RequestBody HotelSettingsDto d) { return service.update(d); }
}