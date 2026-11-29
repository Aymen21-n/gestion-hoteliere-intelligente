package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.dto.ClientRequest;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ClientServiceTest {
    @Mock ClientRepository clients;
    @Mock ReservationRepository reservations;
    @InjectMocks ClientService service;

    @Test
    void createRejectsDuplicateEmail() {
        when(clients.existsByEmail("person@example.com")).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.create(request("person@example.com")));
    }

    @Test
    void updateRejectsDuplicateEmail() {
        when(clients.findById(1L)).thenReturn(Optional.of(new Client()));
        when(clients.existsByEmailAndIdNot("person@example.com", 1L)).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.update(1L, request("person@example.com")));
    }

    @Test
    void deleteRejectsClientWithReservations() {
        when(clients.findById(1L)).thenReturn(Optional.of(new Client()));
        when(reservations.existsByClientId(1L)).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.delete(1L));
        verify(clients, never()).delete(any(Client.class));
    }

    private ClientRequest request(String email) {
        return new ClientRequest("First", "Last", email, null, null);
    }
}
