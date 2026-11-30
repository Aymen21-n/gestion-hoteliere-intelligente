"""Tests du contrat d'entrée du backend."""

from datetime import date

from app.data.schema import ReservationFeatures, to_model_frame


def test_to_model_frame_maps_backend_vocabulary() -> None:
    """Traduit les catégories backend et dérive les dates de séjour."""
    features = ReservationFeatures(
        lead_time_days=12,
        check_in_date=date(2017, 3, 10),
        check_out_date=date(2017, 3, 13),
        adults=2,
        children=1,
        babies=0,
        meal_plan="NO_MEAL",
        deposit_type="NON_REFUND",
        market_segment="OFFLINE_TA_TO",
        distribution_channel="TA_TO",
        customer_type="TRANSIENT_PARTY",
        room_type_code="A",
        nightly_rate=125.5,
        special_requests=2,
        parking_spaces=1,
        booking_changes=1,
        is_repeated_guest=False,
        previous_cancellations=0,
        previous_bookings_not_canceled=0,
        country="FRA",
        has_company=True,
    )
    frame = to_model_frame(features)
    assert len(frame) == 1
    assert frame.loc[0, "lead_time"] == 12
    assert frame.loc[0, "arrival_date_month"] == "March"
    assert frame.loc[0, "meal"] == "SC"
    assert frame.loc[0, "deposit_type"] == "Non Refund"
    assert frame.loc[0, "market_segment"] == "Offline TA/TO"
    assert frame.loc[0, "distribution_channel"] == "TA/TO"
    assert frame.loc[0, "customer_type"] == "Transient-Party"
    assert frame.loc[0, "reserved_room_type"] == "A"
    assert frame.loc[0, "adr"] == 125.5
    assert frame.loc[0, "total_nights"] == 3
    assert frame.loc[0, "total_guests"] == 3
    assert frame.loc[0, "has_company"] == 1
    assert "required_car_parking_spaces" not in frame.columns


def test_model_frame_defaults_and_category_identity() -> None:
    """Applique les valeurs par défaut et conserve les mappings simples."""
    features = ReservationFeatures(
        lead_time_days=0,
        check_in_date=date(2017, 1, 1),
        check_out_date=date(2017, 1, 2),
        adults=1,
        children=0,
        babies=0,
        meal_plan="BB",
        deposit_type="NO_DEPOSIT",
        market_segment="DIRECT",
        distribution_channel="DIRECT",
        customer_type="GROUP",
        room_type_code="B",
        nightly_rate=0,
        special_requests=0,
        parking_spaces=0,
        booking_changes=0,
        is_repeated_guest=False,
        previous_cancellations=0,
        previous_bookings_not_canceled=0,
    )
    frame = to_model_frame(features)
    assert frame.loc[0, "hotel"] == "City Hotel"
    assert frame.loc[0, "country"] == "inconnu"
    assert frame.loc[0, "meal"] == "BB"
    assert frame.loc[0, "deposit_type"] == "No Deposit"
    assert frame.loc[0, "customer_type"] == "Group"
