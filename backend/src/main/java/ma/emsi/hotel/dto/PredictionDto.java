package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.PredictionStatus;
import ma.emsi.hotel.domain.RiskLevel;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record PredictionDto(PredictionStatus status, BigDecimal cancellationProbability, RiskLevel riskLevel,
                            List<FactorDto> topFactors, String modelVersion, LocalDateTime computedAt) {}