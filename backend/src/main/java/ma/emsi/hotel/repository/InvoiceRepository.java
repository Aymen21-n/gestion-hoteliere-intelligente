package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Invoice;
import ma.emsi.hotel.domain.InvoiceType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    boolean existsByReservationId(Long reservationId);
    @Modifying
    @Transactional
    @Query("update Invoice i set i.relatedInvoice = null")
    void clearRelatedInvoices();
    List<Invoice> findAllByReservationIdOrderByIssueDateDesc(Long reservationId);
    List<Invoice> findAllByCustomerIdOrderByIssueDateDesc(Long customerId);
    Optional<Invoice> findFirstByReservationIdAndTypeOrderByIdDesc(Long reservationId, InvoiceType type);
    Optional<Invoice> findByIdAndCustomerId(Long id, Long customerId);
    long countByNumberStartingWith(String prefix);
}
