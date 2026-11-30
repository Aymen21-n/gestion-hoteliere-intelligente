package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.Room;
import ma.emsi.hotel.domain.RoomStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface RoomRepository extends JpaRepository<Room, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Room r where r.id = :id")
    java.util.Optional<Room> findByIdForUpdate(@Param("id") Long id);

    boolean existsByNumber(String number);
    boolean existsByRoomTypeId(Long roomTypeId);
    long countByStatus(RoomStatus status);
    long countByStatusAndRoomTypeId(RoomStatus status, Long roomTypeId);

    @Query("""
        select r from Room r
        where (:typeId is null or r.roomType.id = :typeId)
          and (:status is null or r.status = :status)
        """)
    Page<Room> search(@Param("typeId") Long typeId, @Param("status") RoomStatus status, Pageable pageable);

    @Query("""
        select r from Room r
        where r.status = :available
          and (:typeId is null or r.roomType.id = :typeId)
          and not exists (
              select 1 from Reservation x
              where x.room = r and x.status in :statuses
                and x.checkInDate < :checkOut and x.checkOutDate > :checkIn)
        order by r.number
        """)
    List<Room> findAvailable(@Param("available") RoomStatus available,
                             @Param("typeId") Long typeId,
                             @Param("checkIn") LocalDate checkIn,
                             @Param("checkOut") LocalDate checkOut,
                             @Param("statuses") Collection<ReservationStatus> statuses);
}