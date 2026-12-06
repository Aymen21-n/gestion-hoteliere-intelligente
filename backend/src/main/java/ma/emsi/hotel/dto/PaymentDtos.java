package ma.emsi.hotel.dto;

import jakarta.validation.constraints.NotNull;
import ma.emsi.hotel.domain.PaymentMethod;
import ma.emsi.hotel.domain.PaymentOption;
import ma.emsi.hotel.domain.PaymentState;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public final class PaymentDtos {
    private PaymentDtos() {}

    public record CreateRequest(@NotNull PaymentMethod method, @NotNull PaymentOption paymentOption) {}
    public record ClientCreateRequest(@NotNull PaymentOption paymentOption) {}
    public record ConfirmRequest(@jakarta.validation.constraints.NotBlank String testCardNumber) {}
    public record RefundRequest(@jakarta.validation.constraints.NotBlank
                                @jakarta.validation.constraints.Size(max = 255) String reason) {}
    public record WebhookEvent(@jakarta.validation.constraints.NotBlank String event_id,
                               @jakarta.validation.constraints.NotBlank String type,
                               @NotNull Long payment_id,
                               @NotNull PaymentState status) {}
    public record PaymentView(Long id, Long reservationId, BigDecimal amount, String currency,
                              PaymentMethod method, PaymentOption paymentOption, PaymentState status,
                              LocalDateTime createdAt, BigDecimal totalTtc, BigDecimal alreadyPaid,
                              BigDecimal remaining, BigDecimal selectedOptionAmount) {}
    public record RefundView(Long id, Long paymentId, BigDecimal amount, String reason,
                             String status, String gatewayReference, LocalDateTime createdAt) {}
}
