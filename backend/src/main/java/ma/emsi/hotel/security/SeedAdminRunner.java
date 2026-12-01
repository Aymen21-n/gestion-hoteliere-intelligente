package ma.emsi.hotel.security;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.Role;
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Profile("test")
public class SeedAdminRunner implements CommandLineRunner {
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.seed-admin.username}")
    private String username;

    @Value("${app.seed-admin.password}")
    private String password;

    @Override
    public void run(String... args) {
        if (users.count() > 0) return;
        User admin = new User();
        admin.setUsername(username);
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setFullName("Administrator");
        admin.setRole(Role.ADMIN);
        admin.setActive(true);
        users.save(admin);
    }
}
