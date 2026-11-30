"""Points d'entrée HTTP du service de prédiction."""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request

from app.data.schema import ReservationFeatures
from app.ml.predictor import Predictor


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
