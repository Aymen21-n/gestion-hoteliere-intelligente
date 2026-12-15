package ma.emsi.hotel.security;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.domain.Role;
import ma.emsi.hotel.domain.Room;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.domain.RoomType;
import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.PredictionStatus;
import ma.emsi.hotel.domain.PaymentMethod;
import ma.emsi.hotel.domain.PaymentOption;
import ma.emsi.hotel.domain.Payment;
import ma.emsi.hotel.domain.PaymentState;
import ma.emsi.hotel.domain.PaymentStatus;
import ma.emsi.hotel.domain.Refund;
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.domain.MarketSegment;
import ma.emsi.hotel.domain.CustomerType;
import ma.emsi.hotel.domain.DepositType;
import ma.emsi.hotel.domain.DistributionChannel;
import ma.emsi.hotel.domain.MealPlan;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.PaymentRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RefundRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.RoomTypeRepository;
import ma.emsi.hotel.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ma.emsi.hotel.service.InvoiceService;
import ma.emsi.hotel.service.ReservationService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Random;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.seed.demo", name = "enabled", havingValue = "true")
public class DemoDataSeeder implements CommandLineRunner {
    private final UserRepository users;
    private final RoomTypeRepository roomTypes;
    private final RoomRepository rooms;
    private final ClientRepository clients;
    private final ReservationRepository reservations;
    private final PaymentRepository paymentRecords;
    private final RefundRepository refundRecords;
    private final PasswordEncoder passwordEncoder;
    private final InvoiceService invoices;
    private final ReservationService reservationService;

    @Value("${app.seed.demo.admin-username}")
    private String adminUsername;
    @Value("${app.seed.demo.admin-password}")
    private String adminPassword;
    @Value("${app.seed.demo.manager-username}")
    private String managerUsername;
    @Value("${app.seed.demo.manager-password}")
    private String managerPassword;
    @Value("${app.seed.demo.receptionist-username}")
    private String receptionistUsername;
    @Value("${app.seed.demo.receptionist-password}")
    private String receptionistPassword;
    @Value("${hotel.payment.deposit-percent:30}")
    private BigDecimal depositPercent;

    @Override
    @Transactional
    public void run(String... args) {
        requirePassword("SEED_ADMIN_PASSWORD", adminPassword);
        requirePassword("SEED_MANAGER_PASSWORD", managerPassword);
        requirePassword("SEED_RECEPTIONIST_PASSWORD", receptionistPassword);

        createUser(adminUsername, adminPassword, "Demo Administrator", Role.ADMIN);
        createUser(managerUsername, managerPassword, "Demo Manager", Role.MANAGER);
        createUser(receptionistUsername, receptionistPassword, "Demo Receptionist", Role.RECEPTIONIST);

        RoomType standard = createRoomType("STD", "Standard", 2, "100.00");
        RoomType family = createRoomType("FAM", "Family", 4, "160.00");
        RoomType deluxe = createRoomType("DLX", "Deluxe", 3, "230.00");
        RoomType suite = createRoomType("STE", "Suite", 4, "350.00");
        createRoom("101", 1, standard);
        createRoom("102", 1, standard);
        createRoom("201", 2, family);
        createRoom("103", 1, standard);
        createRoom("104", 1, standard);
        createRoom("105", 1, standard);
        createRoom("106", 1, standard);
        createRoom("107", 1, standard);
        createRoom("202", 2, family);
        createRoom("203", 2, family);
        createRoom("204", 2, family);
        createRoom("205", 2, family);
        createRoom("206", 2, family);
        createRoom("301", 3, deluxe);
        createRoom("302", 3, deluxe);
        createRoom("303", 3, deluxe);
        createRoom("304", 3, deluxe);
        createRoom("401", 4, suite);
        createRoom("402", 4, suite);
        createRoom("403", 4, suite);
        Client amira = createClient("Amira", "Demo", "amira@example.invalid", "MAR");
        Client youssef = createClient("Youssef", "Example", "youssef@example.invalid", "FRA");
        createClient("Sara", "Sample", "sara@example.invalid", "ESP");
        seedDemoClients();
        Client portalClient = createClientWithPhone("Lina", "Moreau", "demo.client@example.invalid",
                "FRA", "+33 6 1200 0001");
        Client portalClient2 = createClientWithPhone("Omar", "Benali", "demo.client2@example.invalid",
                "MAR", "+212 6 1200 0002");
        createClientPortalAccount("demo-client", "Demo Client", portalClient);
        createClientPortalAccount("demo-client2", "Demo Client 2", portalClient2);
        seedDemoReservations(portalClient, portalClient2);
        seedDemoPayments();
        Reservation deposit = sampleReservation("DEMO-PAYMENT-DEPOSIT", amira, standard, 30, 2, 1);
        if (deposit.getId() != null) {
            BigDecimal amount = demoPaymentAmount(deposit, PaymentOption.DEPOSIT);
            saveDemoPayment(deposit, PaymentMethod.CASH, PaymentOption.DEPOSIT,
                    amount, "demo-deposit-payment");
            deposit.setPaymentStatus(demoPaymentStatus(deposit, amount));
        }
        Reservation paid = sampleReservation("DEMO-PAYMENT-FULL", youssef, family, 40, 3, 2);
        if (paid.getId() != null) {
            BigDecimal amount = demoPaymentAmount(paid, PaymentOption.FULL);
            saveDemoPayment(paid, PaymentMethod.CASH, PaymentOption.FULL,
                    amount, "demo-full-payment");
            paid.setPaymentStatus(demoPaymentStatus(paid, amount));
            invoices.issue(paid.getId());
        }
    }

    private void requirePassword(String variableName, String password) {
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(variableName + " must be set when DEMO_SEED_ENABLED=true");
        }
    }

    private void createUser(String username, String password, String fullName, Role role) {
        if (username == null || username.isBlank()) {
            throw new IllegalStateException("Demo usernames must not be blank");
        }
        if (users.existsByUsername(username)) {
            return;
        }
        User user = new User();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setFullName(fullName);
        user.setRole(role);
        user.setActive(true);
        users.save(user);
    }

    private RoomType createRoomType(String code, String name, int maxGuests, String baseRate) {
        return roomTypes.findAll().stream()
                .filter(type -> type.getCode().equals(code))
                .findFirst()
                .orElseGet(() -> {
                    RoomType type = new RoomType();
                    type.setCode(code);
                    type.setName(name);
                    type.setMaxGuests(maxGuests);
                    type.setBaseRate(new BigDecimal(baseRate));
                    return roomTypes.save(type);
                });
    }

    private void createRoom(String number, int floor, RoomType roomType) {
        if (rooms.existsByNumber(number)) {
            return;
        }
        Room room = new Room();
        room.setNumber(number);
        room.setFloor(floor);
        room.setRoomType(roomType);
        room.setStatus(RoomStatus.AVAILABLE);
        rooms.save(room);
    }

    private Client createClient(String firstName, String lastName, String email, String country) {
        return createClientWithPhone(firstName, lastName, email, country, null);
    }

    private Client createClientWithPhone(String firstName, String lastName, String email, String country,
                                         String phone) {
        Client existing = clients.findAll().stream().filter(client -> email.equals(client.getEmail()))
                .findFirst().orElse(null);
        if (existing != null) return existing;
        Client client = new Client();
        client.setFirstName(firstName);
        client.setLastName(lastName);
        client.setEmail(email);
        client.setPhone(phone);
        client.setCountry(country);
        return clients.save(client);
    }

    private void seedDemoClients() {
        String[] firstNames = {
                "Adam", "Amina", "Alice", "Amine", "Andreas", "Beatriz", "Bilal", "Charlotte",
                "Daniel", "Elena", "Emma", "Fatima", "Gabriel", "Hannah", "Hugo", "Ines",
                "Jamal", "Julia", "Karim", "Laura", "Lucas", "Maya", "Mehdi", "Nadia",
                "Noah", "Sofia", "Thomas", "Yasmine"
        };
        String[] lastNames = {
                "Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Simon", "Michel", "Lefebvre",
                "Garcia", "Martinez", "Lopez", "Sanchez", "Khan", "Taylor", "Brown", "Wilson",
                "Schmidt", "Fischer", "Rossi", "Romano", "Benali", "Alaoui", "El Amrani", "Haddad"
        };
        String[] countries = {"FRA", "MAR", "ESP", "GBR", "DEU", "ITA", "USA", "CAN"};
        String[] dialingCodes = {"33", "212", "34", "44", "49", "39", "1", "1"};
        String[] mobilePrefixes = {"6", "6", "6", "7", "15", "3", "202", "416"};

        for (int i = 0; i < 95; i++) {
            int countryIndex = i % countries.length;
            String email = String.format("demo.client.%03d@example.invalid", i + 1);
            String phone = String.format("+%s %s %04d %04d", dialingCodes[countryIndex],
                    mobilePrefixes[countryIndex], (i + 1) / 10000, (i + 1) % 10000);
            createClientWithPhone(firstNames[i % firstNames.length],
                    lastNames[(i * 11) % lastNames.length], email, countries[countryIndex], phone);
        }
    }

    private void createClientPortalAccount(String username, String fullName, Client client) {
        User user = users.findAll().stream()
                .filter(existing -> username.equals(existing.getUsername()))
                .findFirst()
                .orElseGet(() -> {
                    User created = new User();
                    created.setUsername(username);
                    created.setPasswordHash(passwordEncoder.encode(adminPassword));
                    created.setFullName(fullName);
                    created.setRole(Role.CLIENT);
                    created.setActive(true);
                    return users.save(created);
                });

        if (client.getUser() != null && !username.equals(client.getUser().getUsername())) {
            throw new IllegalStateException("Demo client is already linked to another user: " + client.getEmail());
        }
        if (client.getUser() == null) {
            client.setUser(user);
            clients.save(client);
        }
    }

    private void seedDemoReservations(Client portalClient, Client portalClient2) {
        if (reservations.existsByReference("DEMO-GEN-001")) return;

        final int reservationCount = 240;
        final int firstOffset = -60;
        final int lastOffset = 51;
        final long randomSeed = 20261214L;
        Random random = new Random(randomSeed);
        LocalDate today = LocalDate.now();
        List<Room> availableRooms = rooms.findAll().stream()
                .filter(room -> room.getStatus() == RoomStatus.AVAILABLE)
                .sorted(Comparator.comparing(Room::getNumber))
                .toList();
        if (availableRooms.isEmpty()) {
            throw new IllegalStateException("Demo reservations require at least one available room");
        }

        List<Client> demoClients = clients.findAll().stream()
                .filter(client -> client.getEmail() != null
                        && client.getEmail().endsWith("@example.invalid"))
                .sorted(Comparator.comparing(Client::getEmail))
                .toList();
        if (demoClients.isEmpty()) {
            throw new IllegalStateException("Demo reservations require seeded clients");
        }

        boolean[][] occupied = new boolean[availableRooms.size()][lastOffset - firstOffset + 1];
        int[] recentOccupancy = new int[30];
        int[] upcomingOccupancy = new int[30];
        int[] upcomingTargets = upcomingOccupancyTargets(today, availableRooms.size(), random);
        Random recentRandom = new Random(20261216L);
        int[] recentTargets = recentOccupancyTargets(today, availableRooms.size(), recentRandom);
        int sequence = 1;

        int[] portalPastOffsets = {-50, -25, -7};
        int[] portalFutureOffsets = {2, 12, 24};
        for (Client portalClientSeed : List.of(portalClient, portalClient2)) {
            for (int offset : portalPastOffsets) {
                int nights = 1 + random.nextInt(3);
                int roomIndex = findAvailableRoom(occupied, offset, nights, firstOffset);
                if (roomIndex < 0) {
                    throw new IllegalStateException("Unable to allocate a room for demo portal reservations");
                }
                Reservation reservation = createGeneratedReservation(sequence++, portalClientSeed,
                        availableRooms.get(roomIndex), today.plusDays(offset), nights,
                        ReservationStatus.CHECKED_OUT, random);
                reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
                addRecentOccupancy(recentOccupancy, offset, nights);
                scoreGeneratedReservation(reservation);
            }
            for (int offset : portalFutureOffsets) {
                int nights = 1 + random.nextInt(3);
                int roomIndex = findAvailableRoom(occupied, offset, nights, firstOffset);
                if (roomIndex < 0) {
                    throw new IllegalStateException("Unable to allocate a room for demo portal reservations");
                }
                Reservation reservation = createGeneratedReservation(sequence++, portalClientSeed,
                        availableRooms.get(roomIndex), today.plusDays(offset), nights,
                        ReservationStatus.CONFIRMED, random);
                reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
                addUpcomingOccupancy(upcomingOccupancy, offset, nights);
                scoreGeneratedReservation(reservation);
            }
        }

        for (int offset = 0; offset < upcomingTargets.length; offset++) {
            while (upcomingOccupancy[offset] < upcomingTargets[offset]) {
                int roomIndex = findAvailableRoom(occupied, offset, 1, firstOffset);
                if (roomIndex < 0) {
                    throw new IllegalStateException("Unable to meet the demo occupancy target");
                }
                int nights = Math.min(1 + random.nextInt(7), upcomingTargets.length - offset);
                int availableNights = 0;
                while (availableNights < nights
                        && upcomingOccupancy[offset + availableNights] < upcomingTargets[offset + availableNights]
                        && !occupied[roomIndex][offset + availableNights - firstOffset]) {
                    availableNights++;
                }
                nights = Math.max(1, availableNights);
                ReservationStatus status = offset == 0 && upcomingOccupancy[offset] == 0
                        ? ReservationStatus.CHECKED_IN : ReservationStatus.CONFIRMED;
                Reservation reservation = createGeneratedReservation(sequence++,
                        demoClients.get(random.nextInt(demoClients.size())), availableRooms.get(roomIndex),
                        today.plusDays(offset), nights, status, random);
                reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
                addUpcomingOccupancy(upcomingOccupancy, offset, nights);
                scoreGeneratedReservation(reservation);
            }
        }

        while (sequence <= reservationCount) {
            boolean future = sequence % 12 == 0;
            int offset;
            if (future) {
                int[] safeFutureOffsets = {32, 33, 34, 35, 36, 37, 38, 39, 43, 44, 45};
                offset = safeFutureOffsets[random.nextInt(safeFutureOffsets.length)];
            } else {
                offset = -31 - random.nextInt(30);
            }
            int nights = 1 + random.nextInt(7);
            if (!future) {
                nights = Math.min(nights, -30 - offset);
            } else if (future && offset < 40) {
                nights = Math.min(nights, 40 - offset);
            }
            int roomIndex = findAvailableRoom(occupied, offset, nights, firstOffset);
            if (roomIndex < 0) {
                continue;
            }

            int leadTimeDays = random.nextInt(61);
            ReservationStatus status;
            if (future) {
                status = ReservationStatus.CONFIRMED;
            } else if (random.nextDouble() < (leadTimeDays >= 30 ? 0.30 : 0.12)) {
                status = ReservationStatus.CANCELED;
            } else if (random.nextDouble() < 0.09) {
                status = ReservationStatus.NO_SHOW;
            } else {
                status = ReservationStatus.CHECKED_OUT;
            }
            Reservation reservation = createGeneratedReservation(sequence++,
                    demoClients.get(random.nextInt(demoClients.size())), availableRooms.get(roomIndex),
                    today.plusDays(offset), nights, status, random, leadTimeDays);
            reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
            scoreGeneratedReservation(reservation);
        }

        for (int day = 0; day < recentTargets.length; day++) {
            int offset = day - recentTargets.length;
            while (recentOccupancy[day] < recentTargets[day]) {
                int roomIndex = findAvailableRoom(occupied, offset, 1, firstOffset);
                if (roomIndex < 0) {
                    throw new IllegalStateException("Unable to meet the recent demo occupancy target");
                }
                int nights = 2 + recentRandom.nextInt(4);
                int availableNights = 0;
                while (availableNights < nights
                        && day + availableNights < recentTargets.length
                        && recentOccupancy[day + availableNights] < recentTargets[day + availableNights]
                        && !occupied[roomIndex][offset + availableNights - firstOffset]) {
                    availableNights++;
                }
                nights = Math.max(1, availableNights);
                Reservation reservation = createGeneratedReservation(sequence++,
                        demoClients.get(recentRandom.nextInt(demoClients.size())),
                        availableRooms.get(roomIndex), today.plusDays(offset), nights,
                        ReservationStatus.CHECKED_OUT, recentRandom);
                reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
                addRecentOccupancy(recentOccupancy, offset, nights);
                scoreGeneratedReservation(reservation);
            }
        }

        List<Reservation> generatedReservations = reservations.findAll().stream()
                .filter(reservation -> reservation.getReference() != null
                        && reservation.getReference().startsWith("DEMO-GEN-"))
                .sorted(Comparator.comparing(Reservation::getReference))
                .toList();
        for (Reservation reservation : generatedReservations) {
            if (reservation.getStatus() == ReservationStatus.CANCELED) {
                reservation.setStatus(ReservationStatus.CHECKED_OUT);
                reservations.save(reservation);
                scoreGeneratedReservation(reservation);
            }
        }

        long recentReservationCount = generatedReservations.stream()
                .filter(reservation -> !reservation.getCheckInDate().isBefore(today.minusDays(30))
                        && reservation.getCheckInDate().isBefore(today))
                .count();
        int recentCancellationCount = (int) Math.ceil(recentReservationCount * 0.15 / 0.85);
        Random cancellationRandom = new Random(20261217L);
        for (int cancellation = 0; cancellation < recentCancellationCount; cancellation++) {
            int startDay = cancellationRandom.nextInt(30);
            int roomIndex = -1;
            int offset = 0;
            int nights = 0;
            for (int day = 0; day < 30 && roomIndex < 0; day++) {
                offset = -30 + (startDay + day) % 30;
                int maxNights = Math.min(3, -offset);
                for (int candidateNights = maxNights; candidateNights > 0; candidateNights--) {
                    roomIndex = findAvailableRoom(occupied, offset, candidateNights, firstOffset);
                    if (roomIndex >= 0) {
                        nights = candidateNights;
                        break;
                    }
                }
            }
            if (roomIndex < 0) {
                throw new IllegalStateException("Unable to allocate a room for recent demo cancellations");
            }
            Reservation reservation = createGeneratedReservation(sequence++,
                    demoClients.get(cancellationRandom.nextInt(demoClients.size())),
                    availableRooms.get(roomIndex), today.plusDays(offset), nights,
                    ReservationStatus.CANCELED, cancellationRandom,
                    1 + cancellationRandom.nextInt(30));
            reserveRoom(occupied, roomIndex, offset, nights, firstOffset);
            scoreGeneratedReservation(reservation);
        }

        List<Reservation> updatedGeneratedReservations = reservations.findAll().stream()
                .filter(reservation -> reservation.getReference() != null
                        && reservation.getReference().startsWith("DEMO-GEN-"))
                .sorted(Comparator.comparing(Reservation::getReference))
                .toList();
        long canceledCount = updatedGeneratedReservations.stream()
                .filter(reservation -> reservation.getStatus() == ReservationStatus.CANCELED)
                .count();
        long targetCancellations = Math.round(updatedGeneratedReservations.size() * 0.15);
        for (Reservation reservation : updatedGeneratedReservations) {
            if (canceledCount >= targetCancellations) {
                break;
            }
            if (reservation.getStatus() == ReservationStatus.CHECKED_OUT
                    && reservation.getCheckInDate().isBefore(today.minusDays(30))) {
                reservation.setStatus(ReservationStatus.CANCELED);
                reservations.save(reservation);
                scoreGeneratedReservation(reservation);
                canceledCount++;
            }
        }
    }

    private int[] recentOccupancyTargets(LocalDate today, int roomCount, Random random) {
        int[] targets = new int[30];
        for (int day = 0; day < targets.length; day++) {
            LocalDate night = today.minusDays(targets.length - day);
            boolean weekendPeak = night.getDayOfWeek() == DayOfWeek.FRIDAY
                    || night.getDayOfWeek() == DayOfWeek.SATURDAY;
            double occupancy = weekendPeak
                    ? 0.75 + random.nextDouble() * 0.05
                    : 0.55 + random.nextDouble() * 0.10;
            targets[day] = Math.min(roomCount, Math.max(1, (int) Math.round(roomCount * occupancy)));
        }
        return targets;
    }

    private void addRecentOccupancy(int[] occupancy, int offset, int nights) {
        for (int night = Math.max(-30, offset); night < Math.min(0, offset + nights); night++) {
            occupancy[night + 30]++;
        }
    }

    private int[] upcomingOccupancyTargets(LocalDate today, int roomCount, Random random) {
        int[] targets = new int[30];
        int eventOne = 11;
        int eventTwo = 23;
        for (int offset = 0; offset < targets.length; offset++) {
            LocalDate night = today.plusDays(offset);
            boolean weekendPeak = night.getDayOfWeek() == DayOfWeek.FRIDAY
                    || night.getDayOfWeek() == DayOfWeek.SATURDAY;
            boolean eventPeak = offset == eventOne || offset == eventTwo;
            double occupancy = weekendPeak || eventPeak
                    ? 0.80 + random.nextDouble() * 0.20
                    : 0.30 + random.nextDouble() * 0.20;
            targets[offset] = Math.min(roomCount, Math.max(1, (int) Math.round(roomCount * occupancy)));
        }
        return targets;
    }

    private int findAvailableRoom(boolean[][] occupied, int offset, int nights, int firstOffset) {
        int start = offset - firstOffset;
        int end = start + nights;
        for (int room = 0; room < occupied.length; room++) {
            boolean available = true;
            for (int night = start; night < end; night++) {
                if (night < 0 || night >= occupied[room].length || occupied[room][night]) {
                    available = false;
                    break;
                }
            }
            if (available) return room;
        }
        return -1;
    }

    private void reserveRoom(boolean[][] occupied, int roomIndex, int offset, int nights, int firstOffset) {
        for (int night = offset - firstOffset; night < offset - firstOffset + nights; night++) {
            occupied[roomIndex][night] = true;
        }
    }

    private void addUpcomingOccupancy(int[] occupancy, int offset, int nights) {
        for (int night = offset; night < Math.min(occupancy.length, offset + nights); night++) {
            occupancy[night]++;
        }
    }

    private Reservation createGeneratedReservation(int sequence, Client client, Room room, LocalDate checkIn,
                                                   int nights, ReservationStatus status, Random random) {
        return createGeneratedReservation(sequence, client, room, checkIn, nights, status, random,
                Math.max(0, (int) java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), checkIn)));
    }

    private Reservation createGeneratedReservation(int sequence, Client client, Room room, LocalDate checkIn,
                                                   int nights, ReservationStatus status, Random random,
                                                   int leadTimeDays) {
        Reservation reservation = new Reservation();
        reservation.setReference(String.format("DEMO-GEN-%03d", sequence));
        reservation.setClient(client);
        reservation.setRoomType(room.getRoomType());
        reservation.setRoom(room);
        reservation.setCheckInDate(checkIn);
        reservation.setCheckOutDate(checkIn.plusDays(nights));
        int maxGuests = room.getRoomType().getMaxGuests();
        int adults = 1 + random.nextInt(Math.min(2, maxGuests));
        reservation.setAdults(adults);
        reservation.setChildren(random.nextInt(maxGuests - adults + 1));
        reservation.setBabies(random.nextInt(2));
        MealPlan[] mealPlans = MealPlan.values();
        reservation.setMealPlan(mealPlans[random.nextInt(mealPlans.length)].name());
        DepositType[] depositTypes = DepositType.values();
        reservation.setDepositType(depositTypes[random.nextInt(depositTypes.length)].name());
        MarketSegment[] marketSegments = MarketSegment.values();
        reservation.setMarketSegment(marketSegments[random.nextInt(marketSegments.length)].name());
        DistributionChannel[] distributionChannels = DistributionChannel.values();
        reservation.setDistributionChannel(
                distributionChannels[random.nextInt(distributionChannels.length)].name());
        CustomerType[] customerTypes = CustomerType.values();
        reservation.setCustomerType(customerTypes[random.nextInt(customerTypes.length)].name());
        BigDecimal baseRate = room.getRoomType().getBaseRate();
        BigDecimal rateMultiplier = BigDecimal.valueOf(85 + random.nextInt(36), 2);
        BigDecimal nightlyRate = baseRate.multiply(rateMultiplier).setScale(2, RoundingMode.HALF_UP);
        reservation.setNightlyRate(nightlyRate);
        reservation.setTotalNights(nights);
        reservation.setTotalPrice(nightlyRate.multiply(BigDecimal.valueOf(nights)));
        reservation.setSpecialRequests(random.nextInt(4));
        reservation.setParkingSpaces(random.nextInt(2));
        reservation.setStatus(status);
        reservation.setLeadTimeDays(leadTimeDays);
        reservation.setBookingChanges(random.nextInt(3));
        reservation.setRepeatedGuest(random.nextInt(5) == 0);
        reservation.setPredictionStatus(PredictionStatus.NOT_COMPUTED);
        return reservations.saveAndFlush(reservation);
    }

    private void scoreGeneratedReservation(Reservation reservation) {
        reservationService.recomputePrediction(reservation.getId());
    }

    private void seedDemoPayments() {
        List<Reservation> demoReservations = reservations.findAll().stream()
                .filter(reservation -> reservation.getReference() != null
                        && reservation.getReference().startsWith("DEMO-GEN-"))
                .sorted(Comparator.comparing(Reservation::getReference))
                .toList();
        if (demoReservations.isEmpty()
                || demoReservations.stream().anyMatch(reservation ->
                        paymentRecords.existsByReservationId(reservation.getId()))) {
            return;
        }

        Random random = new Random(20261215L);
        List<Reservation> payableReservations = demoReservations.stream()
                .filter(reservation -> reservation.getStatus() == ReservationStatus.CONFIRMED
                        || reservation.getStatus() == ReservationStatus.CHECKED_OUT)
                .toList();
        List<Reservation> portalReservations = demoReservations.stream()
                .filter(reservation -> reservation.getStatus() == ReservationStatus.CONFIRMED
                        && reservation.getClient().getUser() != null
                        && ("demo-client".equals(reservation.getClient().getUser().getUsername())
                        || "demo-client2".equals(reservation.getClient().getUser().getUsername())))
                .toList();
        List<Long> requiredPortalReservations = new ArrayList<>();
        for (String username : List.of("demo-client", "demo-client2")) {
            portalReservations.stream()
                    .filter(reservation -> username.equals(reservation.getClient().getUser().getUsername()))
                    .findFirst()
                    .ifPresent(reservation -> requiredPortalReservations.add(reservation.getId()));
        }

        for (Reservation reservation : payableReservations) {
            boolean portalPaymentRequired = requiredPortalReservations.contains(reservation.getId());
            if (!portalPaymentRequired && random.nextDouble() >= 0.70) continue;

            PaymentMethod method = random.nextBoolean() ? PaymentMethod.CASH : PaymentMethod.TRANSFER;
            if (reservation.getStatus() == ReservationStatus.CONFIRMED) {
                PaymentOption option = random.nextDouble() < 0.35
                        ? PaymentOption.DEPOSIT : PaymentOption.FULL;
                BigDecimal amount = demoPaymentAmount(reservation, option);
                saveDemoPayment(reservation, method, option, amount,
                        demoPaymentKey(reservation));
                reservation.setPaymentStatus(demoPaymentStatus(reservation, amount));
            } else {
                saveCapturedDemoPayment(reservation, method, PaymentOption.FULL,
                        reservation.getTotalPrice(), PaymentState.SUCCEEDED);
                reservation.setPaymentStatus(PaymentStatus.PAID);
            }
        }

        for (Reservation reservation : demoReservations) {
            if (reservation.getStatus() != ReservationStatus.CANCELED
                    || random.nextDouble() >= 0.35) {
                continue;
            }
            Payment payment = saveCapturedDemoPayment(reservation,
                    random.nextBoolean() ? PaymentMethod.CASH : PaymentMethod.TRANSFER,
                    PaymentOption.FULL, reservation.getTotalPrice(), PaymentState.SUCCEEDED);
            BigDecimal refundAmount = random.nextBoolean()
                    ? payment.getAmount()
                    : payment.getAmount().divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
            Refund refund = new Refund();
            refund.setPayment(payment);
            refund.setAmount(refundAmount);
            refund.setReason("Remboursement de démonstration après annulation");
            refund.setStatus("SUCCEEDED");
            refund.setGatewayReference("demo_refund_" + payment.getId());
            refund.setCreatedAt(LocalDateTime.now());
            refundRecords.save(refund);

            boolean fullyRefunded = refundAmount.compareTo(payment.getAmount()) >= 0;
            payment.setStatus(fullyRefunded ? PaymentState.REFUNDED : PaymentState.PARTIALLY_REFUNDED);
            reservation.setPaymentStatus(fullyRefunded ? PaymentStatus.REFUNDED : PaymentStatus.PARTIAL);
        }
    }

    private Payment saveCapturedDemoPayment(Reservation reservation, PaymentMethod method,
                                            PaymentOption option, BigDecimal amount, PaymentState status) {
        Payment payment = new Payment();
        payment.setReservation(reservation);
        payment.setAmount(amount.setScale(2, RoundingMode.HALF_UP));
        payment.setMethod(method);
        payment.setPaymentOption(option);
        payment.setStatus(status);
        payment.setCreatedAt(demoPaymentDate(reservation, option));
        payment.setIdempotencyKey(demoPaymentKey(reservation));
        payment.setGatewayReference("demo_" + reservation.getReference());
        return paymentRecords.save(payment);
    }

    private Payment saveDemoPayment(Reservation reservation, PaymentMethod method, PaymentOption option,
                                    BigDecimal amount, String idempotencyKey) {
        Payment payment = new Payment();
        payment.setReservation(reservation);
        payment.setAmount(amount.setScale(2, RoundingMode.HALF_UP));
        payment.setMethod(method);
        payment.setPaymentOption(option);
        payment.setStatus(PaymentState.SUCCEEDED);
        payment.setCreatedAt(demoPaymentDate(reservation, option));
        payment.setIdempotencyKey(idempotencyKey);
        payment.setGatewayReference("demo_" + reservation.getReference());
        return paymentRecords.save(payment);
    }

    private BigDecimal demoPaymentAmount(Reservation reservation, PaymentOption option) {
        if (depositPercent == null || depositPercent.signum() <= 0
                || depositPercent.compareTo(new BigDecimal("100")) > 0) {
            throw new IllegalStateException(
                    "Le pourcentage d'acompte doit être supérieur à 0 et inférieur ou égal à 100");
        }
        BigDecimal total = invoices.calculate(reservation).total();
        if (option == PaymentOption.DEPOSIT) {
            return total.multiply(depositPercent).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP)
                    .max(BigDecimal.ZERO).min(total);
        }
        return total;
    }

    private PaymentStatus demoPaymentStatus(Reservation reservation, BigDecimal amount) {
        return amount.compareTo(invoices.calculate(reservation).total()) >= 0
                ? PaymentStatus.PAID : PaymentStatus.PARTIAL;
    }

    private LocalDateTime demoPaymentDate(Reservation reservation, PaymentOption option) {
        LocalDate today = LocalDate.now();
        LocalDate bookingDate = reservation.getCheckInDate()
                .minusDays(Math.max(0, reservation.getLeadTimeDays()));
        LocalDate paymentDate = option == PaymentOption.DEPOSIT
                ? bookingDate : reservation.getCheckInDate();
        if (paymentDate.isAfter(today)) {
            paymentDate = today;
        }
        return paymentDate.atStartOfDay();
    }

    private String demoPaymentKey(Reservation reservation) {
        return "DEMO-GEN-PAY-" + reservation.getReference().substring("DEMO-GEN-".length());
    }

    private Reservation sampleReservation(String reference, Client client, RoomType roomType,
                                          int startInDays, int nights, int guests) {
        if (reservations.existsByReference(reference)) return new Reservation();
        Reservation reservation = new Reservation();
        reservation.setReference(reference);
        reservation.setClient(client);
        reservation.setRoomType(roomType);
        reservation.setCheckInDate(LocalDate.now().plusDays(startInDays));
        reservation.setCheckOutDate(reservation.getCheckInDate().plusDays(nights));
        reservation.setAdults(guests);
        reservation.setChildren(0);
        reservation.setBabies(0);
        reservation.setNightlyRate(roomType.getBaseRate());
        reservation.setTotalNights(nights);
        reservation.setTotalPrice(roomType.getBaseRate().multiply(BigDecimal.valueOf(nights)));
        reservation.setLeadTimeDays(startInDays);
        reservation.setBookingChanges(0);
        reservation.setRepeatedGuest(false);
        reservation.setSpecialRequests(0);
        reservation.setParkingSpaces(0);
        reservation.setStatus(ReservationStatus.CONFIRMED);
        reservation.setPredictionStatus(PredictionStatus.NOT_COMPUTED);
        return reservations.save(reservation);
    }
}
