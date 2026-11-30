"""Points d'entrée HTTP du service de prédiction."""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request

from app.data.schema import ReservationFeatures
from app.ml.predictor import Predictor
from app.overbooking.engine import calculate_overbooking, forecast_occupancy, simulate_scenario
from app.overbooking.schemas import ForecastRequest, OverbookingRequest, SimulationRequest


@asynccontextmanager
async def lifespan(application: FastAPI):
    """Charge une fois le modèle sans bloquer le démarrage en son absence."""
    application.state.predictor = Predictor()
    yield


app = FastAPI(title="Service de prédiction des annulations", lifespan=lifespan)


def get_predictor(request: Request) -> Predictor:
    """Retourne l'instance partagée chargée au démarrage."""
    return request.app.state.predictor


@app.get("/health")
def health(request: Request) -> dict[str, Any]:
    """Indique que le service et son modèle sont disponibles."""
    predictor = getattr(request.app.state, "predictor", None)
    return {"status": "ok", "modelLoaded": bool(predictor and predictor.available)}


@app.post("/predict")
def predict(features: ReservationFeatures, request: Request) -> dict[str, Any]:
    """Prédit une annulation et explique les principaux facteurs."""
    predictor = get_predictor(request)
    if not predictor.available:
        raise HTTPException(
            status_code=503,
            detail="Service de prédiction indisponible : aucun modèle n'est chargé.",
        )
    return predictor.predict(features)


@app.get("/model/info")
def model_info(request: Request) -> dict[str, Any]:
    """Retourne les métadonnées du modèle ou son indisponibilité."""
    return get_predictor(request).info()


@app.post("/overbooking")
def overbooking(request: OverbookingRequest) -> dict[str, Any]:
    """Recommande le nombre de réservations supplémentaires selon le risque."""
    return calculate_overbooking(
        [booking.cancel_probability for booking in request.bookings],
        request.capacity,
        request.risk_threshold,
        request.extra_cancel_probability,
        request.max_extra,
        request.room_revenue,
        request.relocation_cost,
        request.n_simulations,
        request.seed,
    )


@app.post("/simulate")
def simulate(request: SimulationRequest) -> dict[str, Any]:
    """Simule un scénario d'overbooking fixé par l'utilisateur."""
    return simulate_scenario(
        [booking.cancel_probability for booking in request.bookings],
        request.capacity,
        request.extra_bookings,
        request.extra_cancel_probability,
        request.room_revenue,
        request.relocation_cost,
        request.n_simulations,
        request.seed,
    )


@app.post("/forecast")
def forecast(request: ForecastRequest) -> dict[str, Any]:
    """Prévoit l'occupation et le risque nuit par nuit."""
    bookings = [
        {
            "arrival_date": booking.arrival_date,
            "departure_date": booking.departure_date,
            "cancel_probability": booking.cancel_probability,
        }
        for booking in request.bookings
    ]
    return {
        "forecast": forecast_occupancy(
            bookings,
            request.capacity,
            request.start_date,
            request.days,
            request.n_simulations,
            request.seed,
        )
    }
