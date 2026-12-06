package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Payment;
import ma.emsi.hotel.domain.PaymentState;

import java.math.BigDecimal;

public interface PaymentGateway {
    String createPaymentIntent(Payment payment);
    PaymentState confirm(Payment payment, String testCardNumber);
    String refund(Payment payment, BigDecimal amount);
    boolean verifyWebhookSignature(String payload, String signature);
}
