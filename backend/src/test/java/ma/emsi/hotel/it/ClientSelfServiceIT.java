package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ClientSelfServiceIT extends IntegrationTestBase {

    private String register(String email) throws Exception {
        MvcResult r = mockMvc.perform(post("/api/auth/register-client")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Ada\",\"lastName\":\"Client\",\"email\":\""+email+"\",\"phone\":\"555\",\"country\":\"FRA\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isCreated()).andReturn();
        return objectMapper.readTree(r.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test void registerDuplicateAndLoginAndValidation() throws Exception {
        String email="duplicate-client@example.com";
        register(email);
        mockMvc.perform(post("/api/auth/register-client").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Ada\",\"lastName\":\"Client\",\"email\":\""+email+"\",\"country\":\"FRA\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/auth/register-client").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"\",\"lastName\":\"Client\",\"email\":\"bad\",\"country\":\"FR\",\"password\":\"x\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\""+email+"\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("CLIENT"));
    }

    @Test void publicAvailabilityExcludesReservedRooms() throws Exception {
        String staff=adminToken();
        long type=createRoomType("PUB", staff); long room=createRoom(type,"PUB-1",staff);
        long client=createClient("staff-reserved@example.com",staff);
        LocalDate in=LocalDate.now().plusDays(30), out=in.plusDays(3);
        mockMvc.perform(post("/api/reservations").header("Authorization",bearer(staff)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"clientId\":"+client+",\"roomTypeId\":"+type+",\"roomId\":"+room+",\"checkInDate\":\""+in+"\",\"checkOutDate\":\""+out+"\",\"adults\":2,\"nightlyRate\":120}"))
                .andExpect(status().isCreated());
        mockMvc.perform(get("/api/public/availability").param("checkIn",in.toString()).param("checkOut",out.toString()).param("guests","2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }

    @Test void clientCreationUsesServerPriceAndTriggersNoAiLeak() throws Exception {
        String staff=adminToken(); long type=createRoomType("CLI",staff); createRoom(type,"CLI-1",staff);
        String token=register("price-client@example.com");
        LocalDate in=LocalDate.now().plusDays(40), out=in.plusDays(2);
        MvcResult r=mockMvc.perform(post("/api/me/reservations").header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+type+",\"checkInDate\":\""+in+"\",\"checkOutDate\":\""+out+"\",\"adults\":2,\"children\":0,\"nightlyRate\":1}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.nightlyRate").value(120.00)).andReturn();
        String body=r.getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("probability"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("riskLevel"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("topFactors"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("modelVersion"));
    }

    @Test void invalidDatesAndUnavailableRoomAreRejected() throws Exception {
        String staff=adminToken(); long type=createRoomType("BAD",staff); createRoom(type,"BAD-1",staff);
        String token=register("invalid-client@example.com");
        mockMvc.perform(post("/api/me/reservations").header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+type+",\"checkInDate\":\"2020-01-01\",\"checkOutDate\":\"2020-01-02\",\"adults\":1}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/me/reservations").header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+999999+",\"checkInDate\":\"2027-01-01\",\"checkOutDate\":\"2027-01-02\",\"adults\":1}"))
                .andExpect(status().isNotFound());
    }

    @Test void reservationIsolationIs404AndCancelRulesApply() throws Exception {
        String staff=adminToken(); long type=createRoomType("ISO",staff); createRoom(type,"ISO-1",staff);
        String ta=register("iso-a@example.com"), tb=register("iso-b@example.com");
        LocalDate in=LocalDate.now().plusDays(50), out=in.plusDays(2);
        MvcResult ra=mockMvc.perform(post("/api/me/reservations").header("Authorization",bearer(ta)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+type+",\"checkInDate\":\""+in+"\",\"checkOutDate\":\""+out+"\",\"adults\":1}"))
                .andExpect(status().isCreated()).andReturn();
        long id=objectMapper.readTree(ra.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/me/reservations/"+id).header("Authorization",bearer(tb))).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/me/reservations/"+id+"/cancel").header("Authorization",bearer(tb)).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/me/reservations/"+id+"/cancel").header("Authorization",bearer(ta)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELED"));
        mockMvc.perform(post("/api/me/reservations/"+id+"/cancel").header("Authorization",bearer(ta)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict());
    }

    @Test void staffAndClientRoleBoundariesAreEnforced() throws Exception {
        String staff=adminToken(); String client=register("roles-client@example.com");
        mockMvc.perform(get("/api/me/profile").header("Authorization",bearer(staff))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/users").header("Authorization",bearer(client))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/clients").header("Authorization",bearer(client))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kpi/summary").param("from","2026-01-01").param("to","2026-01-31").header("Authorization",bearer(client))).andExpect(status().isForbidden());
    }

    @Test void meResponsesHaveNoAiFieldsAndCancellationRulesAreEnforced() throws Exception {
        String staff=adminToken(); long type=createRoomType("AI",staff); createRoom(type,"AI-1",staff);
        String token=register("no-ai-client@example.com");
        LocalDate futureIn=LocalDate.now().plusDays(12), futureOut=futureIn.plusDays(2);
        MvcResult futureResult=mockMvc.perform(post("/api/me/reservations")
                        .header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+type+",\"checkInDate\":\""+futureIn+"\",\"checkOutDate\":\""+futureOut+"\",\"adults\":1}"))
                .andExpect(status().isCreated()).andReturn();
        long futureId=objectMapper.readTree(futureResult.getResponse().getContentAsString()).get("id").asLong();
        MvcResult getResult=mockMvc.perform(get("/api/me/reservations/"+futureId).header("Authorization",bearer(token)))
                .andExpect(status().isOk()).andReturn();
        assertNoAiFields(getResult);
        mockMvc.perform(post("/api/me/reservations/"+futureId+"/cancel")
                        .header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELED"));
        mockMvc.perform(post("/api/me/reservations/"+futureId+"/cancel")
                        .header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict());
        LocalDate startedIn=LocalDate.now(), startedOut=startedIn.plusDays(2);
        MvcResult startedResult=mockMvc.perform(post("/api/me/reservations")
                        .header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomTypeId\":"+type+",\"checkInDate\":\""+startedIn+"\",\"checkOutDate\":\""+startedOut+"\",\"adults\":1}"))
                .andExpect(status().isCreated()).andReturn();
        long startedId=objectMapper.readTree(startedResult.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(post("/api/me/reservations/"+startedId+"/cancel")
                        .header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict());
        MvcResult listResult=mockMvc.perform(get("/api/me/reservations").header("Authorization",bearer(token)))
                .andExpect(status().isOk()).andReturn();
        assertNoAiFields(listResult);
    }
    private void assertNoAiFields(MvcResult result) throws Exception {
        String body=result.getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("cancellationProbability"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("cancellation_probability"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("riskLevel"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("topFactors"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("modelVersion"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("probability"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("predictionStatus"));
    }
}