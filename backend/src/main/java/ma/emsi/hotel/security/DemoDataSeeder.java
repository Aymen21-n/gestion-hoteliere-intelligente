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
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.dto.PaymentDtos;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.ReservationRepository;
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
import ma.emsi.hotel.service.PaymentService;

import java.time.LocalDate;

import java.math.BigDecimal;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.seed.demo", name = "enabled", havingValue = "true")
public class DemoDataSeeder implements CommandLineRunner {
    private final UserRepository users;
    private final RoomTypeRepository roomTypes;
    private final RoomRepository rooms;
    private final ClientRepository clients;
    private final ReservationRepository reservations;
    private final PasswordEncoder passwordEncoder;
    private final PaymentService payments;
    private final InvoiceService invoices;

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
        createRoom("101", 1, standard);
        createRoom("102", 1, standard);
        createRoom("201", 2, family);
        Client amira = createClient("Amira", "Demo", "amira@example.invalid", "MAR");
        Client youssef = createClient("Youssef", "Example", "youssef@example.invalid", "FRA");
        createClient("Sara", "Sample", "sara@example.invalid", "ESP");
        Reservation deposit = sampleReservation("DEMO-PAYMENT-DEPOSIT", amira, standard, 30, 2, 1);
        if (deposit.getId() != null) payments.createStaff(deposit.getId(), "demo-deposit-payment",
                new PaymentDtos.CreateRequest(PaymentMethod.CASH, PaymentOption.DEPOSIT));
        Reservation paid = sampleReservation("DEMO-PAYMENT-FULL", youssef, family, 40, 3, 2);
        if (paid.getId() != null) {
            payments.createStaff(paid.getId(), "demo-full-payment",
                    new PaymentDtos.CreateRequest(PaymentMethod.CASH, PaymentOption.FULL));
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
        Client existing = clients.findAll().stream().filter(client -> email.equals(client.getEmail()))
                .findFirst().orElse(null);
        if (existing != null) return existing;
        Client client = new Client();
        client.setFirstName(firstName);
        client.setLastName(lastName);
        client.setEmail(email);
        client.setCountry(country);
        return clients.save(client);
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
