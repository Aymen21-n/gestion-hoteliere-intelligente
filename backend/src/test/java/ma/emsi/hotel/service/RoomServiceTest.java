package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Room;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomServiceTest {
    @Mock RoomRepository rooms;
    @Mock RoomTypeService types;
    @Mock ReservationRepository reservations;
    @InjectMocks RoomService service;

    @Test
    void availableRejectsInvalidDates() {
        LocalDate date = LocalDate.now();
        assertThrows(BadRequestException.class, () -> service.available(date, date, null));
        assertThrows(BadRequestException.class, () -> service.available(date.plusDays(1), date, null));
    }

    @Test
    void deleteRejectsRoomsWithReservations() {
        when(rooms.findById(1L)).thenReturn(java.util.Optional.of(new Room()));
        when(reservations.existsByRoomId(1L)).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.delete(1L));
        verify(rooms, never()).delete(any(Room.class));
    }
}
