package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.HotelSettings;
import ma.emsi.hotel.domain.RoomStatus;
import ma.emsi.hotel.dto.HotelSettingsDto;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.HotelSettingsRepository;
import ma.emsi.hotel.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class HotelSettingsService {
    private final HotelSettingsRepository repo;
    private final RoomRepository rooms;

    private HotelSettings load() {
        return repo.findById(HotelSettings.SINGLETON_ID)
                .orElseThrow(() -> new ResourceNotFoundException("Paramètres de l'hôtel", HotelSettings.SINGLETON_ID));
    }

    @Transactional(readOnly = true)
    public HotelSettingsDto get() {
        return Mapper.toDto(load(), (int) rooms.countByStatus(RoomStatus.AVAILABLE));
    }

    public HotelSettingsDto update(HotelSettingsDto d) {
        HotelSettings s = load();
        if (d.hotelName() != null && !d.hotelName().isBlank()) s.setHotelName(d.hotelName().trim());
        s.setOverbookingRiskThreshold(d.overbookingRiskThreshold());
        s.setRelocationCostPerGuest(d.relocationCostPerGuest());
        if (d.lowRiskMax() != null) s.setLowRiskMax(d.lowRiskMax());
        if (d.highRiskMin() != null) s.setHighRiskMin(d.highRiskMin());
        if (s.getLowRiskMax().compareTo(s.getHighRiskMin()) >= 0)
            throw new BadRequestException("lowRiskMax doit être inférieur à highRiskMin");
        repo.save(s);
        return get();
    }
}