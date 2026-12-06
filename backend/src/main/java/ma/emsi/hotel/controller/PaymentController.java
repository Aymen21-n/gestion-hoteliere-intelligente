package ma.emsi.hotel.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.PaymentDtos;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.service.PaymentGateway;
import ma.emsi.hotel.service.PaymentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class PaymentController {
    private final PaymentService payments;
    private final PaymentGateway gateway;
    private final ObjectMapper objectMapper;

    @PostMapping("/api/payments/webhook")
    public ResponseEntity<Map<String, Boolean>> webhook(
            @RequestHeader(value = "X-Payment-Signature", required = false) String signature,
            @RequestBody String payload) {
        if (!gateway.verifyWebhookSignature(payload, signature))
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("accepted", false));
        PaymentDtos.WebhookEvent event;
        try {
            event = objectMapper.readValue(payload, PaymentDtos.WebhookEvent.class);
        } catch (Exception e) {
            throw new BadRequestException("Evenement webhook invalide");
        }
        return ResponseEntity.ok(Map.of("accepted", payments.processWebhook(event)));
    }

    @PostMapping("/api/payments/reservations/{reservationId}")
    public PaymentDtos.PaymentView createStaff(@PathVariable Long reservationId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody PaymentDtos.CreateRequest request) {
        return payments.createStaff(reservationId, idempotencyKey, request);
    }

    @GetMapping("/api/payments/reservations/{reservationId}")
    public List<PaymentDtos.PaymentView> staffList(@PathVariable Long reservationId) {
        return payments.forReservation(reservationId);
    }

    @PostMapping("/api/payments/{paymentId}/confirm")
    public PaymentDtos.PaymentView confirmStaff(@PathVariable Long paymentId,
                                                 @Valid @RequestBody PaymentDtos.ConfirmRequest request) {
        return payments.confirm(paymentId, null, request.testCardNumber());
    }

    @PostMapping("/api/payments/{paymentId}/refund")
    public PaymentDtos.RefundView refund(@PathVariable Long paymentId,
                                         @Valid @RequestBody PaymentDtos.RefundRequest request) {
        return payments.refund(paymentId, request.reason());
    }

    @GetMapping("/api/payments/{paymentId}/refunds")
    public List<PaymentDtos.RefundView> refunds(@PathVariable Long paymentId) {
        return payments.refunds(paymentId);
    }

    @PostMapping("/api/me/reservations/{reservationId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentDtos.PaymentView createClient(Authentication authentication, @PathVariable Long reservationId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody PaymentDtos.ClientCreateRequest request) {
        return payments.createClient(reservationId, payments.customerId(authentication.getName()), idempotencyKey,
                new PaymentDtos.CreateRequest(ma.emsi.hotel.domain.PaymentMethod.CARD, request.paymentOption()));
    }

    @PostMapping("/api/me/payments/{paymentId}/confirm")
    public PaymentDtos.PaymentView confirmClient(Authentication authentication, @PathVariable Long paymentId,
                                                 @Valid @RequestBody PaymentDtos.ConfirmRequest request) {
        return payments.confirm(paymentId, payments.customerId(authentication.getName()), request.testCardNumber());
    }

    @GetMapping("/api/me/payments")
    public List<PaymentDtos.PaymentView> clientList(Authentication authentication) {
        return payments.forCustomer(payments.customerId(authentication.getName()));
    }
}
