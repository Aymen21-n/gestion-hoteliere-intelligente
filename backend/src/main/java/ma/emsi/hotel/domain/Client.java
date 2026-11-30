package ma.emsi.hotel.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.LocalDateTime;

@Entity
@Table(name = "clients")
@Getter @Setter @NoArgsConstructor
public class Client {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    @Column(length = 150, unique = true)
    private String email;

    @Column(length = 30)
    private String phone;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 3)
    private String country;

    @Column(name = "previous_cancellations", nullable = false)
    private int previousCancellations;

    @Column(name = "previous_bookings_not_canceled", nullable = false)
    private int previousBookingsNotCanceled;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", unique = true)
    private User user;
}