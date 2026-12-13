package ma.emsi.hotel.service;

import lombok.extern.slf4j.Slf4j;
import ma.emsi.hotel.config.AiProperties;
import ma.emsi.hotel.dto.AiDtos;
import ma.emsi.hotel.exception.AiUnavailableException;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Component
public class AiClient {
    private final RestClient client;

    public AiClient(AiProperties properties) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()));
        requestFactory.setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        this.client = RestClient.builder()
                .baseUrl(properties.getBaseUrl())
                .requestFactory(requestFactory)
                .build();
    }

    public Optional<AiDtos.PredictionResponse> predict(AiDtos.PredictionFeatures features) {
        try {
            AiDtos.PredictionResponse response = client.post()
                    .uri("/predict")
                    .body(features)
                    .retrieve()
                    .body(AiDtos.PredictionResponse.class);
            if (!validPrediction(response)) return Optional.empty();
            return Optional.of(response);
        } catch (RestClientException | IllegalArgumentException e) {
            log.warn("Service IA indisponible ou réponse /predict invalide: {}", e.getMessage());
            return Optional.empty();
        }
    }

    public Map<String, Object> overbooking(AiDtos.OverbookingRequestAi request) {
        return unavailableAwarePost("/overbooking", request);
    }

    public Map<String, Object> simulate(AiDtos.SimulationRequestAi request) {
        return unavailableAwarePost("/simulate", request);
    }

    public Map<String, Object> forecast(AiDtos.ForecastRequestAi request) {
        return unavailableAwarePost("/forecast", request);
    }

    public AiDtos.ModelInfoResponse modelInfo() {
        try {
            AiDtos.ModelInfoResponse response = client.get()
                    .uri("/model/info")
                    .retrieve()
                    .body(AiDtos.ModelInfoResponse.class);
            if (response == null || !Boolean.TRUE.equals(response.available()))
                throw new AiUnavailableException("Le modèle d'intelligence artificielle n'est pas disponible.");
            return response;
        } catch (AiUnavailableException e) {
            throw e;
        } catch (RestClientException | IllegalArgumentException e) {
            throw new AiUnavailableException("Service IA indisponible ou réponse /model/info invalide: " + e.getMessage());
        }
    }

    private Map<String, Object> unavailableAwarePost(String path, Object request) {
        try {
            Map<String, Object> response = client.post().uri(path).body(request).retrieve()
                    .body(Map.class);
            if (response == null) throw new AiUnavailableException("Réponse IA invalide pour " + path + ": JSON absent.");
            return response;
        } catch (AiUnavailableException e) {
            throw e;
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().is4xxClientError()) {
                log.warn("Réponse IA 4xx pour {} ({}): {}", path, e.getStatusCode().value(),
                        e.getResponseBodyAsString());
            }
            throw new AiUnavailableException("Service IA indisponible ou réponse " + path + " invalide: " + e.getMessage());
        } catch (RestClientException | IllegalArgumentException e) {
            throw new AiUnavailableException("Service IA indisponible ou réponse " + path + " invalide: " + e.getMessage());
        }
    }

    private boolean validPrediction(AiDtos.PredictionResponse response) {
        return response != null
                && response.cancellationProbability() != null
                && response.cancellationProbability() >= 0
                && response.cancellationProbability() <= 1
                && response.modelVersion() != null
                && response.topFactors() != null;
    }
}
