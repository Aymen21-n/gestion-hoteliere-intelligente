package ma.emsi.hotel.it;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class ReservationConcurrencyIT extends IntegrationTestBase {
    @Test
    void onlyOneConcurrentRequestCanBookTheSameRoomForTheSamePeriod() throws Exception {
        String manager = token("it-manager", PASSWORD);
        String receptionist = token("it-reception", PASSWORD);
        long typeId = createRoomType("CONC", manager);
        long roomId = createRoom(typeId, "C-101", manager);
        long clientId = createClient("parallel@example.com", receptionist);
        LocalDate checkIn = LocalDate.now().plusDays(20);
        LocalDate checkOut = checkIn.plusDays(3);
        String json = "{\"clientId\":" + clientId + ",\"roomTypeId\":" + typeId + ",\"roomId\":" + roomId
                + ",\"checkInDate\":\"" + checkIn + "\",\"checkOutDate\":\"" + checkOut
                + "\",\"adults\":1,\"children\":0,\"babies\":0,\"nightlyRate\":100.00}";
        int requestCount = 8;
        ExecutorService executor = Executors.newFixedThreadPool(requestCount);
        CountDownLatch ready = new CountDownLatch(requestCount);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> responses = new ArrayList<>();
            for (int i = 0; i < requestCount; i++) {
                responses.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    return mockMvc.perform(post("/api/reservations")
                                    .header("Authorization", bearer(receptionist))
                                    .contentType(MediaType.APPLICATION_JSON).content(json))
                            .andReturn().getResponse().getStatus();
                }));
            }
            ready.await();
            start.countDown();
            int created = 0;
            int conflicts = 0;
            for (Future<Integer> response : responses) {
                int status = response.get();
                if (status == 201) created++;
                if (status == 409) conflicts++;
            }

            assertEquals(1, created);
            assertEquals(requestCount - 1, conflicts);
            assertEquals(1, reservations.findAll().stream()
                    .filter(r -> r.getRoom().getId().equals(roomId))
                    .filter(r -> r.getCheckInDate().equals(checkIn) && r.getCheckOutDate().equals(checkOut))
                    .count());
        } finally {
            executor.shutdownNow();
        }
    }
}
