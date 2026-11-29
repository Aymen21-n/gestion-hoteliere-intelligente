package ma.emsi.hotel.controller;

import ma.emsi.hotel.dto.RoomTypeDto;
import ma.emsi.hotel.dto.RoomTypeRequest;
import ma.emsi.hotel.service.RoomTypeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/room-types")
@RequiredArgsConstructor
public class RoomTypeController {
    private final RoomTypeService service;

    @GetMapping
    public List<RoomTypeDto> list() { return service.list(); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RoomTypeDto create(@Valid @RequestBody RoomTypeRequest r) { return service.create(r); }

    @PutMapping("/{id}")
    public RoomTypeDto update(@PathVariable Long id, @Valid @RequestBody RoomTypeRequest r) { return service.update(id, r); }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id); }
}