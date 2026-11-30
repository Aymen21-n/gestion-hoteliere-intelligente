"""Contrats Pydantic des endpoints d'overbooking."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.config import settings


class BookingProbability(BaseModel):
    """Probabilité d'annulation d'une réservation."""

    model_config = ConfigDict(extra="forbid")

    cancel_probability: float = Field(ge=0, le=1)


class ForecastBooking(BookingProbability):
    """Réservation avec ses dates de séjour."""

    arrival_date: date
    departure_date: date

    @model_validator(mode="after")
    def validate_stay(self) -> "ForecastBooking":
        """Exige au moins une nuit entre l'arrivée et le départ."""
        if self.departure_date <= self.arrival_date:
            raise ValueError("La date de départ doit être postérieure à la date d'arrivée.")
        return self


class OverbookingRequest(BaseModel):
    """Paramètres de calcul des niveaux d'overbooking."""

    model_config = ConfigDict(extra="forbid")

    bookings: list[BookingProbability]
    capacity: int = Field(gt=0)
    risk_threshold: float = Field(default=settings.risk_threshold, gt=0, lt=1)
    extra_cancel_probability: float | None = Field(default=None, ge=0, le=1)
    max_extra: int = Field(default=settings.max_extra, ge=0)
    room_revenue: float = Field(default=settings.room_revenue, ge=0)
    relocation_cost: float = Field(default=settings.relocation_cost, ge=0)
    n_simulations: int = Field(default=settings.n_simulations, ge=1, le=100_000)
    seed: int = Field(default=settings.random_seed, ge=0)


class SimulationRequest(OverbookingRequest):
    """Paramètres d'une simulation avec un nombre fixe de réservations en plus."""

    extra_bookings: int = Field(ge=0)


class ForecastRequest(BaseModel):
    """Paramètres de la prévision journalière d'occupation."""

    model_config = ConfigDict(extra="forbid")

    bookings: list[ForecastBooking]
    capacity: int = Field(gt=0)
    start_date: date
    days: int = Field(default=30, ge=1, le=90)
    n_simulations: int = Field(default=settings.n_simulations, ge=1, le=100_000)
    seed: int = Field(default=settings.random_seed, ge=0)
