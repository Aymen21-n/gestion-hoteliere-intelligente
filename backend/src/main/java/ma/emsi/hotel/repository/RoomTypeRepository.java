package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.RoomType;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomTypeRepository extends JpaRepository<RoomType, Long> {
    boolean existsByCode(String code);
}