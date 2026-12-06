package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ReservationFlowIT extends IntegrationTestBase {
    @Test
    void reservationOverlapBackToBackLifecycleCancellationAndErrors() throws Exception {
        String manager = token("it-manager", PASSWORD);
        String receptionist = token("it-reception", PASSWORD);
        long typeId = createRoomType("FLOW", manager);
        long roomId = createRoom(typeId, "F-101", manager);
        long clientId = createClient("flow@example.com", receptionist);
        LocalDate checkIn = LocalDate.now().plusDays(10);
        LocalDate checkOut = checkIn.plusDays(2);
        String firstRequest = reservationJson(clientId, typeId, roomId, checkIn, checkOut, 1);

        long reservationId = idFrom(mockMvc.perform(post("/api/reservations")
                        .header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON).content(firstRequest))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andReturn());

        mockMvc.perform(post("/api/reservations").header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(reservationJson(clientId, typeId, roomId, checkIn.plusDays(1),
                                checkOut.plusDays(1), 1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error").value("Conflict"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.path").value("/api/reservations"))
                .andExpect(jsonPath("$.fieldErrors").isArray());

        mockMvc.perform(get("/api/rooms/available").param("checkIn", checkIn.toString())
                        .param("checkOut", checkOut.toString()).header("Authorization", bearer(receptionist)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[?(@.id == " + roomId + ")]").doesNotExist());

        mockMvc.perform(post("/api/reservations").header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(reservationJson(clientId, typeId, roomId, checkOut, checkOut.plusDays(2), 1)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/reservations/" + reservationId + "/check-in")
                        .header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/payments/reservations/" + reservationId)
                        .header("Authorization", bearer(receptionist))
                        .header("Idempotency-Key", "flow-full-payment")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"method\":\"CASH\",\"paymentOption\":\"FULL\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
        mockMvc.perform(post("/api/reservations/" + reservationId + "/check-in")
                        .header("Authorization", bearer(receptionist)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CHECKED_IN"));
        mockMvc.perform(post("/api/reservations/" + reservationId + "/check-out")
                        .header("Authorization", bearer(receptionist)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CHECKED_OUT"));

        long cancelId = idFrom(mockMvc.perform(post("/api/reservations")
                        .header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(reservationJson(clientId, typeId, roomId, checkOut.plusDays(2),
                                checkOut.plusDays(3), 1)))
                .andExpect(status().isCreated()).andReturn());
        mockMvc.perform(post("/api/reservations/" + cancelId + "/cancel")
                        .header("Authorization", bearer(receptionist)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELED"));

        mockMvc.perform(post("/api/reservations").header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clientId\":" + clientId + ",\"roomTypeId\":" + typeId
                                + ",\"checkInDate\":\"" + checkIn + "\",\"checkOutDate\":\""
                                + checkOut + "\",\"adults\":0,\"nightlyRate\":100.00}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").value("Validation échouée"))
                .andExpect(jsonPath("$.path").value("/api/reservations"))
                .andExpect(jsonPath("$.fieldErrors").isArray())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("adults"));
    }

    private String reservationJson(long clientId, long typeId, long roomId,
                                   LocalDate checkIn, LocalDate checkOut, int adults) {
        return "{\"clientId\":" + clientId + ",\"roomTypeId\":" + typeId + ",\"roomId\":" + roomId
                + ",\"checkInDate\":\"" + checkIn + "\",\"checkOutDate\":\"" + checkOut
                + "\",\"adults\":" + adults + ",\"children\":0,\"babies\":0,\"nightlyRate\":100.00}";
    }
}
