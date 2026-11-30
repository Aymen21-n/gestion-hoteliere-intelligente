package ma.emsi.hotel.service;

import ma.emsi.hotel.config.AiProperties;
import ma.emsi.hotel.dto.AiDtos;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AiClientTest {
    private MockWebServer server;
    private AiClient client;

    @BeforeEach
    void start() throws IOException {
        server = new MockWebServer();
        server.start();
        AiProperties p = new AiProperties();
        p.setBaseUrl(server.url("/").toString());
        p.setConnectTimeoutMs(100);
        p.setReadTimeoutMs(100);
        client = new AiClient(p);
    }

    @AfterEach
    void stop() throws IOException { server.shutdown(); }

    private AiDtos.PredictionFeatures features() {
        return new AiDtos.PredictionFeatures(12, LocalDate.now().plusDays(12), LocalDate.now().plusDays(15),
                2, 0, 0, "NO_MEAL", "NO_DEPOSIT", "DIRECT", "DIRECT", "TRANSIENT",
                "A", new BigDecimal("125.00"), 0, 0, 0, false, 0, 0, null, "City Hotel", false);
    }

    @Test
    void predictSuccess() {
        server.enqueue(new MockResponse().setResponseCode(200).setHeader("Content-Type", "application/json")
                .setBody("{\"cancellationProbability\":0.42,\"topFactors\":[{\"feature\":\"lead_time\"}],\"modelVersion\":\"v2\"}"));
        var result = client.predict(features());
        assertTrue(result.isPresent());
        assertEquals(0.42, result.get().cancellationProbability());
    }

    @Test
    void predictReturnsUnavailableOn500() {
        server.enqueue(new MockResponse().setResponseCode(500).setBody("error"));
        assertTrue(client.predict(features()).isEmpty());
    }

    @Test
    void predictReturnsUnavailableOnInvalidJson() {
        server.enqueue(new MockResponse().setResponseCode(200).setHeader("Content-Type", "application/json")
                .setBody("{not-json}"));
        assertTrue(client.predict(features()).isEmpty());
    }

    @Test
    void predictReturnsUnavailableOnTimeout() {
        server.enqueue(new MockResponse().setBody("{}").setBodyDelay(250, java.util.concurrent.TimeUnit.MILLISECONDS));
        assertTrue(client.predict(features()).isEmpty());
    }
}
