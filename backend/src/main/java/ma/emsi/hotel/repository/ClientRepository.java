package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.Client;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ClientRepository extends JpaRepository<Client, Long> {
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Long id);

    @Query("""
        select c from Client c
        where lower(c.firstName) like lower(concat('%', :q, '%'))
           or lower(c.lastName)  like lower(concat('%', :q, '%'))
           or lower(c.email)     like lower(concat('%', :q, '%'))
           or c.phone            like concat('%', :q, '%')
        """)
    Page<Client> search(@Param("q") String q, Pageable pageable);

    Optional<Client> findByUserId(Long userId);
}