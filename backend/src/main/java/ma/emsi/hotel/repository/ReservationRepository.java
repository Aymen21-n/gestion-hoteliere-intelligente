package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RiskLevel;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.Collection;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {
    boolean existsByReference(String reference);
    boolean existsByClientId(Long clientId);
    boolean existsByRoomId(Long roomId);
    boolean existsByRoomTypeId(Long roomTypeId);

    /** Pass excludeId = 0L when creating (no reservation to exclude). */
    @Query("""
        select count(r) > 0 from Reservation r
        where r.room.id = :roomId
          and r.status in :statuses
          and r.checkInDate < :checkOut
          and r.checkOutDate > :checkIn
          and r.id <> :excludeId
        """)
    boolean existsRoomOverlap(@Param("roomId") Long roomId,
                              @Param("checkIn") LocalDate checkIn,
                              @Param("checkOut") LocalDate checkOut,
                              @Param("statuses") Collection<ReservationStatus> statuses,
                              @Param("excludeId") Long excludeId);

    @Query("""
        select count(r) from Reservation r
        where r.roomType.id = :roomTypeId
          and r.status in :statuses
          and r.checkInDate < :checkOut
          and r.checkOutDate > :checkIn
        """)
    long countByTypeInRange(@Param("roomTypeId") Long roomTypeId,
                            @Param("checkIn") LocalDate checkIn,
                            @Param("checkOut") LocalDate checkOut,
                            @Param("statuses") Collection<ReservationStatus> statuses);

    @Query("""
        select r from Reservation r
        where (:status is null or r.status = :status)
          and (:clientId is null or r.client.id = :clientId)
          and (:from is null or r.checkInDate >= :from)
          and (:to is null or r.checkInDate <= :to)
          and (:risk is null or r.riskLevel = :risk)
        """)
    Page<Reservation> search(@Param("status") ReservationStatus status,
                             @Param("clientId") Long clientId,
                             @Param("from") LocalDate from,
                             @Param("to") LocalDate to,
                             @Param("risk") RiskLevel risk,
                             Pageable pageable);
}