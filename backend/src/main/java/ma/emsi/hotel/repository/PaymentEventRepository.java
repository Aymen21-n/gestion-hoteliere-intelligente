package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.PaymentEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentEventRepository extends JpaRepository<PaymentEvent, Long> {
    boolean existsByEventId(String eventId);
}
