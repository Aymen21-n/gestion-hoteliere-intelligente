package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Payment;
import ma.emsi.hotel.domain.PaymentState;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

@Component
public class SimulatedPaymentGateway implements PaymentGateway {
    private final byte[] webhookSecret;

    public SimulatedPaymentGateway(@Value("${hotel.payment.webhook-secret}") String webhookSecret) {
        this.webhookSecret = webhookSecret.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String createPaymentIntent(Payment payment) {
        return "sim_" + UUID.randomUUID();
    }

    @Override
    public PaymentState confirm(Payment payment, String testCardNumber) {
        if ("4111111111111111".equals(testCardNumber)) return PaymentState.SUCCEEDED;
        if ("4000000000000002".equals(testCardNumber)) return PaymentState.FAILED;
        throw new IllegalArgumentException("Numéro de carte de test inconnu");
    }

    @Override
    public String refund(Payment payment, BigDecimal amount) {
        if (payment.getGatewayReference() != null
                && payment.getGatewayReference().contains("refund_failure")) {
            throw new IllegalStateException("Remboursement simulé indisponible");
        }
        return "sim_refund_" + UUID.randomUUID();
    }

    @Override
    public boolean verifyWebhookSignature(String payload, String signature) {
        if (signature == null || signature.isBlank()) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret, "HmacSHA256"));
            byte[] expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)))
                    .getBytes(StandardCharsets.US_ASCII);
            byte[] provided = signature.trim().getBytes(StandardCharsets.US_ASCII);
            return MessageDigest.isEqual(expected, provided);
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("Impossible de vérifier la signature du webhook", e);
        }
    }
}
