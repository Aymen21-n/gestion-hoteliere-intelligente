"""Évalue l'overbooking sur les réservations du jeu de test 2017."""

import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.config import settings
from app.data.cleaning import clean
from app.data.features import add_derived_features
from app.data.loader import load_raw
from app.overbooking.engine import calculate_overbooking

REPORTS_DIR = Path(__file__).resolve().parents[1] / "reports"
BACKTEST_SIMULATIONS = 1_000
FIRST_TEST_NIGHT = date(2017, 1, 1)
LAST_TEST_NIGHT = date(2017, 8, 31)


def _nights_between(start: date, end: date) -> list[date]:
    """Retourne les nuits du premier jour inclus au dernier jour exclu."""
    return [start + timedelta(days=offset) for offset in range((end - start).days)]


def _reservation_dates(frame: pd.DataFrame) -> tuple[list[date], list[date]]:
    """Convertit les colonnes d'arrivée et de durée en dates de séjour."""
    month_numbers = {
        "January": 1,
        "February": 2,
        "March": 3,
        "April": 4,
        "May": 5,
        "June": 6,
        "July": 7,
        "August": 8,
        "September": 9,
        "October": 10,
        "November": 11,
        "December": 12,
    }
    arrivals = [
        date(
            int(row.arrival_date_year),
            month_numbers[row.arrival_date_month],
            int(row.arrival_date_day_of_month),
        )
        for row in frame.itertuples()
    ]
    departures = [
        arrival + timedelta(
            days=int(row.stays_in_weekend_nights + row.stays_in_week_nights)
        )
        for row, arrival in zip(frame.itertuples(), arrivals)
    ]
    return arrivals, departures


def _simulate_observed_policy(
    actual_shows: int,
    extra_bookings: int,
    extra_cancel_probability: float,
    capacity: int,
    seed: int,
) -> tuple[int, int, int, float]:
    """Combine les présences observées aux présences simulées des ajouts hypothétiques."""
    rng = np.random.default_rng(seed)
    extra_shows = int(
        np.sum(rng.random(extra_bookings) >= extra_cancel_probability)
    )
    shows = actual_shows + extra_shows
    refused = max(shows - capacity, 0)
    empty = max(capacity - shows, 0)
    gain = (
        settings.room_revenue * min(shows, capacity)
        - settings.relocation_cost * refused
    )
    return shows, refused, empty, gain


def run_backtest() -> dict[str, Any]:
    """Charge le modèle final, recommande chaque nuit et écrit les rapports."""
    model_path = settings.models_dir / "model.joblib"
    if not model_path.is_file():
        raise FileNotFoundError(f"Modèle final introuvable : {model_path}")
    artifact = joblib.load(model_path)
    raw = load_raw(settings.data_path)
    cleaned, _ = clean(raw, include_cancellation_rates=False, print_report=False)
    featured = add_derived_features(cleaned)
    test = featured.loc[featured["arrival_date_year"].eq(2017)].copy()
    if test.empty:
        raise ValueError("Aucune réservation de test 2017 n'est disponible.")

    kept_features = artifact["kept_features"]
    raw_probabilities = artifact["pipeline"].predict_proba(
        test[kept_features]
    )[:, 1]
    probabilities = artifact["calibrator"].predict_proba(raw_probabilities)[:, 1]
    test["cancel_probability"] = np.clip(probabilities, 0.0, 1.0)
    test["actual_show"] = 1 - test["is_canceled"].astype(int)
    test["arrival"], test["departure"] = _reservation_dates(test)

    hotels = sorted(test["hotel"].unique().tolist())
    nights = _nights_between(FIRST_TEST_NIGHT, LAST_TEST_NIGHT + timedelta(days=1))
    capacities: dict[str, int] = {}
    actual_occupancy: dict[tuple[str, date], int] = {}
    for hotel in hotels:
        hotel_rows = test.loc[test["hotel"].eq(hotel)]
        counts = []
        for night in nights:
            active = hotel_rows.loc[
                hotel_rows["arrival"].le(night) & hotel_rows["departure"].gt(night)
            ]
            actual_count = int(active["actual_show"].sum())
            actual_occupancy[(hotel, night)] = actual_count
            counts.append(actual_count)
        capacities[hotel] = math.ceil(float(np.quantile(counts, 0.90)))

    nightly_results = []
    totals = {
        "nights": 0,
        "observed_refusals_without_overbooking": 0,
        "observed_refusals_with_overbooking": 0,
        "expected_refusals_without_overbooking": 0.0,
        "expected_refusals_with_overbooking": 0.0,
        "empty_rooms_without_overbooking": 0,
        "empty_rooms_with_overbooking": 0,
        "empty_rooms_avoided": 0,
        "gain_without_overbooking": 0.0,
        "gain_with_overbooking": 0.0,
    }
    for hotel_index, hotel in enumerate(hotels):
        hotel_rows = test.loc[test["hotel"].eq(hotel)]
        capacity = capacities[hotel]
        for night_index, night in enumerate(nights):
            active = hotel_rows.loc[
                hotel_rows["arrival"].le(night) & hotel_rows["departure"].gt(night)
            ]
            cancel_probabilities = active["cancel_probability"].to_numpy(dtype=float)
            extra_probability = (
                float(np.mean(cancel_probabilities)) if len(cancel_probabilities) else 0.0
            )
            result = calculate_overbooking(
                cancel_probabilities,
                capacity,
                risk_threshold=settings.risk_threshold,
                extra_cancel_probability=extra_probability,
                max_extra=settings.max_extra,
                room_revenue=settings.room_revenue,
                relocation_cost=settings.relocation_cost,
                n_simulations=BACKTEST_SIMULATIONS,
                seed=settings.random_seed + hotel_index * len(nights) + night_index,
            )
            actual_shows = actual_occupancy[(hotel, night)]
            without_refused = max(actual_shows - capacity, 0)
            without_empty = max(capacity - actual_shows, 0)
            without_gain = (
                settings.room_revenue * min(actual_shows, capacity)
                - settings.relocation_cost * without_refused
            )
            shows, with_refused, with_empty, with_gain = _simulate_observed_policy(
                actual_shows,
                result["recommended_extra"],
                extra_probability,
                capacity,
                settings.random_seed + 1_000_000 + hotel_index * len(nights) + night_index,
            )
            recommended = result["risk_table"][result["recommended_extra"]]
            row = {
                "hotel": hotel,
                "date": night.isoformat(),
                "capacity": capacity,
                "bookings": len(active),
                "actual_shows_without_overbooking": actual_shows,
                "recommended_extra": result["recommended_extra"],
                "predicted_refusal_risk": recommended["refusal_risk"],
                "expected_refused": recommended["expected_refused"],
                "observed_refused_with_overbooking": with_refused,
                "observed_shows_with_overbooking": shows,
                "empty_rooms_without_overbooking": without_empty,
                "empty_rooms_with_overbooking": with_empty,
                "empty_rooms_avoided": without_empty - with_empty,
                "gain_without_overbooking": without_gain,
                "gain_with_overbooking": with_gain,
            }
            nightly_results.append(row)
            totals["nights"] += 1
            totals["observed_refusals_without_overbooking"] += without_refused
            totals["observed_refusals_with_overbooking"] += with_refused
            totals["expected_refusals_without_overbooking"] += max(
                result["risk_table"][0]["expected_refused"], 0.0
            )
            totals["expected_refusals_with_overbooking"] += recommended["expected_refused"]
            totals["empty_rooms_without_overbooking"] += without_empty
            totals["empty_rooms_with_overbooking"] += with_empty
            totals["empty_rooms_avoided"] += without_empty - with_empty
            totals["gain_without_overbooking"] += without_gain
            totals["gain_with_overbooking"] += with_gain

    predicted_risk = float(
        np.mean([row["predicted_refusal_risk"] for row in nightly_results])
    )
    observed_risk = float(
        np.mean(
            [
                row["observed_refused_with_overbooking"] > 0
                for row in nightly_results
            ]
        )
    )
    result = {
        "assumptions": {
            "test_period": "2017-01-01 à 2017-08-31",
            "capacity": "90e percentile des présents réels par hôtel sur les nuits du test, arrondi à l'entier supérieur",
            "room_unit": "une réservation correspond à une chambre",
            "extra_booking_cancellations": "annulations des réservations supplémentaires simulées avec la probabilité moyenne du modèle de la nuit",
            "simulation_count_per_night": BACKTEST_SIMULATIONS,
            "risk_threshold": settings.risk_threshold,
            "room_revenue": settings.room_revenue,
            "relocation_cost": settings.relocation_cost,
        },
        "metrics": {
            **totals,
            "predicted_refusal_rate": predicted_risk,
            "observed_refusal_rate_with_overbooking": observed_risk,
            "risk_calibration_absolute_error": abs(predicted_risk - observed_risk),
        },
        "capacity_by_hotel": capacities,
        "nights": nightly_results,
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    json_path = REPORTS_DIR / "overbooking_backtest.json"
    markdown_path = REPORTS_DIR / "overbooking_backtest.md"
    json_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    metrics = result["metrics"]
    markdown_path.write_text(
        "\n".join(
            [
                "# Backtest overbooking — test 2017",
                "",
                "## Hypothèses",
                "",
                "- Capacité par hôtel : 90e percentile des présents réels par nuit en 2017 (janvier à août), arrondi à l'entier supérieur, car le jeu de données ne contient pas la capacité.",
                "- Une réservation représente une chambre ; les nuits sont comptées de l'arrivée incluse au départ exclu.",
                "- Les probabilités d'annulation sont celles du modèle final calibré, sans réentraînement ni modification du pipeline.",
                "- Les réservations supplémentaires hypothétiques sont annulées selon la probabilité moyenne prédite pour la nuit ; leurs présences ne sont donc pas des observations historiques.",
                f"- {BACKTEST_SIMULATIONS} simulations Monte-Carlo par nuit, seuil de risque {settings.risk_threshold:.1%}, revenu par chambre {settings.room_revenue:.2f}, coût de relogement {settings.relocation_cost:.2f}.",
                "",
                "## Résultats agrégés",
                "",
                "| Métrique | Sans overbooking | Avec recommandation |",
                "|---|---:|---:|",
                f"| Refus observés | {metrics['observed_refusals_without_overbooking']} | {metrics['observed_refusals_with_overbooking']} |",
                f"| Refus moyens prédits | {metrics['expected_refusals_without_overbooking']:.2f} | {metrics['expected_refusals_with_overbooking']:.2f} |",
                f"| Chambres vides | {metrics['empty_rooms_without_overbooking']} | {metrics['empty_rooms_with_overbooking']} |",
                f"| Gain total | {metrics['gain_without_overbooking']:.2f} | {metrics['gain_with_overbooking']:.2f} |",
                "",
                f"Chambres vides évitées : **{metrics['empty_rooms_avoided']}**.",
                f"Fiabilité du risque de refus : risque prédit moyen **{predicted_risk:.2%}**, fréquence observée avec les annulations hypothétiques simulées **{observed_risk:.2%}** (erreur absolue **{metrics['risk_calibration_absolute_error']:.2%}**).",
                "",
                "Le détail par hôtel et par nuit est disponible dans `overbooking_backtest.json`.",
                "",
            ]
        ),
        encoding="utf-8",
    )
    return result


def main() -> None:
    """Lance le backtest et indique les rapports créés."""
    result = run_backtest()
    print(
        f"Backtest terminé : {result['metrics']['nights']} nuits évaluées ; "
        f"rapports écrits dans {REPORTS_DIR}"
    )


if __name__ == "__main__":
    main()
