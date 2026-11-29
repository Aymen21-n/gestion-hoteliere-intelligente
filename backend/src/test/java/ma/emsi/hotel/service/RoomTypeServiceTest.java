package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.RoomType;
import ma.emsi.hotel.dto.RoomTypeRequest;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.RoomTypeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomTypeServiceTest {
    @Mock RoomTypeRepository types;
    @Mock RoomRepository rooms;
    @Mock ReservationRepository reservations;
    @InjectMocks RoomTypeService service;

    @Test
    void createRejectsDuplicateCode() {
        when(types.existsByCode("STD")).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.create(request("STD")));
    }

    @Test
    void updateRejectsDuplicateCode() {
        RoomType existing = new RoomType();
        existing.setId(1L);
        existing.setCode("OLD");
        when(types.findById(1L)).thenReturn(Optional.of(existing));
        when(types.existsByCode("STD")).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.update(1L, request("STD")));
    }

    @Test
    void deleteRejectsTypeInUse() {
        when(types.findById(1L)).thenReturn(Optional.of(new RoomType()));
        when(rooms.existsByRoomTypeId(1L)).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.delete(1L));
        verify(types, never()).delete(any(RoomType.class));
    }

    private RoomTypeRequest request(String code) {
        return new RoomTypeRequest(code, "Standard", 2, new BigDecimal("100.00"));
    }
}
