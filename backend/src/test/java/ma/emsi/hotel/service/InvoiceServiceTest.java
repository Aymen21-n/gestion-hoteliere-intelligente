package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Reservation;
import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.domain.InvoiceSequence;
import ma.emsi.hotel.domain.HotelSettings;
import ma.emsi.hotel.repository.InvoiceRepository;
import ma.emsi.hotel.repository.InvoiceSequenceRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.HotelSettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InvoiceServiceTest {
    @Mock InvoiceRepository invoices;
    @Mock InvoiceSequenceRepository sequences;
    @Mock ReservationRepository reservations;
    @Mock HotelSettingsRepository settings;
    @InjectMocks InvoiceService service;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "vatRate", new BigDecimal("0.10"));
        ReflectionTestUtils.setField(service, "touristTaxPerPersonNight", new BigDecimal("15"));
    }

    @Test
    void calculatesVatAndTouristTaxForMultipleNightsAndGuests() {
        Reservation reservation = reservation("100.00", 2, 2, 1, 0);

        var amount = service.calculate(reservation);

        assertEquals(new BigDecimal("200.00"), amount.subtotal());
        assertEquals(new BigDecimal("20.00"), amount.vatAmount());
        assertEquals(new BigDecimal("90.00"), amount.touristTaxAmount());
        assertEquals(new BigDecimal("310.00"), amount.total());
    }

    @Test
    void roundsVatAndTotalsHalfUpToTwoDecimals() {
        Reservation reservation = reservation("110.05", 1, 1, 0, 0);

        var amount = service.calculate(reservation);

        assertEquals(new BigDecimal("11.01"), amount.vatAmount());
        assertEquals(new BigDecimal("15.00"), amount.touristTaxAmount());
        assertEquals(new BigDecimal("136.06"), amount.total());
    }

    @Test
    void assignsSequentialInvoiceNumbersForTheYear() {
        Client client = new Client();
        client.setId(5L);
        Reservation firstReservation = reservation("100.00", 1, 1, 0, 0);
        firstReservation.setId(11L);
        firstReservation.setClient(client);
        Reservation secondReservation = reservation("100.00", 1, 1, 0, 0);
        secondReservation.setId(12L);
        secondReservation.setClient(client);
        when(reservations.findByIdForUpdate(11L)).thenReturn(Optional.of(firstReservation));
        when(reservations.findByIdForUpdate(12L)).thenReturn(Optional.of(secondReservation));
        InvoiceSequence sequence = new InvoiceSequence();
        sequence.setInvoiceYear(LocalDate.now().getYear());
        when(sequences.findLocked(LocalDate.now().getYear())).thenReturn(Optional.of(sequence));
        when(sequences.saveAndFlush(sequence)).thenReturn(sequence);
        HotelSettings hotel = new HotelSettings();
        hotel.setHotelName("Unit Hotel");
        when(settings.findById(HotelSettings.SINGLETON_ID)).thenReturn(Optional.of(hotel));
        when(invoices.findFirstByReservationIdAndTypeOrderByIdDesc(anyLong(), any())).thenReturn(Optional.empty());
        when(invoices.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var first = service.issue(11L);
        var second = service.issue(12L);

        assertEquals("INV-" + LocalDate.now().getYear() + "-000001", first.number());
        assertEquals("INV-" + LocalDate.now().getYear() + "-000002", second.number());
    }

    private Reservation reservation(String rate, int nights, int adults, int children, int babies) {
        Reservation reservation = new Reservation();
        reservation.setNightlyRate(new BigDecimal(rate));
        reservation.setTotalNights(nights);
        reservation.setTotalPrice(new BigDecimal(rate).multiply(BigDecimal.valueOf(nights)));
        reservation.setAdults(adults);
        reservation.setChildren(children);
        reservation.setBabies(babies);
        return reservation;
    }
}
