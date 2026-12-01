package ma.emsi.hotel.security;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.domain.Role;
import ma.emsi.hotel.domain.Room;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.domain.RoomType;
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.RoomTypeRepository;
import ma.emsi.hotel.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.seed.demo", name = "enabled", havingValue = "true")
public class DemoDataSeeder implements CommandLineRunner {
    private final UserRepository users;
    private final RoomTypeRepository roomTypes;
    private final RoomRepository rooms;
    private final ClientRepository clients;
    private final PasswordEncoder passwordEncoder;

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
        createClient("Amira", "Demo", "amira@example.invalid", "MAR");
        createClient("Youssef", "Example", "youssef@example.invalid", "FRA");
        createClient("Sara", "Sample", "sara@example.invalid", "ESP");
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

    private void createClient(String firstName, String lastName, String email, String country) {
        if (clients.existsByEmail(email)) {
            return;
        }
        Client client = new Client();
        client.setFirstName(firstName);
        client.setLastName(lastName);
        client.setEmail(email);
        client.setCountry(country);
        clients.save(client);
    }
}
