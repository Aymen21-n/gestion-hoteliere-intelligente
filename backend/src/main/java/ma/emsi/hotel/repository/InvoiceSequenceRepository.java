package ma.emsi.hotel.repository;

import jakarta.persistence.LockModeType;
import ma.emsi.hotel.domain.InvoiceSequence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface InvoiceSequenceRepository extends JpaRepository<InvoiceSequence, Integer> {
    @Modifying
    @Query(value = "INSERT IGNORE INTO invoice_sequence (year, last_number) VALUES (:year, 0)", nativeQuery = true)
    void ensureYear(@Param("year") int year);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from InvoiceSequence s where s.invoiceYear = :year")
    Optional<InvoiceSequence> findLocked(@Param("year") int year);
}
