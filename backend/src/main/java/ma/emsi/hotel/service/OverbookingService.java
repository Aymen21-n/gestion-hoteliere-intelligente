package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.config.AiProperties;
import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.dto.AiDtos;
import ma.emsi.hotel.dto.AiBusinessDtos;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class OverbookingService {
    private final ReservationRepository reservations;
    private final RoomRepository rooms;
    private final AiClient ai;
    private final AiProperties properties;

    private static final List<ReservationStatus> ACTIVE =
            List.of(ReservationStatus.CONFIRMED, ReservationStatus.CHECKED_IN);

    public Map<String, Object> recommend(AiBusinessDtos.OverbookingRequest request) {
        if (request.date() == null) throw new IllegalArgumentException("date est obligatoire");
        Long typeId = request.roomTypeId();
        int capacity = capacity(typeId) - 0;
        if (capacity <= 0) throw new IllegalArgumentException("Aucune chambre opérationnelle pour cette date");
        List<Reservation> active = reservations.activeAt(request.date(), ACTIVE, typeId);
        List<AiDtos.BookingProbability> bookings = probabilities(active, 1.0);

        double threshold = request.riskThreshold() != null ? request.riskThreshold()
                : properties.getRiskThreshold().doubleValue();
        double relocation = request.relocationCost() != null ? request.relocationCost().doubleValue()
                : properties.getRelocationCost().doubleValue();
        int maxExtra = request.maxExtraBookings() != null ? request.maxExtraBookings() : 20;
        int runs = request.runs() != null ? request.runs() : properties.getNSimulations();

        AiDtos.OverbookingRequestAi aiRequest = new AiDtos.OverbookingRequestAi(
                bookings, capacity, threshold, null, maxExtra,
                properties.getRevenuePerRoom().doubleValue(), relocation, runs, properties.getSeed());
        Map<String, Object> response = ai.overbooking(aiRequest);

        List<Map<String, Object>> curve = riskCurve(response);
        Number recommended = (Number) response.getOrDefault("recommended_extra", 0);
        Number refusal = riskAtCurve(curve, recommended.intValue());
        Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("date", request.date().toString());
        result.put("capacity", capacity);
        result.put("confirmedReservations", active.size());
        result.put("expectedCancellations", active.stream().mapToDouble(r -> cancellationProbability(r)).sum());
        result.put("expectedShowUps", ((Number) response.getOrDefault("expected_shows", 0)).doubleValue());
        result.put("riskThreshold", threshold);
        result.put("recommendedExtraBookings", recommended.intValue());
        result.put("refusalRiskAtRecommendation", refusal.doubleValue());
        result.put("expectedGain", ((Number) response.getOrDefault("expected_gain", 0)).doubleValue());
        result.put("modelVersion", "ai-service");
        result.put("riskCurve", curve);
        return result;
    }

    public Map<String, Object> simulate(AiBusinessDtos.SimulationRequest request) {
        if (request.date() == null) throw new IllegalArgumentException("date est obligatoire");
        int capacity = request.capacityOverride() != null ? request.capacityOverride()
                : Math.max(0, capacity(request.roomTypeId()) - (request.roomsOutOfService() != null ? request.roomsOutOfService() : 0));
        if (capacity <= 0) throw new IllegalArgumentException("Capacité simulée invalide");
        List<Reservation> active = reservations.activeAt(request.date(), ACTIVE, request.roomTypeId());
        double multiplier = request.cancellationProbabilityMultiplier() != null
                ? request.cancellationProbabilityMultiplier() : 1.0;
        List<AiDtos.BookingProbability> bookings = probabilities(active, multiplier);

        int extra = request.extraBookings() != null ? request.extraBookings() : 0;
        double relocation = request.relocationCost() != null ? request.relocationCost().doubleValue()
                : properties.getRelocationCost().doubleValue();
        int runs = request.runs() != null ? request.runs() : properties.getNSimulations();
        double threshold = request.riskThreshold() != null ? request.riskThreshold()
                : properties.getRiskThreshold().doubleValue();
        int maxExtra = Math.max(request.maxExtraBookings() != null ? request.maxExtraBookings() : 20, extra);

        AiDtos.SimulationRequestAi aiRequest = new AiDtos.SimulationRequestAi(
                bookings, capacity, threshold, null, maxExtra,
                properties.getRevenuePerRoom().doubleValue(), relocation, runs, properties.getSeed(), extra);
        Map<String, Object> response = ai.simulate(aiRequest);

        double refusal = ((Number) response.getOrDefault("refusal_risk", 0)).doubleValue();
        AiDtos.OverbookingRequestAi curveRequest = new AiDtos.OverbookingRequestAi(
                bookings, capacity, threshold, null, maxExtra,
                properties.getRevenuePerRoom().doubleValue(), relocation, runs, properties.getSeed());
        List<Map<String, Object>> curve = riskCurve(ai.overbooking(curveRequest));
        upsertRiskCurvePoint(curve, extra, refusal,
                ((Number) response.getOrDefault("expected_gain", 0)).doubleValue());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("date", request.date().toString());
        result.put("capacity", capacity);
        result.put("confirmedReservations", active.size());
        result.put("expectedCancellations", active.stream().mapToDouble(r -> cancellationProbability(r) * multiplier).sum());
        result.put("expectedShowUps", ((Number) response.getOrDefault("expected_shows", 0)).doubleValue());
        result.put("riskThreshold", threshold);
        result.put("recommendedExtraBookings", extra);
        result.put("refusalRiskAtRecommendation", refusal);
        result.put("expectedGain", ((Number) response.getOrDefault("expected_gain", 0)).doubleValue());
        result.put("modelVersion", "ai-service");
        result.put("riskCurve", curve);
        return result;
    }

    private List<Map<String, Object>> riskCurve(Map<String, Object> response) {
        List<Map<String, Object>> curve = new ArrayList<>();
        Object table = response.get("risk_table");
        if (table instanceof List<?> rows) {
            for (Object row : rows) {
                if (row instanceof Map<?, ?> m) {
                    Map<String, Object> point = new LinkedHashMap<>();
                    point.put("extraBookings", numberValue(m, "k", 0).intValue());
                    point.put("refusalRisk", numberValue(m, "refusal_risk", 0).doubleValue());
                    point.put("expectedGain", numberValue(m, "expected_gain", 0).doubleValue());
                    curve.add(point);
                }
            }
        }
        return curve;
    }

    private void upsertRiskCurvePoint(List<Map<String, Object>> curve, int extra,
                                      double refusalRisk, double expectedGain) {
        Map<String, Object> point = curve.stream()
                .filter(row -> ((Number) row.get("extraBookings")).intValue() == extra)
                .findFirst()
                .orElseGet(() -> {
                    Map<String, Object> newPoint = new LinkedHashMap<>();
                    newPoint.put("extraBookings", extra);
                    curve.add(newPoint);
                    return newPoint;
                });
        point.put("refusalRisk", refusalRisk);
        point.put("expectedGain", expectedGain);
    }

    public List<Map<String, Object>> forecast(LocalDate from, int days, Long roomTypeId) {
        LocalDate end = from.plusDays(days);
        List<Reservation> active = reservations.inStayRange(from, end, ACTIVE, roomTypeId);
        int capacity = capacity(roomTypeId);
        List<AiDtos.ForecastBooking> bookings = new ArrayList<>();
        for (Reservation r : active) {
            bookings.add(new AiDtos.ForecastBooking(cancellationProbability(r), r.getCheckInDate(), r.getCheckOutDate()));
        }
        AiDtos.ForecastRequestAi request = new AiDtos.ForecastRequestAi(
                bookings, capacity, from, days, properties.getNSimulations(), properties.getSeed());
        Map<String, Object> response = ai.forecast(request);
        Object forecast = response.get("forecast");
        if (!(forecast instanceof List<?> rows)) throw new IllegalArgumentException("Réponse de prévision IA invalide");
        List<Map<String, Object>> result = new ArrayList<>();
        for (Object row : rows) {
            if (row instanceof Map<?, ?> m) {
                Map<String, Object> day = new LinkedHashMap<>();
                LocalDate night = LocalDate.parse(m.get("date").toString());
                int confirmed = countBookingsOnNight(active, night);
                double occupied = numberValue(m, "expected_shows", 0).doubleValue();
                day.put("date", night.toString()); day.put("capacity", capacity);
                day.put("confirmedReservations", confirmed);
                day.put("expectedCancellations", confirmed - occupied);
                day.put("expectedOccupiedRooms", occupied);
                day.put("expectedOccupancyRate", numberValue(m, "expected_occupancy_rate", 0).doubleValue());

                result.add(day);
            }
        }
        return result;
    }

    private int capacity(Long roomTypeId) {
        if (roomTypeId == null) return (int) rooms.countByStatus(RoomStatus.AVAILABLE);
        return (int) rooms.countByStatusAndRoomTypeId(RoomStatus.AVAILABLE, roomTypeId);
    }

    private List<AiDtos.BookingProbability> probabilities(List<Reservation> reservations, double multiplier) {
        return reservations.stream().map(r -> {
            double p = Math.min(1.0, cancellationProbability(r) * multiplier);
            return new AiDtos.BookingProbability(p);
        }).toList();
    }

    private double cancellationProbability(Reservation r) {
        if (r.getCancellationProbability() == null) return properties.getDefaultCancellationProbability().doubleValue();
        return r.getCancellationProbability().doubleValue();
    }

    private Number riskAtCurve(List<Map<String, Object>> curve, int extra) {
        return curve.stream().filter(m -> ((Number)m.get("extraBookings")).intValue() == extra)
                .map(m -> (Number)m.get("refusalRisk")).findFirst().orElse(0);
    }

    private int countBookingsOnNight(List<Reservation> reservations, LocalDate night) {
        return (int) reservations.stream().filter(r -> !r.getCheckInDate().isAfter(night)
                && r.getCheckOutDate().isAfter(night)).count();
    }

    private Number numberValue(Map<?, ?> map, String key, Number fallback) {
        Object value = map.get(key);
        return value instanceof Number n ? n : fallback;
    }

}
