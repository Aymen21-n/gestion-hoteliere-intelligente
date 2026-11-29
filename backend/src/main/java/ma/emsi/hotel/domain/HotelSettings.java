package ma.emsi.hotel.domain;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;

@Entity
@Table(name = "hotel_settings")
@Getter @Setter @NoArgsConstructor
public class HotelSettings {
    public static final int SINGLETON_ID = 1;

    @Id
    private Integer id = SINGLETON_ID;

    @Column(name = "hotel_name", nullable = false, length = 150)
    private String hotelName;

    @Column(name = "overbooking_risk_threshold", nullable = false, precision = 5, scale = 4)
    private BigDecimal overbookingRiskThreshold;

    @Column(name = "relocation_cost_per_guest", nullable = false, precision = 10, scale = 2)
    private BigDecimal relocationCostPerGuest;

    @Column(name = "low_risk_max", nullable = false, precision = 4, scale = 3)
    private BigDecimal lowRiskMax;

    @Column(name = "high_risk_min", nullable = false, precision = 4, scale = 3)
    private BigDecimal highRiskMin;
}