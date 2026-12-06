package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Payment;
import ma.emsi.hotel.domain.PaymentState;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByIdempotencyKey(String idempotencyKey);
    boolean existsByReservationId(Long reservationId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") Long id);
    List<Payment> findAllByReservationIdOrderByCreatedAtDesc(Long reservationId);
    List<Payment> findAllByReservationIdAndStatus(Long reservationId, PaymentState status);
    List<Payment> findAllByReservationClientIdOrderByCreatedAtDesc(Long clientId);

    @Query("select coalesce(sum(p.amount), 0) from Payment p where p.status in :statuses " +
            "and p.createdAt >= :from and p.createdAt < :to")
    BigDecimal sumCapturedAmountByCreatedAtRange(@Param("statuses") List<PaymentState> statuses,
                                                  @Param("from") LocalDateTime from,
                                                  @Param("to") LocalDateTime to);
}
