package ma.emsi.hotel.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "invoice_sequence")
@Getter
@Setter
@NoArgsConstructor
public class InvoiceSequence {
    @Id
    @Column(name = "year")
    private Integer invoiceYear;

    @Column(name = "last_number", nullable = false)
    private long lastValue;
}