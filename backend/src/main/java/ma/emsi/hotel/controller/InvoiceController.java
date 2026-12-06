package ma.emsi.hotel.controller;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.dto.InvoiceDtos;
import ma.emsi.hotel.service.InvoiceService;
import ma.emsi.hotel.service.PaymentService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequiredArgsConstructor
public class InvoiceController {
    private final InvoiceService invoices;
    private final PaymentService payments;

    @PostMapping("/api/invoices/reservations/{reservationId}")
    public InvoiceDtos.InvoiceView issue(@PathVariable Long reservationId) {
        return invoices.issue(reservationId);
    }

    @GetMapping("/api/invoices/reservations/{reservationId}")
    public List<InvoiceDtos.InvoiceView> staffList(@PathVariable Long reservationId) {
        return invoices.forReservation(reservationId);
    }

    @GetMapping("/api/invoices/{invoiceId}/pdf")
    public ResponseEntity<byte[]> staffPdf(@PathVariable Long invoiceId) {
        return pdf(invoices.pdf(invoiceId, null), "facture-" + invoiceId + ".pdf");
    }

    @GetMapping("/api/me/invoices")
    public List<InvoiceDtos.InvoiceView> clientList(Authentication authentication) {
        return invoices.forCustomer(payments.customerId(authentication.getName()));
    }

    @GetMapping("/api/me/invoices/{invoiceId}")
    public InvoiceDtos.InvoiceView clientGet(Authentication authentication, @PathVariable Long invoiceId) {
        return invoices.getForCustomer(invoiceId, payments.customerId(authentication.getName()));
    }

    @GetMapping("/api/me/invoices/{invoiceId}/pdf")
    public ResponseEntity<byte[]> clientPdf(Authentication authentication, @PathVariable Long invoiceId) {
        return pdf(invoices.pdf(invoiceId, payments.customerId(authentication.getName())),
                "facture-" + invoiceId + ".pdf");
    }

    private ResponseEntity<byte[]> pdf(byte[] content, String filename) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build().toString())
                .body(content);
    }
}
