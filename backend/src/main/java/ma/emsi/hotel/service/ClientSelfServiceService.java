package ma.emsi.hotel.service;

import lombok.RequiredArgsConstructor;
import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.ClientDtos;
import ma.emsi.hotel.dto.ReservationRequest;
import ma.emsi.hotel.dto.ReservationDto;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import ma.emsi.hotel.repository.RoomRepository;
import ma.emsi.hotel.repository.RoomTypeRepository;
import ma.emsi.hotel.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class ClientSelfServiceService {
    private final UserRepository users;
    private final ClientRepository clients;
    private final RoomTypeRepository roomTypes;
    private final RoomRepository rooms;
    private final ReservationRepository reservations;
    private final ReservationService reservationService;

    private Client own(String username) {
        User user = users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("Utilisateur", username));
        if (user.getRole() != Role.CLIENT) throw new ResourceNotFoundException("Profil client", username);
        return clients.findByUserId(user.getId()).orElseThrow(() -> new ResourceNotFoundException("Profil client", username));
    }

    @Transactional(readOnly=true)
    public ClientDtos.Profile profile(String username) {
        Client c = own(username);
        return new ClientDtos.Profile(c.getId(), c.getFirstName(), c.getLastName(), c.getEmail(), c.getPhone(), c.getCountry());
    }

    public ClientDtos.Profile updateProfile(String username, ClientDtos.ProfileUpdateRequest q) {
        Client c = own(username);
        c.setFirstName(q.firstName().trim());
        c.setLastName(q.lastName().trim());
        c.setPhone(q.phone()==null ? null : q.phone().trim());
        c.setCountry(q.country()==null ? null : q.country().toUpperCase());
        c = clients.save(c);
        return new ClientDtos.Profile(c.getId(), c.getFirstName(), c.getLastName(), c.getEmail(), c.getPhone(), c.getCountry());
    }

    @Transactional(readOnly=true)
    public List<ClientDtos.Availability> availability(LocalDate checkIn, LocalDate checkOut, int guests) {
        validatePeriod(checkIn, checkOut);
        if (guests < 1) throw new BadRequestException("guests doit être supérieur ou égal à 1");
        int nights = (int) ChronoUnit.DAYS.between(checkIn, checkOut);
        return roomTypes.findAll().stream()
                .filter(t -> t.getMaxGuests() >= guests)
                .map(t -> {
                    int available = rooms.findAvailable(RoomStatus.AVAILABLE, t.getId(), checkIn, checkOut, RoomService.ACTIVE).size();
                    BigDecimal total = t.getBaseRate().multiply(BigDecimal.valueOf(nights));
                    return new ClientDtos.Availability(t.getId(), t.getCode(), t.getName(), t.getMaxGuests(), available, t.getBaseRate(), total);
                })
                .filter(a -> a.available() > 0)
                .toList();
    }

    public ClientDtos.ReservationView createReservation(String username, ClientDtos.ReservationCreateRequest q) {
        validatePeriod(q.checkInDate(), q.checkOutDate());
        Client c = own(username);
        RoomType t = roomTypes.findById(q.roomTypeId()).orElseThrow(() -> new ResourceNotFoundException("Type de chambre", q.roomTypeId()));
        int guests = q.adults() + (q.children()==null ? 0 : q.children());
        if (guests > t.getMaxGuests()) throw new BadRequestException("Capacité dépassée : " + t.getMaxGuests() + " personnes max pour ce type");

        var available = rooms.findAvailable(RoomStatus.AVAILABLE, t.getId(), q.checkInDate(), q.checkOutDate(), RoomService.ACTIVE);
        if (available.isEmpty()) throw new ConflictException("Aucune chambre disponible pour cette période");

        // The nightly rate is deliberately ignored; it is always derived server-side.
        ReservationRequest staffRequest = new ReservationRequest(c.getId(), t.getId(), available.get(0).getId(),
                q.checkInDate(), q.checkOutDate(), q.adults(), q.children(), 0,
                null, null, MarketSegment.ONLINE_TA, DistributionChannel.TA_TO, CustomerType.TRANSIENT,
                t.getBaseRate(), 0, 0);
        ReservationDto created = reservationService.create(staffRequest);
        Reservation r = reservationService.find(created.id());
        return view(r);
    }

    @Transactional(readOnly=true)
    public List<ClientDtos.ReservationView> listReservations(String username) {
        Client c = own(username);
        return reservations.findAllByClientIdOrderByCheckInDateDescIdDesc(c.getId()).stream().map(this::view).toList();
    }

    @Transactional(readOnly=true)
    public ClientDtos.ReservationView getReservation(String username, Long id) {
        Client c = own(username);
        Reservation r = reservations.findById(id).orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
        if (!r.getClient().getId().equals(c.getId())) throw new ResourceNotFoundException("Réservation", id);
        return view(r);
    }

    public ClientDtos.ReservationView cancel(String username, Long id, String reason) {
        Client c = own(username);
        Reservation r = reservations.findById(id).orElseThrow(() -> new ResourceNotFoundException("Réservation", id));
        if (!r.getClient().getId().equals(c.getId())) throw new ResourceNotFoundException("Réservation", id);
        if (r.getStatus() != ReservationStatus.CONFIRMED) throw new ConflictException("Seule une réservation CONFIRMED peut être annulée");
        if (!r.getCheckInDate().isAfter(LocalDate.now())) throw new ConflictException("Impossible d’annuler après le début du séjour");
        r.setStatus(ReservationStatus.CANCELED);
        r.setCancelReason(reason==null || reason.isBlank() ? null : reason.trim());
        c.setPreviousCancellations(c.getPreviousCancellations()+1);
        clients.save(c);
        return view(reservations.save(r));
    }

    private void validatePeriod(LocalDate in, LocalDate out) {
        if (in == null || out == null) throw new BadRequestException("Dates obligatoires");
        if (!out.isAfter(in)) throw new BadRequestException("checkOutDate doit être postérieure à checkInDate");
        if (in.isBefore(LocalDate.now())) throw new BadRequestException("La date d’arrivée ne peut pas être passée");
    }

    private ClientDtos.ReservationView view(Reservation r) {
        return new ClientDtos.ReservationView(r.getId(), r.getReference(), r.getStatus(),
                r.getRoomType().getId(), r.getRoomType().getCode(), r.getRoomType().getName(),
                r.getCheckInDate(), r.getCheckOutDate(), r.getAdults(), r.getChildren(), r.getNightlyRate(),
                r.getTotalNights(), r.getTotalPrice(),
                r.getDistributionChannel(), r.getMarketSegment(), r.getCreatedAt(), r.getUpdatedAt());
    }
}

