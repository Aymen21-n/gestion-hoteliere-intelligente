package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.*;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class RoomService {
    static final List<ReservationStatus> ACTIVE = List.of(ReservationStatus.CONFIRMED, ReservationStatus.CHECKED_IN);

    private final RoomRepository repo;
    private final RoomTypeService types;
    private final ReservationRepository reservations;

    @Transactional(readOnly = true)
    public PageResponse<RoomDto> list(Long roomTypeId, RoomStatus status, int page, int size) {
        var pr = PageResponse.pageRequest(page, size, Sort.by("number"));
        return PageResponse.from(repo.search(roomTypeId, status, pr).map(r -> Mapper.toDto(r)));
    }

    @Transactional(readOnly = true)
    public List<RoomDto> available(LocalDate checkIn, LocalDate checkOut, Long roomTypeId) {
        if (!checkOut.isAfter(checkIn)) throw new BadRequestException("checkOut doit être postérieure à checkIn");
        return repo.findAvailable(RoomStatus.AVAILABLE, roomTypeId, checkIn, checkOut, ACTIVE)
                .stream().map(r -> Mapper.toDto(r)).toList();
    }

    @Transactional(readOnly = true)
    public RoomDto get(Long id) { return Mapper.toDto(find(id)); }

    public RoomDto create(RoomRequest q) {
        String number = q.number().trim();
        if (repo.existsByNumber(number)) throw new ConflictException("Numéro de chambre déjà utilisé : " + number);
        Room room = new Room();
        Mapper.apply(q, room, types.find(q.roomTypeId()));
        return Mapper.toDto(repo.save(room));
    }

    public RoomDto update(Long id, RoomRequest q) {
        Room room = find(id);
        String number = q.number().trim();
        if (!number.equals(room.getNumber()) && repo.existsByNumber(number))
            throw new ConflictException("Numéro de chambre déjà utilisé : " + number);
        Mapper.apply(q, room, types.find(q.roomTypeId()));
        return Mapper.toDto(repo.save(room));
    }

    public void delete(Long id) {
        Room room = find(id);
        if (reservations.existsByRoomId(id)) throw new ConflictException("Chambre liée à des réservations");
        repo.delete(room);
    }

    @Transactional(readOnly = true)
    public Room find(Long id) {
        return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Chambre", id));
    }

    public Room findForReservation(Long id) {
        return repo.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Chambre", id));
    }
}