package ma.emsi.hotel.mapper;

import ma.emsi.hotel.domain.*;
import ma.emsi.hotel.dto.*;
import java.math.BigDecimal;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

public final class Mapper {
    private Mapper() {}

    private static <E extends Enum<E>> E en(Class<E> c, String s) { return s == null ? null : Enum.valueOf(c, s); }
    private static String name(Enum<?> e) { return e == null ? null : e.name(); }
    private static String str(Object o) { return o == null ? null : o.toString(); }
    private static String blankToNull(String s) { return (s == null || s.isBlank()) ? null : s.trim(); }

    // ----- users -----
    public static UserDto toDto(User u) {
        return new UserDto(u.getId(), u.getUsername(), u.getFullName(), u.getRole(), u.isActive());
    }

    // ----- room types -----
    public static RoomTypeDto toDto(RoomType t) {
        return new RoomTypeDto(t.getId(), t.getCode(), t.getName(), t.getMaxGuests(), t.getBaseRate());
    }
    public static void apply(RoomTypeRequest r, RoomType t) {
        t.setCode(r.code().trim());
        t.setName(r.name().trim());
        t.setMaxGuests(r.maxGuests());
        t.setBaseRate(r.baseRate());
    }

    // ----- rooms -----
    public static RoomDto toDto(Room r) {
        return new RoomDto(r.getId(), r.getNumber(), r.getFloor(), r.getRoomType().getId(),
                r.getStatus(), toDto(r.getRoomType()));
    }
    public static void apply(RoomRequest q, Room room, RoomType type) {
        room.setNumber(q.number().trim());
        room.setFloor(q.floor());
        room.setRoomType(type);
        if (q.status() != null) room.setStatus(q.status());
    }

    // ----- clients -----
    public static ClientDto toDto(Client c) {
        return new ClientDto(c.getId(), c.getFirstName(), c.getLastName(), c.getEmail(), c.getPhone(),
                c.getCountry(), c.getPreviousCancellations(), c.getPreviousBookingsNotCanceled(), c.getCreatedAt());
    }
    public static void apply(ClientRequest q, Client c) {
        c.setFirstName(q.firstName().trim());
        c.setLastName(q.lastName().trim());
        c.setEmail(blankToNull(q.email()));
        c.setPhone(blankToNull(q.phone()));
        String country = blankToNull(q.country());
        c.setCountry(country == null ? null : country.toUpperCase());
    }

    // ----- reservations -----
    private static List<FactorDto> factors(List<Map<String, Object>> raw) {
        if (raw == null) return List.of();
        return raw.stream().map(m -> new FactorDto(
                str(m.get("feature")), str(m.get("label")),
                m.get("impact") instanceof Number n ? n.doubleValue() : null,
                str(m.get("direction")))).toList();
    }

    public static PredictionDto prediction(Reservation r) {
        return new PredictionDto(r.getPredictionStatus(), r.getCancellationProbability(), r.getRiskLevel(),
                factors(r.getTopFactors()), r.getModelVersion(), r.getPredictionComputedAt());
    }

    public static ReservationDto toDto(Reservation r) {
        Room room = r.getRoom();
        return new ReservationDto(
                r.getId(), r.getReference(), r.getStatus(), r.getPaymentStatus(),
                toDto(r.getClient()), toDto(r.getRoomType()), room == null ? null : toDto(room),
                r.getClient().getId(), r.getRoomType().getId(), room == null ? null : room.getId(),
                r.getCheckInDate(), r.getCheckOutDate(),
                r.getAdults(), r.getChildren(), r.getBabies(),
                en(MealPlan.class, r.getMealPlan()), en(DepositType.class, r.getDepositType()),
                en(MarketSegment.class, r.getMarketSegment()),
                en(DistributionChannel.class, r.getDistributionChannel()),
                en(CustomerType.class, r.getCustomerType()),
                r.getNightlyRate(), r.getSpecialRequests(), r.getParkingSpaces(),
                r.getTotalNights(), r.getTotalPrice(), r.getLeadTimeDays(), r.getBookingChanges(),
                r.isRepeatedGuest(), r.getCreatedAt(), r.getUpdatedAt(),
                prediction(r));
    }

    /** Dates must already be validated (checkOut > checkIn). Lead time and booking_changes are set by the service. */
    public static void apply(ReservationRequest q, Reservation r, Client c, RoomType t, Room room) {
        r.setClient(c);
        r.setRoomType(t);
        r.setRoom(room);
        r.setCheckInDate(q.checkInDate());
        r.setCheckOutDate(q.checkOutDate());
        r.setAdults(q.adults());
        r.setChildren(q.children() == null ? 0 : q.children());
        r.setBabies(q.babies() == null ? 0 : q.babies());
        r.setMealPlan(name(q.mealPlan()));
        r.setDepositType(name(q.depositType()));
        r.setMarketSegment(name(q.marketSegment()));
        r.setDistributionChannel(name(q.distributionChannel()));
        r.setCustomerType(name(q.customerType()));
        r.setNightlyRate(q.nightlyRate());
        r.setSpecialRequests(q.specialRequests() == null ? 0 : q.specialRequests());
        r.setParkingSpaces(q.parkingSpaces() == null ? 0 : q.parkingSpaces());
        int nights = (int) ChronoUnit.DAYS.between(q.checkInDate(), q.checkOutDate());
        r.setTotalNights(nights);
        r.setTotalPrice(q.nightlyRate().multiply(BigDecimal.valueOf(nights)));
    }

    // ----- settings -----
    public static HotelSettingsDto toDto(HotelSettings s, int totalRooms) {
        return new HotelSettingsDto(s.getHotelName(), totalRooms, s.getOverbookingRiskThreshold(),
                s.getRelocationCostPerGuest(), s.getLowRiskMax(), s.getHighRiskMin());
    }
}