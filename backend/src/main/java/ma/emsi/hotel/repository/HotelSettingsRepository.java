package ma.emsi.hotel.repository;

import ma.emsi.hotel.domain.HotelSettings;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HotelSettingsRepository extends JpaRepository<HotelSettings, Integer> {
}