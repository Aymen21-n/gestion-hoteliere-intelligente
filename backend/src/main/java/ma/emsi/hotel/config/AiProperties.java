package ma.emsi.hotel.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.ai")
public class AiProperties {
    private String baseUrl = "http://localhost:8000";
    private int connectTimeoutMs = 2000;
    private int readTimeoutMs = 5000;
    private String hotelName = "City Hotel";
    private BigDecimal defaultCancellationProbability = new BigDecimal("0.30");
    private BigDecimal riskThreshold = new BigDecimal("0.05");
    private BigDecimal revenuePerRoom = new BigDecimal("100.00");
    private BigDecimal relocationCost = new BigDecimal("100.00");
    private int nSimulations = 10000;
    private int seed = 42;
}

