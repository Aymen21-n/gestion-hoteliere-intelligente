package ma.emsi.hotel.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.AiBusinessDtos;
import ma.emsi.hotel.dto.AiDtos;
import ma.emsi.hotel.service.AiClient;
import ma.emsi.hotel.service.OverbookingService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class AiOperationsController {
    private final OverbookingService overbooking;
    private final AiClient aiClient;

    @PostMapping("/api/overbooking/recommendation")
    public Map<String, Object> recommend(@Valid @RequestBody AiBusinessDtos.OverbookingRequest request) {
        return overbooking.recommend(request);
    }

    @PostMapping("/api/simulations/overbooking")
    public Map<String, Object> simulate(@Valid @RequestBody AiBusinessDtos.SimulationRequest request) {
        return overbooking.simulate(request);
    }

    @GetMapping("/api/forecast/occupancy")
    public List<Map<String, Object>> forecast(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) Long roomTypeId) {
        if (days < 1 || days > 90) throw new IllegalArgumentException("days doit être compris entre 1 et 90");
        return overbooking.forecast(from != null ? from : LocalDate.now(), days, roomTypeId);
    }

    @GetMapping("/api/ai/model")
    public AiDtos.ModelInfoResponse modelInfo() { return aiClient.modelInfo(); }
}

