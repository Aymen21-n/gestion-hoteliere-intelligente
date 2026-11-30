package ma.emsi.hotel.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class AiDtos {
    private AiDtos() {}

    public record PredictionFeatures(
            int lead_time_days,
            LocalDate check_in_date,
            LocalDate check_out_date,
            int adults,
            int children,
            int babies,
            String meal_plan,
            String deposit_type,
            String market_segment,
            String distribution_channel,
            String customer_type,
            String room_type_code,
            BigDecimal nightly_rate,
            int special_requests,
            int parking_spaces,
            int booking_changes,
            boolean is_repeated_guest,
            int previous_cancellations,
            int previous_bookings_not_canceled,
            String country,
            String hotel,
            boolean has_company) {}

    public record BookingProbability(Double cancel_probability) {}

    public record OverbookingRequestAi(
            List<BookingProbability> bookings,
            int capacity,
            Double risk_threshold,
            Double extra_cancel_probability,
            Integer max_extra,
            Double room_revenue,
            Double relocation_cost,
            Integer n_simulations,
            Integer seed) {}

    public record SimulationRequestAi(
            List<BookingProbability> bookings,
            int capacity,
            Double risk_threshold,
            Double extra_cancel_probability,
            Integer max_extra,
            Double room_revenue,
            Double relocation_cost,
            Integer n_simulations,
            Integer seed,
            int extra_bookings) {}

    public record ForecastBooking(Double cancel_probability, LocalDate arrival_date, LocalDate departure_date) {}

    public record ForecastRequestAi(List<ForecastBooking> bookings, int capacity, LocalDate start_date,
                                    int days, Integer n_simulations, Integer seed) {}

    public record PredictionResponse(Double cancellationProbability,
                                     List<Map<String, Object>> topFactors,
                                     String modelVersion) {}

    public record ModelInfoResponse(String version, LocalDateTime trainedAt,
                                    Boolean available, Map<String, Object> metrics) {}

    public record AiUnavailable(String message) {}
}

