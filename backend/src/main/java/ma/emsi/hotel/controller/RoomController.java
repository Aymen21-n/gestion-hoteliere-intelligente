package ma.emsi.hotel.controller;

import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.dto.PageResponse;
import ma.emsi.hotel.dto.RoomDto;
import ma.emsi.hotel.dto.RoomRequest;
import ma.emsi.hotel.service.RoomService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/rooms")
@RequiredArgsConstructor
public class RoomController {
    private final RoomService service;

    @GetMapping
    public PageResponse<RoomDto> list(@RequestParam(required = false) Long roomTypeId,
                                      @RequestParam(required = false) RoomStatus status,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return service.list(roomTypeId, status, page, size);
    }

    @GetMapping("/available")
    public List<RoomDto> available(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
                                   @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
                                   @RequestParam(required = false) Long roomTypeId) {
        return service.available(checkIn, checkOut, roomTypeId);
    }

    @GetMapping("/{id}")
    public RoomDto get(@PathVariable Long id) { return service.get(id); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RoomDto create(@Valid @RequestBody RoomRequest r) { return service.create(r); }

    @PutMapping("/{id}")
    public RoomDto update(@PathVariable Long id, @Valid @RequestBody RoomRequest r) { return service.update(id, r); }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}