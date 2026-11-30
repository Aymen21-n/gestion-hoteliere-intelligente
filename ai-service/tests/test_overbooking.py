"""Tests du moteur probabiliste et des contrats HTTP d'overbooking."""

from datetime import date

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.overbooking.engine import (
    calculate_overbooking,
    expected_shows,
    forecast_occupancy,
    simulate_scenario,
)


def _poisson_binomial(probabilities: list[float]) -> np.ndarray:
    """Construit exactement la loi du nombre de présences par programmation dynamique."""
    distribution = np.array([1.0])
    for cancel_probability in probabilities:
        show_probability = 1.0 - cancel_probability
        updated = np.zeros(len(distribution) + 1)
        updated[:-1] += distribution * (1.0 - show_probability)
        updated[1:] += distribution * show_probability
        distribution = updated
    return distribution


def test_expected_shows_for_no_cancellations_and_all_cancellations() -> None:
    """Les probabilités extrêmes donnent les nombres attendus exacts."""
    assert expected_shows([0.0, 0.0, 0.0]) == 3.0
    assert expected_shows([1.0, 1.0, 1.0]) == 0.0
    present = simulate_scenario(
        [0.0, 0.0, 0.0], 4, 0, n_simulations=20, seed=7
    )
    absent = simulate_scenario(
        [1.0, 1.0, 1.0], 4, 0, n_simulations=20, seed=7
    )
    assert present["histogram"] == [{"shows": 3, "simulations": 20}]
    assert absent["histogram"] == [{"shows": 0, "simulations": 20}]


def test_simulation_is_reproducible_with_same_seed() -> None:
    """Un seed identique reproduit le tableau de risque et les gains."""
    args = ([0.1, 0.4, 0.7], 2)
    first = calculate_overbooking(*args, n_simulations=2_000, seed=91)
    second = calculate_overbooking(*args, n_simulations=2_000, seed=91)
    assert first == second


def test_risk_is_monotone_and_recommendation_obeys_threshold() -> None:
    """L'ajout de réservations déterministes ne réduit pas le risque de refus."""
    result = calculate_overbooking(
        [0.0, 0.0],
        capacity=2,
        risk_threshold=0.05,
        extra_cancel_probability=0.0,
        max_extra=3,
        n_simulations=100,
        seed=42,
    )
    risks = [row["refusal_risk"] for row in result["risk_table"]]
    assert risks == sorted(risks)
    assert result["recommended_extra"] == 0
    assert risks[0] <= 0.05
    assert risks[1] > 0.05


def test_high_capacity_has_no_refusal_risk_for_small_extra_count() -> None:
    """Une capacité largement supérieure au nombre de réservations évite les refus."""
    result = calculate_overbooking(
        [0.2, 0.5],
        capacity=100,
        max_extra=5,
        n_simulations=500,
    )
    assert all(row["refusal_risk"] == 0.0 for row in result["risk_table"])


def test_monte_carlo_matches_exact_poisson_binomial_distribution() -> None:
    """Les risques simulés convergent vers la loi exacte poisson-binomiale."""
    probabilities = [0.05, 0.2, 0.45, 0.7, 0.9]
    exact = _poisson_binomial(probabilities)
    result = simulate_scenario(
        probabilities,
        capacity=5,
        extra_bookings=0,
        n_simulations=100_000,
        seed=123,
    )
    simulated = np.zeros_like(exact)
    for row in result["histogram"]:
        simulated[row["shows"]] = row["simulations"] / 100_000
    assert simulated == pytest.approx(exact, abs=0.01)


def test_forecast_includes_arrival_night_but_excludes_departure_night() -> None:
    """Une nuit est occupée à l'arrivée, mais pas à la date de départ."""
    forecast = forecast_occupancy(
        [
            {
                "arrival_date": date(2026, 5, 1),
                "departure_date": date(2026, 5, 3),
                "cancel_probability": 0.0,
            }
        ],
        capacity=2,
        start_date=date(2026, 5, 1),
        days=3,
        n_simulations=50,
        seed=42,
    )
    assert [night["expected_shows"] for night in forecast] == [1.0, 1.0, 0.0]
    assert [night["date"] for night in forecast] == [
        date(2026, 5, 1),
        date(2026, 5, 2),
        date(2026, 5, 3),
    ]


def test_overbooking_endpoint_nominal_and_invalid_payloads() -> None:
    """L'endpoint calcule un tableau et rejette ses paramètres hors bornes."""
    with TestClient(app) as client:
        response = client.post(
            "/overbooking",
            json={
                "bookings": [{"cancel_probability": 0.2}],
                "capacity": 2,
                "max_extra": 2,
                "n_simulations": 100,
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["expected_shows"] == 0.8
        assert len(body["risk_table"]) == 3
        for invalid in (
            {"bookings": [{"cancel_probability": 1.1}], "capacity": 2},
            {"bookings": [], "capacity": 0},
            {"bookings": [], "capacity": 2, "risk_threshold": 1},
            {"bookings": [], "capacity": 2, "n_simulations": 100_001},
        ):
            assert client.post("/overbooking", json=invalid).status_code == 422


def test_simulate_endpoint_nominal_and_invalid_payloads() -> None:
    """L'endpoint renvoie une distribution et rejette les probabilités invalides."""
    with TestClient(app) as client:
        response = client.post(
            "/simulate",
            json={
                "bookings": [{"cancel_probability": 0}],
                "capacity": 1,
                "extra_bookings": 1,
                "extra_cancel_probability": 0,
                "n_simulations": 100,
                "seed": 3,
            },
        )
        assert response.status_code == 200
        assert response.json()["histogram"] == [
            {"shows": 2, "simulations": 100}
        ]
        assert response.json()["refusal_risk"] == 1
        assert client.post(
            "/simulate",
            json={
                "bookings": [{"cancel_probability": -0.1}],
                "capacity": 1,
                "extra_bookings": 1,
            },
        ).status_code == 422


def test_forecast_endpoint_nominal_and_invalid_payloads() -> None:
    """L'endpoint prévoit les nuits et rejette les dates ou horizons invalides."""
    booking = {
        "arrival_date": "2026-05-01",
        "departure_date": "2026-05-03",
        "cancel_probability": 0,
    }
    with TestClient(app) as client:
        response = client.post(
            "/forecast",
            json={
                "bookings": [booking],
                "capacity": 2,
                "start_date": "2026-05-01",
                "days": 3,
                "n_simulations": 100,
            },
        )
        assert response.status_code == 200
        assert [night["expected_shows"] for night in response.json()["forecast"]] == [
            1.0,
            1.0,
            0.0,
        ]
        for invalid in (
            {
                "bookings": [{**booking, "cancel_probability": 1.1}],
                "capacity": 2,
                "start_date": "2026-05-01",
            },
            {
                "bookings": [
                    {**booking, "departure_date": "2026-05-01"}
                ],
                "capacity": 2,
                "start_date": "2026-05-01",
            },
            {
                "bookings": [],
                "capacity": 2,
                "start_date": "2026-05-01",
                "days": 91,
            },
        ):
            assert client.post("/forecast", json=invalid).status_code == 422
