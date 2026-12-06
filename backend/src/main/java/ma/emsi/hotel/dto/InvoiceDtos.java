package ma.emsi.hotel.dto;

import ma.emsi.hotel.domain.InvoiceStatus;
import ma.emsi.hotel.domain.InvoiceType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class InvoiceDtos {
    private InvoiceDtos() {}

    public record Line(Long id, String description, BigDecimal quantity, BigDecimal unitPrice, BigDecimal total) {}
    public record InvoiceView(Long id, String number, Long reservationId, Long customerId,
                              String hotelName, String customerName, String customerEmail, LocalDate issueDate,
                              BigDecimal subtotal, BigDecimal vatAmount, BigDecimal touristTaxAmount,
                              BigDecimal total, InvoiceStatus status, InvoiceType type,
                              Long relatedInvoiceId, List<Line> lines) {}
}
