package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Refund;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public interface RefundRepository extends JpaRepository<Refund, Long> {
    List<Refund> findAllByPaymentId(Long paymentId);

    @Query("select coalesce(sum(r.amount), 0) from Refund r where r.status = 'SUCCEEDED' " +
            "and r.createdAt >= :from and r.createdAt < :to")
    BigDecimal sumSuccessfulRefundsByCreatedAtRange(@Param("from") LocalDateTime from,
                                                     @Param("to") LocalDateTime to);

    @Query("select coalesce(sum(r.amount), 0) from Refund r where r.status = 'SUCCEEDED' " +
            "and r.payment.id = :paymentId")
    BigDecimal sumSuccessfulRefundsForPayment(@Param("paymentId") Long paymentId);
}
