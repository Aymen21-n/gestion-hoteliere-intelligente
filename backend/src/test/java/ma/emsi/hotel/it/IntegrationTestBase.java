package ma.emsi.hotel.it;

import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.containers.MySQLContainer;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
abstract class IntegrationTestBase {
    @Container
    @ServiceConnection
    static final MySQLContainer<?> MYSQL = new SharedMySQLContainer();

    private static final class SharedMySQLContainer extends MySQLContainer<SharedMySQLContainer> {
        private SharedMySQLContainer() {
            super("mysql:8.0");
        }

        @Override
        public void stop() {
            // Keep the singleton alive while Spring reuses its context across IT classes.
        }
    }

    protected static final String PASSWORD = "TestPass123!";

    @Autowired protected MockMvc mockMvc;
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected UserRepository users;
    @Autowired protected RoomTypeRepository roomTypes;
    @Autowired protected RoomRepository rooms;
    @Autowired protected ClientRepository clients;
    @Autowired protected ReservationRepository reservations;
    @Autowired protected PaymentRepository payments;
    @Autowired protected RefundRepository refunds;
    @Autowired protected PaymentEventRepository paymentEvents;
    @Autowired protected InvoiceRepository invoices;
    @Autowired protected InvoiceLineRepository invoiceLines;
    @Autowired protected InvoiceSequenceRepository invoiceSequences;
    @Autowired protected HotelSettingsRepository settings;
    @Autowired protected PasswordEncoder passwordEncoder;

    @BeforeEach
    void resetFixtures() {
        refunds.deleteAllInBatch();
        paymentEvents.deleteAllInBatch();
        payments.deleteAllInBatch();
        invoiceLines.deleteAllInBatch();
        invoices.clearRelatedInvoices();
        invoices.deleteAllInBatch();
        invoiceSequences.deleteAllInBatch();
        reservations.deleteAll();
        clients.deleteAll();
        rooms.deleteAll();
        roomTypes.deleteAll();
        ensureUser("it-reception", Role.RECEPTIONIST, true);
        ensureUser("it-manager", Role.MANAGER, true);
        ensureUser("it-admin", Role.ADMIN, true);

        HotelSettings hotel = settings.findById(HotelSettings.SINGLETON_ID).orElseThrow();
        hotel.setHotelName("Hotel");
        hotel.setOverbookingRiskThreshold(new BigDecimal("0.0500"));
        hotel.setRelocationCostPerGuest(new BigDecimal("100.00"));
        hotel.setLowRiskMax(new BigDecimal("0.300"));
        hotel.setHighRiskMin(new BigDecimal("0.600"));
        settings.save(hotel);
    }

    protected User ensureUser(String username, Role role, boolean active) {
        User user = users.findByUsername(username).orElseGet(User::new);
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(PASSWORD));
        user.setFullName(username);
        user.setRole(role);
        user.setActive(active);
        return users.save(user);
    }

    protected String token(String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    protected String adminToken() throws Exception {
        return token("admin", "Admin12345");
    }

    protected long createRoomType(String code, String authToken) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/room-types").header("Authorization", bearer(authToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"" + code
                                + " room\",\"maxGuests\":3,\"baseRate\":120.00}"))
                .andExpect(status().isCreated()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    protected long createRoom(long typeId, String number, String authToken) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/rooms").header("Authorization", bearer(authToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"number\":\"" + number + "\",\"floor\":1,\"roomTypeId\":"
                                + typeId + ",\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isCreated()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    protected long createClient(String email, String authToken) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/clients").header("Authorization", bearer(authToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Test\",\"lastName\":\"Guest\",\"email\":\""
                                + email + "\",\"phone\":\"555-0100\",\"country\":\"USA\"}"))
                .andExpect(status().isCreated()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    protected MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder request, String token) {
        return request.header("Authorization", bearer(token));
    }

    protected String bearer(String token) {
        return "Bearer " + token;
    }

    protected long idFrom(MvcResult result) throws Exception {
        JsonNode node = objectMapper.readTree(result.getResponse().getContentAsString());
        return node.get("id").asLong();
    }
}
