package ma.emsi.hotel.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "reservations")
@Getter @Setter @NoArgsConstructor
public class Reservation {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30, unique = true)
    private String reference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "client_id", nullable = false)
    private Client client;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_type_id", nullable = false)
    private RoomType roomType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id")
    private Room room;

    @Column(name = "check_in_date", nullable = false)
    private LocalDate checkInDate;

    @Column(name = "check_out_date", nullable = false)
    private LocalDate checkOutDate;

    @Column(nullable = false)
    private int adults;

    @Column(nullable = false)
    private int children;

    @Column(nullable = false)
    private int babies;

    @Column(name = "meal_plan", length = 10)
    private String mealPlan;

    @Column(name = "deposit_type", length = 15)
    private String depositType;

    @Column(name = "market_segment", length = 20)
    private String marketSegment;

    @Column(name = "distribution_channel", length = 15)
    private String distributionChannel;

    @Column(name = "customer_type", length = 20)
    private String customerType;

    @Column(name = "nightly_rate", nullable = false, precision = 10, scale = 2)
    private BigDecimal nightlyRate;

    @Column(name = "special_requests", nullable = false)
    private int specialRequests;

    @Column(name = "parking_spaces", nullable = false)
    private int parkingSpaces;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 15)
    private ReservationStatus status = ReservationStatus.CONFIRMED;

    @Column(name = "cancel_reason")
    private String cancelReason;

    @Column(name = "total_nights", nullable = false)
    private int totalNights;

    @Column(name = "total_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalPrice;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "payment_status", nullable = false, length = 20)
    private PaymentStatus paymentStatus = PaymentStatus.UNPAID;

    @Column(name = "lead_time_days", nullable = false)
    private int leadTimeDays;

    @Column(name = "booking_changes", nullable = false)
    private int bookingChanges;

    @Column(name = "is_repeated_guest", nullable = false)
    private boolean repeatedGuest;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "prediction_status", nullable = false, length = 15)
    private PredictionStatus predictionStatus = PredictionStatus.NOT_COMPUTED;

    @Column(name = "cancellation_probability", precision = 6, scale = 5)
    private BigDecimal cancellationProbability;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "risk_level", length = 10)
    private RiskLevel riskLevel;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "top_factors", columnDefinition = "json")
    private List<Map<String, Object>> topFactors;

    @Column(name = "model_version", length = 50)
    private String modelVersion;

    @Column(name = "prediction_computed_at")
    private LocalDateTime predictionComputedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}