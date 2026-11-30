"""Tests des points d'entrée FastAPI."""

from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint(monkeypatch) -> None:
    """La route de santé indique aussi si le modèle est chargé."""
    class UnavailablePredictor:
        available = False

    monkeypatch.setattr("app.main.Predictor", lambda: UnavailablePredictor())
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "modelLoaded": False}
