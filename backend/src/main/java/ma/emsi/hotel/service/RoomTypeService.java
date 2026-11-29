package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.RoomType;
import ma.emsi.hotel.dto.RoomTypeDto;
import ma.emsi.hotel.dto.RoomTypeRequest;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.RoomTypeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class RoomTypeService {
    private final RoomTypeRepository repo;
    private final RoomRepository rooms;
    private final ReservationRepository reservations;

    @Transactional(readOnly = true)
    public List<RoomTypeDto> list() {
        return repo.findAll(Sort.by("code")).stream().map(t -> Mapper.toDto(t)).toList();
    }

    public RoomTypeDto create(RoomTypeRequest r) {
        String code = r.code().trim();
        if (repo.existsByCode(code)) throw new ConflictException("Code de type déjà utilisé : " + code);
        RoomType t = new RoomType();
        Mapper.apply(r, t);
        return Mapper.toDto(repo.save(t));
    }

    public RoomTypeDto update(Long id, RoomTypeRequest r) {
        RoomType t = find(id);
        String code = r.code().trim();
        if (!code.equals(t.getCode()) && repo.existsByCode(code))
            throw new ConflictException("Code de type déjà utilisé : " + code);
        Mapper.apply(r, t);
        return Mapper.toDto(repo.save(t));
    }

    public void delete(Long id) {
        RoomType t = find(id);
        if (rooms.existsByRoomTypeId(id) || reservations.existsByRoomTypeId(id))
            throw new ConflictException("Type de chambre utilisé par des chambres ou des réservations");
        repo.delete(t);
    }

    @Transactional(readOnly = true)
    public RoomType find(Long id) {
        return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Type de chambre", id));
    }
}