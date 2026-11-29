"""Fixtures synthétiques partagées par les tests."""

import pandas as pd
import pytest

from app.data.features import EXPECTED_COLUMNS


@pytest.fixture
def sample_frame() -> pd.DataFrame:
    """Construit un petit tableau respectant les 32 colonnes source."""
    rows = []
    for index in range(8):
        rows.append(
            {
                "hotel": "City Hotel",
                "is_canceled": index % 2,
                "lead_time": 10 + index,
                "arrival_date_year": 2015 + index % 3,
                "arrival_date_month": "July",
                "arrival_date_week_number": 27,
                "arrival_date_day_of_month": index + 1,
                "stays_in_weekend_nights": 1,
                "stays_in_week_nights": 2,
                "adults": 1,
                "children": 0,
                "babies": 0,
                "meal": "BB",
                "country": "PRT",
                "market_segment": "Online TA",
                "distribution_channel": "TA/TO",
                "is_repeated_guest": 0,
                "previous_cancellations": 0,
                "previous_bookings_not_canceled": 0,
                "reserved_room_type": "A",
                "assigned_room_type": "A",
                "booking_changes": 0,
                "deposit_type": "No Deposit",
                "agent": None,
                "company": None,
                "days_in_waiting_list": 0,
                "customer_type": "Transient",
                "adr": 100.0,
                "required_car_parking_spaces": 0,
                "total_of_special_requests": 0,
                "reservation_status": "Check-Out",
                "reservation_status_date": "2015-07-01",
            }
        )
    return pd.DataFrame(rows, columns=EXPECTED_COLUMNS)
