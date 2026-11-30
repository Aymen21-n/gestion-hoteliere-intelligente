package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SecurityRolesIT extends IntegrationTestBase {
    @Test
    void representativeSecurityRulesEnforceRoleHierarchy() throws Exception {
        String receptionist = token("it-reception", PASSWORD);
        String manager = token("it-manager", PASSWORD);
        String admin = token("it-admin", PASSWORD);
        long typeId = createRoomType("ROLE", manager);
        String newRoom = "{\"number\":\"R-ROLE\",\"floor\":1,\"roomTypeId\":" + typeId
                + ",\"status\":\"AVAILABLE\"}";

        mockMvc.perform(get("/api/rooms").header("Authorization", bearer(receptionist)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/rooms").header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON).content(newRoom))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/settings/hotel").header("Authorization", bearer(receptionist)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/rooms").header("Authorization", bearer(manager))
                        .contentType(MediaType.APPLICATION_JSON).content(newRoom))
                .andExpect(status().isCreated());
        mockMvc.perform(get("/api/settings/hotel").header("Authorization", bearer(manager)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/users").header("Authorization", bearer(manager)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/rooms").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"number\":\"R-ADMIN\",\"floor\":2,\"roomTypeId\":"
                                + typeId + ",\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isCreated());
        mockMvc.perform(get("/api/settings/hotel").header("Authorization", bearer(admin)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/users").header("Authorization", bearer(admin)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/reservations/predictions/recompute-all")
                        .header("Authorization", bearer(receptionist)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/reservations/predictions/recompute-all")
                        .header("Authorization", bearer(manager)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/reservations/predictions/recompute-all")
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/overbooking/recommendation")
                        .header("Authorization", bearer(receptionist))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"date\":\"2026-12-01\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kpi/summary")
                        .header("Authorization", bearer(receptionist))
                        .param("from", "2026-12-01").param("to", "2026-12-02"))
                .andExpect(status().isForbidden());
    }
}