package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class SettingsIT extends IntegrationTestBase {
    @Test
    void getCountsAvailableRoomsUpdatePersistsAndValidationReportsFieldError() throws Exception {
        String manager = token("it-manager", PASSWORD);
        long typeId = createRoomType("SET", manager);
        createRoom(typeId, "S-101", manager);
        createRoom(typeId, "S-102", manager);

        mockMvc.perform(get("/api/settings/hotel").header("Authorization", bearer(manager)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hotelName").value("Hotel"))
                .andExpect(jsonPath("$.totalRooms").value(2));

        mockMvc.perform(put("/api/settings/hotel").header("Authorization", bearer(manager))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"hotelName\":\"New Hotel\",\"totalRooms\":2,"
                                + "\"overbookingRiskThreshold\":0.0800,\"relocationCostPerGuest\":125.00,"
                                + "\"lowRiskMax\":0.300,\"highRiskMin\":0.700}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hotelName").value("New Hotel"))
                .andExpect(jsonPath("$.overbookingRiskThreshold").value(0.08));

        mockMvc.perform(put("/api/settings/hotel").header("Authorization", bearer(manager))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"hotelName\":\"New Hotel\",\"totalRooms\":2,"
                                + "\"overbookingRiskThreshold\":1.1,\"relocationCostPerGuest\":125.00,"
                                + "\"lowRiskMax\":0.300,\"highRiskMin\":0.700}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors").isArray())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("overbookingRiskThreshold"));
    }
}
