package ma.emsi.hotel.controller;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.RiskLevel;
import ma.emsi.hotel.dto.AiBusinessDtos;
import ma.emsi.hotel.service.KpiService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class KpiController {
    private final KpiService kpi;

    @GetMapping("/api/kpi/summary")
    public AiBusinessDtos.KpiSummary summary(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return kpi.summary(from, to);
    }

    @GetMapping("/api/kpi/timeseries")
    public List<AiBusinessDtos.TimeSeriesPoint> timeSeries(
            @RequestParam String metric,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") String granularity,
            @RequestParam(required = false) Long roomTypeId) {
        return kpi.timeSeries(metric, from, to, granularity, roomTypeId);
    }

    @GetMapping("/api/kpi/distribution")
    public AiBusinessDtos.KpiDistribution distribution(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return kpi.distribution(from, to);
    }

    @GetMapping("/api/risks/overview")
    public Map<String, Object> riskOverview(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate arrivalFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate arrivalTo,
            @RequestParam(required = false) RiskLevel minLevel) {
        return kpi.riskOverview(arrivalFrom, arrivalTo, minLevel);
    }
}

