package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.HotelSettings;
import ma.emsi.hotel.dto.HotelSettingsDto;
import ma.emsi.hotel.exception.BadRequestException;
import ma.emsi.hotel.repository.HotelSettingsRepository;
import ma.emsi.hotel.repository.RoomRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HotelSettingsServiceTest {
    @Mock HotelSettingsRepository settings;
    @Mock RoomRepository rooms;
    @InjectMocks HotelSettingsService service;

    @Test
    void rejectsOverlappingRiskThresholds() {
        HotelSettings current = new HotelSettings();
        current.setId(HotelSettings.SINGLETON_ID);
        current.setHotelName("Hotel");
        current.setOverbookingRiskThreshold(new BigDecimal("0.05"));
        current.setRelocationCostPerGuest(new BigDecimal("100.00"));
        current.setLowRiskMax(new BigDecimal("0.300"));
        current.setHighRiskMin(new BigDecimal("0.600"));
        when(settings.findById(HotelSettings.SINGLETON_ID)).thenReturn(Optional.of(current));

        HotelSettingsDto update = new HotelSettingsDto("Hotel", 0, new BigDecimal("0.05"),
                new BigDecimal("100.00"), new BigDecimal("0.700"), new BigDecimal("0.700"));

        assertThrows(BadRequestException.class, () -> service.update(update));
    }
}
