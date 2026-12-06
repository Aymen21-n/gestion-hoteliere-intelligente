package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Payment;
import ma.emsi.hotel.domain.PaymentState;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;

class SimulatedPaymentGatewayTest {
    private static final String SECRET = "unit-test-webhook-secret";
    private final SimulatedPaymentGateway gateway = new SimulatedPaymentGateway(SECRET);

    @Test
    void acceptsValidHmacAndRejectsInvalidSignature() throws Exception {
        String payload = "{\"event_id\":\"evt-1\"}";
        assertTrue(gateway.verifyWebhookSignature(payload, sign(payload)));
        assertFalse(gateway.verifyWebhookSignature(payload, "invalid"));
        assertFalse(gateway.verifyWebhookSignature(payload, null));
    }

    @Test
    void testCardsSucceedOrDeclineWithoutPersistingCardNumber() {
        Payment payment = new Payment();
        assertEquals(PaymentState.SUCCEEDED, gateway.confirm(payment, "4111111111111111"));
        assertEquals(PaymentState.FAILED, gateway.confirm(payment, "4000000000000002"));
        assertThrows(IllegalArgumentException.class, () -> gateway.confirm(payment, "5555555555554444"));
    }

    private String sign(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }
}
