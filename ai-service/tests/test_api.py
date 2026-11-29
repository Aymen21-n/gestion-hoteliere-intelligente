"""Tests des points d'entrée FastAPI."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    """La route de santé confirme la disponibilité du service."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
