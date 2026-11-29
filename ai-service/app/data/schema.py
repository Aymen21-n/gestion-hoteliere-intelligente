"""Contrat de données d'entrée pour les prédictions."""

from datetime import date, timedelta
from typing import Literal

import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator


class ReservationFeatures(BaseModel):
    """Champs de réservation transmis par le backend."""

    model_config = ConfigDict(extra="forbid")

    lead_time_days: int = Field(ge=0)
    check_in_date: date
    check_out_date: date
    adults: int = Field(ge=0)
    children: int = Field(ge=0)
    babies: int = Field(ge=0)
    meal_plan: Literal["NO_MEAL", "BB", "HB", "FB"]
    deposit_type: Literal["NO_DEPOSIT", "NON_REFUND", "REFUNDABLE"]
    market_segment: Literal[
        "ONLINE_TA", "OFFLINE_TA_TO", "DIRECT", "GROUPS", "CORPORATE",
        "COMPLEMENTARY", "AVIATION",
    ]
    distribution_channel: Literal["TA_TO", "DIRECT", "CORPORATE", "GDS"]
    customer_type: Literal["TRANSIENT", "TRANSIENT_PARTY", "CONTRACT", "GROUP"]
    room_type_code: str
    nightly_rate: float
    special_requests: int = Field(ge=0)
    parking_spaces: int = Field(ge=0)
    booking_changes: int = Field(ge=0)
    is_repeated_guest: bool
    previous_cancellations: int = Field(ge=0)
    previous_bookings_not_canceled: int = Field(ge=0)
    country: str | None = Field(default=None, pattern=r"^[A-Za-z]{3}$")
    hotel: Literal["City Hotel", "Resort Hotel"] = "City Hotel"
    has_company: bool = False

    @model_validator(mode="after")
    def validate_dates_and_guests(self) -> "ReservationFeatures":
        """Vérifie l'ordre des dates et la présence d'au moins un voyageur."""
        if self.check_out_date <= self.check_in_date:
            raise ValueError("La date de départ doit être postérieure à la date d'arrivée.")
        if self.adults + self.children + self.babies == 0:
            raise ValueError("La réservation doit compter au moins un voyageur.")
        return self


def to_model_frame(features: ReservationFeatures) -> pd.DataFrame:
    """Convertit le contrat backend en colonnes de variables du jeu source."""
    total_nights = (features.check_out_date - features.check_in_date).days
    weekend_nights = sum(
        (features.check_in_date + timedelta(days=offset)).weekday() >= 5
        for offset in range(total_nights)
    )
    check_in = features.check_in_date
    return pd.DataFrame(
        [
            {
                "hotel": features.hotel,
                "lead_time": features.lead_time_days,
                "arrival_date_year": check_in.year,
                "arrival_date_month": check_in.strftime("%B"),
                "stays_in_weekend_nights": weekend_nights,
                "stays_in_week_nights": total_nights - weekend_nights,
                "adults": features.adults,
                "children": features.children,
                "babies": features.babies,
                "meal": {"NO_MEAL": "SC", "BB": "BB", "HB": "HB", "FB": "FB"}[
                    features.meal_plan
                ],
                "country": features.country if features.country is not None else "inconnu",
                "market_segment": {
                    "ONLINE_TA": "Online TA",
                    "OFFLINE_TA_TO": "Offline TA/TO",
                    "DIRECT": "Direct",
                    "GROUPS": "Groups",
                    "CORPORATE": "Corporate",
                    "COMPLEMENTARY": "Complementary",
                    "AVIATION": "Aviation",
                }[features.market_segment],
                "distribution_channel": {
                    "TA_TO": "TA/TO",
                    "DIRECT": "Direct",
                    "CORPORATE": "Corporate",
                    "GDS": "GDS",
                }[features.distribution_channel],
                "is_repeated_guest": int(features.is_repeated_guest),
                "previous_cancellations": features.previous_cancellations,
                "previous_bookings_not_canceled": features.previous_bookings_not_canceled,
                "reserved_room_type": features.room_type_code,
                "booking_changes": features.booking_changes,
                "deposit_type": {
                    "NO_DEPOSIT": "No Deposit",
                    "NON_REFUND": "Non Refund",
                    "REFUNDABLE": "Refundable",
                }[features.deposit_type],
                "has_company": int(features.has_company),
                "customer_type": {
                    "TRANSIENT": "Transient",
                    "TRANSIENT_PARTY": "Transient-Party",
                    "CONTRACT": "Contract",
                    "GROUP": "Group",
                }[features.customer_type],
                "adr": features.nightly_rate,
                "required_car_parking_spaces": features.parking_spaces,
                "total_of_special_requests": features.special_requests,
                "total_nights": total_nights,
                "total_guests": features.adults + features.children + features.babies,
            }
        ]
    )
