package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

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

    @Test
    void clientIsForbiddenFromStaffEndpoints() throws Exception {
        MvcResult registered = mockMvc.perform(post("/api/auth/register-client")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Role\",\"lastName\":\"Client\",\"email\":\"security-client@example.com\",\"country\":\"FRA\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isCreated()).andReturn();
        String clientToken = objectMapper.readTree(registered.getResponse().getContentAsString())
                .get("accessToken").asText();

        mockMvc.perform(get("/api/clients").header("Authorization", bearer(clientToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/rooms").header("Authorization", bearer(clientToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/room-types").header("Authorization", bearer(clientToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kpi/summary").header("Authorization", bearer(clientToken))
                        .param("from", "2026-12-01").param("to", "2026-12-31"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/ai/model").header("Authorization", bearer(clientToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/users").header("Authorization", bearer(clientToken)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/me/profile").header("Authorization", bearer(adminToken())))
                .andExpect(status().isForbidden());
    }
}