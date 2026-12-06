package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.ReservationStatus;
import ma.emsi.hotel.domain.RiskLevel;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Reservation r where r.id = :id")
    Optional<Reservation> findByIdForUpdate(@Param("id") Long id);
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

    @Query("""
        select r from Reservation r
        where r.status in :statuses
          and r.checkInDate <= :date
          and r.checkOutDate > :date
          and (:roomTypeId is null or r.roomType.id = :roomTypeId)
        """)
    List<Reservation> activeAt(@Param("date") LocalDate date,
                               @Param("statuses") Collection<ReservationStatus> statuses,
                               @Param("roomTypeId") Long roomTypeId);

    @Query("""
        select r from Reservation r
        where r.status in ('CONFIRMED','CHECKED_IN')
          and r.checkInDate >= :today
          and r.predictionStatus = ma.emsi.hotel.domain.PredictionStatus.NOT_COMPUTED
        """)
    List<Reservation> upcomingWithoutScore(@Param("today") LocalDate today);

    @Query("""
        select r from Reservation r
        where r.status in :statuses
          and r.checkInDate < :to
          and r.checkOutDate > :from
          and (:roomTypeId is null or r.roomType.id = :roomTypeId)
        """)
    List<Reservation> inStayRange(@Param("from") LocalDate from,
                                  @Param("to") LocalDate to,
                                  @Param("statuses") Collection<ReservationStatus> statuses,
                                  @Param("roomTypeId") Long roomTypeId);

    @Query("""
        select count(r), coalesce(sum(case when r.status <> ma.emsi.hotel.domain.ReservationStatus.CANCELED then r.totalPrice else 0 end),0),
               coalesce(avg(r.nightlyRate),0), coalesce(avg(r.leadTimeDays),0)
        from Reservation r
        where r.checkInDate >= :from and r.checkInDate < :to
        """)

    List<Object[]> kpiSummary(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        select r.status, count(r) from Reservation r
        where r.checkInDate >= :from and r.checkInDate < :to
        group by r.status
        """)
    List<Object[]> kpiByStatus(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        select coalesce(r.distributionChannel,'DIRECT'), count(r) from Reservation r
        where r.checkInDate >= :from and r.checkInDate < :to
        group by r.distributionChannel
        """)
    List<Object[]> kpiByChannel(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        select coalesce(r.marketSegment,'DIRECT'), count(r) from Reservation r
        where r.checkInDate >= :from and r.checkInDate < :to
        group by r.marketSegment
        """)
    List<Object[]> kpiBySegment(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        select r.roomType.code, count(r) from Reservation r
        where r.checkInDate >= :from and r.checkInDate < :to
        group by r.roomType.code
        """)
    List<Object[]> kpiByRoomType(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        select count(r) from Reservation r
        where r.status in :statuses
          and r.checkInDate <= :date and r.checkOutDate > :date
          and (:roomTypeId is null or r.roomType.id = :roomTypeId)
        """)
    long countOccupiedAt(@Param("date") LocalDate date,
                         @Param("statuses") Collection<ReservationStatus> statuses,
                         @Param("roomTypeId") Long roomTypeId);

    List<Reservation> findAllByClientIdOrderByCheckInDateDescIdDesc(Long clientId);
}