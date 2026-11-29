package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.User;
import ma.emsi.hotel.dto.UserCreateRequest;
import ma.emsi.hotel.dto.UserDto;
import ma.emsi.hotel.dto.UserUpdateRequest;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class UserService {
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public List<UserDto> list() {
        return users.findAll().stream().map(Mapper::toDto).toList();
    }

    public UserDto create(UserCreateRequest request) {
        String username = request.username().trim();
        if (users.existsByUsername(username)) {
            throw new ConflictException("Nom d'utilisateur déjà utilisé : " + username);
        }
        User user = new User();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
        user.setRole(request.role());
        user.setActive(true);
        return Mapper.toDto(users.save(user));
    }

    public UserDto update(Long id, UserUpdateRequest request) {
        User user = find(id);
        if (request.fullName() != null) user.setFullName(request.fullName().trim());
        if (request.role() != null) user.setRole(request.role());
        if (request.active() != null) user.setActive(request.active());
        if (request.password() != null) user.setPasswordHash(passwordEncoder.encode(request.password()));
        return Mapper.toDto(users.save(user));
    }

    public void delete(Long id, String currentUsername) {
        User user = find(id);
        if (user.getUsername().equals(currentUsername)) {
            throw new ConflictException("Impossible de supprimer son propre compte");
        }
        users.delete(user);
    }

    private User find(Long id) {
        return users.findById(id).orElseThrow(() -> new ResourceNotFoundException("Utilisateur", id));
    }
}
