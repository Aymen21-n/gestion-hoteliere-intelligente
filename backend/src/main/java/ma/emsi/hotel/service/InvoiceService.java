package ma.emsi.hotel.service;

import com.lowagie.text.Document;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.InvoiceDtos;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.repository.InvoiceRepository;
import ma.emsi.hotel.repository.InvoiceSequenceRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.HotelSettingsRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceService {
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final InvoiceRepository invoices;
    private final InvoiceSequenceRepository sequences;
    private final ReservationRepository reservations;
    private final HotelSettingsRepository settings;

    @Value("${hotel.billing.vat-rate:0.10}")
    private BigDecimal vatRate;
    @Value("${hotel.billing.tourist-tax-per-person-night:15}")
    private BigDecimal touristTaxPerPersonNight;

    public record Amounts(BigDecimal subtotal, BigDecimal vatAmount,
                          BigDecimal touristTaxAmount, BigDecimal total) {}

    public Amounts calculate(Reservation reservation) {
        if (vatRate == null || vatRate.signum() < 0 || vatRate.compareTo(BigDecimal.ONE) > 0
                || touristTaxPerPersonNight == null || touristTaxPerPersonNight.signum() < 0)
            throw new IllegalStateException("Paramètres de facturation invalides");
        BigDecimal subtotal = money(reservation.getTotalPrice());
        BigDecimal vat = money(subtotal.multiply(vatRate));
        int people = reservation.getAdults() + reservation.getChildren() + reservation.getBabies();
        BigDecimal touristTax = money(touristTaxPerPersonNight
                .multiply(BigDecimal.valueOf(people))
                .multiply(BigDecimal.valueOf(reservation.getTotalNights())));
        return new Amounts(subtotal, vat, touristTax, money(subtotal.add(vat).add(touristTax)));
    }

    public InvoiceDtos.InvoiceView issue(Long reservationId) {
        Reservation reservation = reservations.findByIdForUpdate(reservationId)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation", reservationId));
        Invoice invoice = invoices.findFirstByReservationIdAndTypeOrderByIdDesc(reservationId, InvoiceType.INVOICE)
                .orElseGet(() -> createInvoice(reservation, null));
        if (reservation.getPaymentStatus() == PaymentStatus.PAID
                && invoice.getStatus() == InvoiceStatus.ISSUED) invoice.setStatus(InvoiceStatus.PAID);
        return view(invoice);
    }

    public boolean hasInvoiceForReservation(Long reservationId) {
        return invoices.existsByReservationId(reservationId);
    }

    public Invoice creditForCancellation(Reservation reservation) {
        Invoice original = invoices.findFirstByReservationIdAndTypeOrderByIdDesc(
                        reservation.getId(), InvoiceType.INVOICE)
                .orElseGet(() -> {
                    createInvoice(reservation, null);
                    return invoices.findFirstByReservationIdAndTypeOrderByIdDesc(
                            reservation.getId(), InvoiceType.INVOICE).orElseThrow();
                });
        if (invoices.findFirstByReservationIdAndTypeOrderByIdDesc(
                reservation.getId(), InvoiceType.CREDIT_NOTE).isPresent()) {
            return invoices.findFirstByReservationIdAndTypeOrderByIdDesc(
                    reservation.getId(), InvoiceType.CREDIT_NOTE).orElseThrow();
        }
        original.setStatus(InvoiceStatus.CREDITED);
        return createInvoice(reservation, original);
    }

    @Transactional(readOnly = true)
    public List<InvoiceDtos.InvoiceView> forReservation(Long reservationId) {
        return invoices.findAllByReservationIdOrderByIssueDateDesc(reservationId).stream()
                .map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public List<InvoiceDtos.InvoiceView> forCustomer(Long customerId) {
        return invoices.findAllByCustomerIdOrderByIssueDateDesc(customerId).stream()
                .map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public InvoiceDtos.InvoiceView getForCustomer(Long invoiceId, Long customerId) {
        return invoices.findByIdAndCustomerId(invoiceId, customerId).map(this::view)
                .orElseThrow(() -> new ResourceNotFoundException("Facture", invoiceId));
    }

    @Transactional(readOnly = true)
    public byte[] pdf(Long invoiceId, Long customerId) {
        Invoice invoice = customerId == null
                ? invoices.findById(invoiceId).orElseThrow(() -> new ResourceNotFoundException("Facture", invoiceId))
                : invoices.findByIdAndCustomerId(invoiceId, customerId)
                    .orElseThrow(() -> new ResourceNotFoundException("Facture", invoiceId));
        try {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            Document document = new Document();
            PdfWriter.getInstance(document, output);
            document.open();
            document.add(new Paragraph(invoice.getHotelName() + " - " + (invoice.getType() == InvoiceType.CREDIT_NOTE
                    ? "Avoir" : "Facture") + " " + invoice.getNumber()));
            document.add(new Paragraph("Date : " + invoice.getIssueDate()));
            document.add(new Paragraph("Client : " + invoice.getCustomerName()
                    + (invoice.getCustomerEmail() == null ? "" : " - " + invoice.getCustomerEmail())));
            document.add(new Paragraph("Reservation : " + invoice.getReservation().getReference()));
            PdfPTable table = new PdfPTable(4);
            table.setWidthPercentage(100);
            for (String heading : List.of("Description", "Quantite", "Prix unitaire (MAD)", "Total (MAD)"))
                table.addCell(new Phrase(heading));
            for (InvoiceLine line : invoice.getLines()) {
                table.addCell(line.getDescription());
                table.addCell(line.getQuantity().toPlainString());
                table.addCell(line.getUnitPrice().toPlainString());
                table.addCell(line.getTotal().toPlainString());
            }
            document.add(table);
            document.add(new Paragraph("Sous-total HT : " + invoice.getSubtotal() + " MAD"));
            document.add(new Paragraph("TVA : " + invoice.getVatAmount() + " MAD"));
            document.add(new Paragraph("Taxe de sejour : " + invoice.getTouristTaxAmount() + " MAD"));
            document.add(new Paragraph("Total TTC : " + invoice.getTotal() + " MAD"));
            document.close();
            return output.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Impossible de générer le PDF de la facture", e);
        }
    }

    public void markPaidForReservation(Long reservationId) {
        invoices.findFirstByReservationIdAndTypeOrderByIdDesc(reservationId, InvoiceType.INVOICE)
                .filter(invoice -> invoice.getStatus() == InvoiceStatus.ISSUED)
                .ifPresent(invoice -> invoice.setStatus(InvoiceStatus.PAID));
    }

    private Invoice createInvoice(Reservation reservation, Invoice related) {
        int year = LocalDate.now().getYear();
        sequences.ensureYear(year);
        InvoiceSequence sequence = sequences.findLocked(year)
                .orElseThrow(() -> new IllegalStateException("Séquence annuelle de facture introuvable"));
        sequence.setLastValue(sequence.getLastValue() + 1);
        sequences.saveAndFlush(sequence);

        Amounts amounts = calculate(reservation);
        BigDecimal sign = related == null ? BigDecimal.ONE : BigDecimal.ONE.negate();
        Invoice invoice = new Invoice();
        invoice.setNumber(String.format("INV-%d-%06d", year, sequence.getLastValue()));
        invoice.setReservation(reservation);
        invoice.setCustomer(reservation.getClient());
        invoice.setHotelName(related == null
                ? settings.findById(HotelSettings.SINGLETON_ID)
                    .orElseThrow(() -> new IllegalStateException("Paramètres de l'hôtel introuvables")).getHotelName()
                : related.getHotelName());
        invoice.setCustomerName(related == null
                ? reservation.getClient().getFirstName() + " " + reservation.getClient().getLastName()
                : related.getCustomerName());
        invoice.setCustomerEmail(related == null
                ? reservation.getClient().getEmail() : related.getCustomerEmail());
        invoice.setIssueDate(LocalDate.now());
        invoice.setSubtotal(amounts.subtotal().multiply(sign));
        invoice.setVatAmount(amounts.vatAmount().multiply(sign));
        invoice.setTouristTaxAmount(amounts.touristTaxAmount().multiply(sign));
        invoice.setTotal(amounts.total().multiply(sign));
        invoice.setType(related == null ? InvoiceType.INVOICE : InvoiceType.CREDIT_NOTE);
        invoice.setStatus(InvoiceStatus.ISSUED);
        invoice.setRelatedInvoice(related);
        addLine(invoice, "Hebergement - " + reservation.getTotalNights() + " nuit(s)",
                BigDecimal.valueOf(reservation.getTotalNights()), money(reservation.getNightlyRate()));
        addLine(invoice, "TVA hebergement", BigDecimal.ONE, amounts.vatAmount());
        int guestNights = (reservation.getAdults() + reservation.getChildren() + reservation.getBabies())
                * reservation.getTotalNights();
        addLine(invoice, "Taxe de sejour", BigDecimal.valueOf(guestNights), money(touristTaxPerPersonNight));
        if (related != null) {
            invoice.getLines().forEach(line -> {
                line.setQuantity(line.getQuantity().multiply(sign));
                line.setTotal(line.getTotal().multiply(sign));
            });
        }
        Invoice saved = invoices.save(invoice);
        if (related != null) related.setStatus(InvoiceStatus.CREDITED);
        return saved;
    }

    private void addLine(Invoice invoice, String description, BigDecimal quantity, BigDecimal unitPrice) {
        InvoiceLine line = new InvoiceLine();
        line.setInvoice(invoice);
        line.setDescription(description);
        line.setQuantity(quantity);
        line.setUnitPrice(unitPrice);
        line.setTotal(money(quantity.multiply(unitPrice)));
        invoice.getLines().add(line);
    }

    private Reservation findReservation(Long id) {
        return reservations.findById(id).orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
    }

    private InvoiceDtos.InvoiceView view(Invoice invoice) {
        return new InvoiceDtos.InvoiceView(invoice.getId(), invoice.getNumber(), invoice.getReservation().getId(),
                invoice.getCustomer().getId(), invoice.getHotelName(), invoice.getCustomerName(),
                invoice.getCustomerEmail(), invoice.getIssueDate(), invoice.getSubtotal(), invoice.getVatAmount(),
                invoice.getTouristTaxAmount(), invoice.getTotal(), invoice.getStatus(), invoice.getType(),
                invoice.getRelatedInvoice() == null ? null : invoice.getRelatedInvoice().getId(),
                invoice.getLines().stream().map(line -> new InvoiceDtos.Line(line.getId(), line.getDescription(),
                        line.getQuantity(), line.getUnitPrice(), line.getTotal())).toList());
    }

    private BigDecimal money(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }
}
