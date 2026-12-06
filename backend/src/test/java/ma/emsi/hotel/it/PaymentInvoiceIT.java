package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import ma.emsi.hotel.domain.Payment;

class PaymentInvoiceIT extends IntegrationTestBase {
    @Value("${hotel.payment.webhook-secret}")
    private String webhookSecret;

    @Test
    void paymentWebhookInvoicePdfAndClientIsolation() throws Exception {
        String staff = token("it-reception", PASSWORD);
        String admin = adminToken();
        long type = createRoomType("PAY", admin);
        createRoom(type, "PAY-1", admin);
        String owner = registerClient("pay-owner@example.com");
        String anotherClient = registerClient("pay-other@example.com");
        LocalDate checkIn = LocalDate.now().plusDays(60);
        MvcResult reservationResult = mockMvc.perform(post("/api/me/reservations")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":" + type + ",\"checkInDate\":\"" + checkIn
                                + "\",\"checkOutDate\":\"" + checkIn.plusDays(2)
                                + "\",\"adults\":1,\"nightlyRate\":0.01}"))
                .andExpect(status().isCreated()).andReturn();
        long reservationId = objectMapper.readTree(reservationResult.getResponse().getContentAsString())
                .get("id").asLong();

        MvcResult intentResult = mockMvc.perform(post("/api/me/reservations/" + reservationId + "/payments")
                        .header("Authorization", bearer(owner)).header("Idempotency-Key", "it-deposit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentOption\":\"DEPOSIT\",\"amount\":0.01}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(88.20))
                .andExpect(jsonPath("$.totalTtc").value(294.00))
                .andReturn();
        long paymentId = objectMapper.readTree(intentResult.getResponse().getContentAsString())
                .get("id").asLong();

        String event = "{\"event_id\":\"it-event-1\",\"type\":\"payment.succeeded\","
                + "\"payment_id\":" + paymentId + ",\"status\":\"SUCCEEDED\"}";
        String signature = sign(event);
        mockMvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Payment-Signature", signature).content(event))
                .andExpect(status().isOk()).andExpect(jsonPath("$.accepted").value(true));
        mockMvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Payment-Signature", signature).content(event))
                .andExpect(status().isOk()).andExpect(jsonPath("$.accepted").value(false));
        mockMvc.perform(get("/api/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentStatus").value("PARTIAL"));

        mockMvc.perform(post("/api/payments/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)).header("Idempotency-Key", "it-balance")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"method\":\"CASH\",\"paymentOption\":\"FULL\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amount").value(205.80));
        mockMvc.perform(post("/api/invoices/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.number").value(org.hamcrest.Matchers.startsWith("INV-")))
                .andExpect(jsonPath("$.total").value(294.00));
        MvcResult issuedAgain = mockMvc.perform(post("/api/invoices/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andReturn();
        long firstInvoiceId = objectMapper.readTree(issuedAgain.getResponse().getContentAsString()).get("id").asLong();

        MvcResult invoiceResult = mockMvc.perform(get("/api/me/invoices")
                        .header("Authorization", bearer(owner))).andExpect(status().isOk()).andReturn();
        long invoiceId = objectMapper.readTree(invoiceResult.getResponse().getContentAsString()).get(0).get("id").asLong();
        org.junit.jupiter.api.Assertions.assertEquals(firstInvoiceId, invoiceId);
        mockMvc.perform(get("/api/me/invoices/" + invoiceId + "/pdf")
                        .header("Authorization", bearer(owner)))
                .andExpect(status().isOk()).andExpect(content().contentType(MediaType.APPLICATION_PDF));
        mockMvc.perform(get("/api/me/invoices/" + invoiceId)
                        .header("Authorization", bearer(anotherClient)))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/me/payments/" + paymentId + "/confirm")
                        .header("Authorization", bearer(anotherClient)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"testCardNumber\":\"4111111111111111\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/payments/reservations/" + reservationId)
                        .header("Authorization", bearer(owner)))
                .andExpect(status().isForbidden());
    }

    @Test
    void cancellationRefundsPaymentAndIssuesRelatedCreditNote() throws Exception {
        String staff = token("it-reception", PASSWORD);
        String admin = adminToken();
        long type = createRoomType("REF", admin);
        createRoom(type, "REF-1", admin);
        String owner = registerClient("refund-owner@example.com");
        LocalDate checkIn = LocalDate.now().plusDays(70);
        MvcResult reservationResult = mockMvc.perform(post("/api/me/reservations")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":" + type + ",\"checkInDate\":\"" + checkIn
                                + "\",\"checkOutDate\":\"" + checkIn.plusDays(2) + "\",\"adults\":1}"))
                .andExpect(status().isCreated()).andReturn();
        long reservationId = objectMapper.readTree(reservationResult.getResponse().getContentAsString())
                .get("id").asLong();
        MvcResult intent = mockMvc.perform(post("/api/me/reservations/" + reservationId + "/payments")
                        .header("Authorization", bearer(owner)).header("Idempotency-Key", "cancel-full")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentOption\":\"FULL\"}"))
                .andExpect(status().isCreated()).andReturn();
        long paymentId = objectMapper.readTree(intent.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(post("/api/me/payments/" + paymentId + "/confirm")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"testCardNumber\":\"4111111111111111\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
        long invoiceId = idFrom(mockMvc.perform(post("/api/invoices/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andReturn());

        mockMvc.perform(post("/api/me/reservations/" + reservationId + "/cancel")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Changed plans\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELED"))
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));
        mockMvc.perform(get("/api/payments/" + paymentId + "/refunds")
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("SUCCEEDED"));
        MvcResult invoiceList = mockMvc.perform(get("/api/invoices/reservations/" + reservationId)
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andReturn();
        var invoiceNodes = objectMapper.readTree(invoiceList.getResponse().getContentAsString());
        boolean linkedCreditNote = false;
        for (var node : invoiceNodes) {
            if ("CREDIT_NOTE".equals(node.get("type").asText())
                    && node.get("relatedInvoiceId").asLong() == invoiceId) linkedCreditNote = true;
        }
        assertTrue(linkedCreditNote);
    }

    @Test
    void cancellationContinuesWhenGatewayRefundFails() throws Exception {
        String staff = token("it-reception", PASSWORD);
        String admin = adminToken();
        long type = createRoomType("FAIL", admin);
        createRoom(type, "FAIL-1", admin);
        String owner = registerClient("refund-failure@example.com");
        LocalDate checkIn = LocalDate.now().plusDays(80);
        MvcResult reservationResult = mockMvc.perform(post("/api/me/reservations")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":" + type + ",\"checkInDate\":\"" + checkIn
                                + "\",\"checkOutDate\":\"" + checkIn.plusDays(2) + "\",\"adults\":1}"))
                .andExpect(status().isCreated()).andReturn();
        long reservationId = objectMapper.readTree(reservationResult.getResponse().getContentAsString())
                .get("id").asLong();
        MvcResult intent = mockMvc.perform(post("/api/me/reservations/" + reservationId + "/payments")
                        .header("Authorization", bearer(owner)).header("Idempotency-Key", "failure-full")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"paymentOption\":\"FULL\"}"))
                .andExpect(status().isCreated()).andReturn();
        long paymentId = objectMapper.readTree(intent.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(post("/api/me/payments/" + paymentId + "/confirm")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"testCardNumber\":\"4111111111111111\"}"))
                .andExpect(status().isOk());
        Payment payment = payments.findById(paymentId).orElseThrow();
        payment.setGatewayReference("sim_refund_failure");
        payments.save(payment);

        mockMvc.perform(post("/api/me/reservations/" + reservationId + "/cancel")
                        .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELED"))
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));
        mockMvc.perform(get("/api/payments/" + paymentId + "/refunds")
                        .header("Authorization", bearer(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("PENDING"));
    }

    @Test
    void invalidWebhookSignatureReturnsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Payment-Signature", "bad").content("{}"))
                .andExpect(status().isUnauthorized());
    }

    private String registerClient(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register-client")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Test\",\"lastName\":\"Payer\",\"email\":\"" + email
                                + "\",\"country\":\"MAR\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isCreated()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private String sign(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }
}
