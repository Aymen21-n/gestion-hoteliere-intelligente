package ma.emsi.hotel.security;

import io.jsonwebtoken.JwtException;
import ma.emsi.hotel.domain.Role;
import ma.emsi.hotel.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UserDetails;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {
    private static final String SECRET = "a-test-secret-key-that-is-at-least-thirty-two-bytes";

    @Test
    void generatedTokenValidatesForItsUser() {
        JwtService service = new JwtService(SECRET, 3600);
        User user = user();
        UserDetails details = org.springframework.security.core.userdetails.User
                .withUsername(user.getUsername()).password("unused").roles("MANAGER").build();
        String token = service.generateToken(user);

        assertEquals("manager", service.extractUsername(token));
        assertTrue(service.isTokenValid(token, details));
    }

    @Test
    void rejectsTamperedToken() {
        JwtService service = new JwtService(SECRET, 3600);
        String token = service.generateToken(user());
        String tampered = token.substring(0, token.length() - 1) + (token.endsWith("a") ? "b" : "a");

        assertThrows(JwtException.class, () -> service.isTokenValid(tampered,
                org.springframework.security.core.userdetails.User.withUsername("manager").password("x").roles("MANAGER").build()));
    }

    @Test
    void rejectsExpiredToken() {
        JwtService service = new JwtService(SECRET, 0);
        String token = service.generateToken(user());

        assertThrows(JwtException.class, () -> service.isTokenValid(token,
                org.springframework.security.core.userdetails.User.withUsername("manager").password("x").roles("MANAGER").build()));
    }

    private User user() {
        User user = new User();
        user.setId(1L);
        user.setUsername("manager");
        user.setRole(Role.MANAGER);
        return user;
    }
}
