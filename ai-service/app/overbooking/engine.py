"""Calculs probabilistes d'overbooking et prévisions d'occupation."""

from datetime import date, timedelta
from typing import Any

import numpy as np

from app.config import settings


def expected_shows(cancel_probabilities: list[float] | np.ndarray) -> float:
    """Calcule l'espérance du nombre de réservations qui se présentent."""
    probabilities = np.asarray(cancel_probabilities, dtype=float)
    return float(np.sum(1.0 - probabilities))


def _extra_cancellation_probability(
    probabilities: np.ndarray,
    provided_probability: float | None,
) -> float:
    """Détermine le risque des réservations ajoutées, ou zéro sans historique."""
    if provided_probability is not None:
        return provided_probability
    return float(np.mean(probabilities)) if len(probabilities) else 0.0


def _simulated_counts(
    cancellation_probabilities: np.ndarray,
    n_simulations: int,
    generator: np.random.Generator,
) -> np.ndarray:
    """Tire des présences par lots pour borner l'usage mémoire."""
    count = len(cancellation_probabilities)
    rows_per_batch = max(1, 2_000_000 // max(count, 1))
    result = np.empty(n_simulations, dtype=np.int64)
    for start in range(0, n_simulations, rows_per_batch):
        stop = min(start + rows_per_batch, n_simulations)
        present = generator.random((stop - start, count)) >= cancellation_probabilities
        result[start:stop] = present.sum(axis=1)
    return result


def _risk_metrics(
    counts: np.ndarray,
    capacity: int,
    room_revenue: float,
    relocation_cost: float,
) -> dict[str, float]:
    """Calcule les métriques d'un échantillon de nombres de présents."""
    refused = np.maximum(counts - capacity, 0)
    empty = np.maximum(capacity - counts, 0)
    accommodated = np.minimum(counts, capacity)
    return {
        "refusal_risk": float(np.mean(counts > capacity)),
        "expected_refused": float(np.mean(refused)),
        "expected_empty": float(np.mean(empty)),
        "expected_gain": float(
            room_revenue * np.mean(accommodated) - relocation_cost * np.mean(refused)
        ),
    }


def calculate_overbooking(
    cancel_probabilities: list[float] | np.ndarray,
    capacity: int,
    risk_threshold: float | None = None,
    extra_cancel_probability: float | None = None,
    max_extra: int | None = None,
    room_revenue: float | None = None,
    relocation_cost: float | None = None,
    n_simulations: int | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """Simule les risques et gains associés à chaque niveau d'overbooking."""
    probabilities = np.asarray(cancel_probabilities, dtype=float)
    threshold = settings.risk_threshold if risk_threshold is None else risk_threshold
    extra_count = settings.max_extra if max_extra is None else max_extra
    revenue = settings.room_revenue if room_revenue is None else room_revenue
    relocation = settings.relocation_cost if relocation_cost is None else relocation_cost
    simulations = settings.n_simulations if n_simulations is None else n_simulations
    random_seed = settings.random_seed if seed is None else seed
    extra_probability = _extra_cancellation_probability(
        probabilities, extra_cancel_probability
    )

    generator = np.random.default_rng(random_seed)
    rows_per_batch = max(1, 2_000_000 // max(len(probabilities) + extra_count, 1))
    all_counts = np.empty((extra_count + 1, simulations), dtype=np.int64)
    for start in range(0, simulations, rows_per_batch):
        stop = min(start + rows_per_batch, simulations)
        batch_size = stop - start
        existing = (
            generator.random((batch_size, len(probabilities))) >= probabilities
        ).sum(axis=1)
        if extra_count:
            extras = (
                generator.random((batch_size, extra_count)) >= extra_probability
            ).cumsum(axis=1)
            all_counts[1:, start:stop] = existing[None, :] + extras.T
        all_counts[0, start:stop] = existing

    risk_table = []
    for k, counts in enumerate(all_counts):
        risk_table.append(
            {
                "k": k,
                **_risk_metrics(counts, capacity, revenue, relocation),
            }
        )
    safe_levels = [row["k"] for row in risk_table if row["refusal_risk"] <= threshold]
    recommended = max(safe_levels, default=0)
    return {
        "expected_shows": expected_shows(probabilities),
        "recommended_extra": recommended,
        "expected_gain": risk_table[recommended]["expected_gain"],
        "gain_without_overbooking": risk_table[0]["expected_gain"],
        "risk_table": risk_table,
    }


def simulate_scenario(
    cancel_probabilities: list[float] | np.ndarray,
    capacity: int,
    extra_bookings: int,
    extra_cancel_probability: float | None = None,
    room_revenue: float | None = None,
    relocation_cost: float | None = None,
    n_simulations: int | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """Simule un nombre fixé de réservations supplémentaires."""
    probabilities = np.asarray(cancel_probabilities, dtype=float)
    extra_probability = _extra_cancellation_probability(
        probabilities, extra_cancel_probability
    )
    combined = np.concatenate(
        (probabilities, np.full(extra_bookings, extra_probability, dtype=float))
    )
    simulations = settings.n_simulations if n_simulations is None else n_simulations
    seed_value = settings.random_seed if seed is None else seed
    revenue = settings.room_revenue if room_revenue is None else room_revenue
    relocation = settings.relocation_cost if relocation_cost is None else relocation_cost
    counts = _simulated_counts(combined, simulations, np.random.default_rng(seed_value))
    metrics = _risk_metrics(counts, capacity, revenue, relocation)
    values, frequencies = np.unique(counts, return_counts=True)
    return {
        "extra_bookings": extra_bookings,
        "expected_shows": expected_shows(combined),
        "histogram": [
            {"shows": int(value), "simulations": int(frequency)}
            for value, frequency in zip(values, frequencies)
        ],
        **metrics,
    }


def forecast_occupancy(
    bookings: list[dict[str, Any]],
    capacity: int,
    start_date: date,
    days: int = 30,
    n_simulations: int | None = None,
    seed: int | None = None,
) -> list[dict[str, Any]]:
    """Prévoit l'occupation de chaque nuit, arrivée incluse et départ exclu."""
    simulations = settings.n_simulations if n_simulations is None else n_simulations
    generator = np.random.default_rng(settings.random_seed if seed is None else seed)
    forecast = []
    for offset in range(days):
        night = start_date + timedelta(days=offset)
        probabilities = np.asarray(
            [
                booking["cancel_probability"]
                for booking in bookings
                if booking["arrival_date"] <= night < booking["departure_date"]
            ],
            dtype=float,
        )
        counts = _simulated_counts(probabilities, simulations, generator)
        forecast.append(
            {
                "date": night,
                "expected_shows": expected_shows(probabilities),
                "expected_occupancy_rate": expected_shows(probabilities) / capacity,
                "p10": float(np.quantile(counts, 0.10)),
                "p90": float(np.quantile(counts, 0.90)),
                "refusal_risk": float(np.mean(counts > capacity)),
            }
        )
    return forecast
