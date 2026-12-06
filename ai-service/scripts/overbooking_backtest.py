"""Compare les stratégies d'overbooking sur le test chronologique v4."""

import argparse
import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.config import settings
from app.data.features import add_derived_features
from app.data.loader import load_raw
from app.data.split_v4 import split_v4
from app.overbooking.engine import calculate_overbooking

REPORTS_DIR = Path(__file__).resolve().parents[1] / "reports"
BACKTEST_SIMULATIONS = 1_000
FIRST_TEST_NIGHT = date(2017, 6, 2)
LAST_TEST_NIGHT = date(2017, 8, 31)
DEFAULT_FIXED_OVERBOOKING_RATE = 0.05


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
        arrival
        + timedelta(
            days=int(row.stays_in_weekend_nights + row.stays_in_week_nights)
        )
        for row, arrival in zip(frame.itertuples(), arrivals)
    ]
    return arrivals, departures


def _with_stay_dates(frame: pd.DataFrame) -> pd.DataFrame:
    """Ajoute les dates de séjour et les présences constatées."""
    result = frame.copy()
    result["arrival"], result["departure"] = _reservation_dates(result)
    result["actual_show"] = 1 - result["is_canceled"].astype(int)
    return result


def _simulate_observed_policy(
    actual_shows: int,
    extra_bookings: int,
    extra_cancel_probability: float,
    capacity: int,
    seed: int,
    room_revenue: float,
    relocation_cost: float,
) -> dict[str, int | float]:
    """Ajoute aux présences observées les présences simulées des réservations hypothétiques."""
    rng = np.random.default_rng(seed)
    extra_shows = int(
        np.sum(rng.random(extra_bookings) >= extra_cancel_probability)
    )
    shows = actual_shows + extra_shows
    refused_rooms = max(shows - capacity, 0)
    empty_rooms = max(capacity - shows, 0)
    net_gain = (
        room_revenue * min(shows, capacity) - relocation_cost * refused_rooms
    )
    return {
        "shows": shows,
        "refused_rooms": refused_rooms,
        "refusal_night": int(shows > capacity),
        "empty_rooms": empty_rooms,
        "net_gain": net_gain,
    }


def _markdown_report(report: dict[str, Any]) -> str:
    """Formate le tableau comparatif et trois lignes de conclusion."""
    metrics = report["metrics"]["strategies"]
    strategies = report["strategies"]
    capacity_sensitivity = report["capacity_sensitivity"]
    order = ("no_overbooking", "recommendation", "fixed_k")
    lines = [
        "# Backtest overbooking — test v4",
        "",
        f"Test chronologique : **{report['assumptions']['test_period']}**.",
        "",
        "## Hypothèses",
        "",
        "- Modèle v4 calibré chargé depuis `models/model.joblib` ; le split chronologique 70/15/15 est réutilisé depuis `app.data.split_v4`.",
        f"- Capacité retenue : {report['assumptions']['capacity']} ({report['assumptions']['capacity_reference_period']}).",
        "- La capacité reste une hypothèse : le dataset ne contient pas le nombre de chambres des hôtels.",
        "- Une réservation représente une chambre ; les nuits sont comptées de l'arrivée incluse au départ exclu.",
        "- Les présences des réservations supplémentaires sont simulées, avec la probabilité moyenne d'annulation prédite pour la nuit ; elles ne sont pas des observations historiques.",
        f"- Seuil de risque : {report['assumptions']['risk_threshold']:.1%} ; stratégie fixe : +{report['assumptions']['fixed_overbooking_rate']:.1%} de capacité, arrondi au supérieur ; revenu par chambre : {report['assumptions']['room_revenue']:.2f} ; coût de relogement : {report['assumptions']['relocation_cost']:.2f}.",
        f"- {report['assumptions']['simulation_count_per_night']} simulations Monte-Carlo par nuit pour la recommandation.",
        "",
        "## Comparatif",
        "",
        "| Stratégie | Refus (nuits > capacité) | Taux de refus | Chambres vides évitées | Chambres refusées | Gain net |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for key in order:
        strategy_metrics = metrics[key]
        lines.append(
            f"| {strategies[key]['label']} "
            f"| {strategy_metrics['refusal_nights']} "
            f"| {strategy_metrics['refusal_rate']:.2%} "
            f"| {strategy_metrics['empty_rooms_avoided']} "
            f"| {strategy_metrics['refused_rooms']} "
            f"| {strategy_metrics['net_gain']:.2f} |"
        )

    lines.extend(
        [
            "",
            "## Sensibilité à la capacité",
            "",
            "Capacités calculées par hôtel sur train + validation ; les percentiles sont arrondis à l'entier supérieur.",
            "",
            "| Niveau de capacité | Stratégie | Refus (nuits > capacité) | Taux de refus | Chambres refusées | Chambres vides évitées | Gain net |",
            "|---|---|---:|---:|---:|---:|---:|",
        ]
    )
    baseline_rates = []
    for level in capacity_sensitivity:
        level_metrics = level["metrics"]["strategies"]
        baseline_rates.append(
            f"{level['label']} : "
            f"{level_metrics['no_overbooking']['refusal_rate']:.2%}"
        )
        for key in order:
            strategy_metrics = level_metrics[key]
            lines.append(
                f"| {level['label']} "
                f"| {strategies[key]['label']} "
                f"| {strategy_metrics['refusal_nights']} "
                f"| {strategy_metrics['refusal_rate']:.2%} "
                f"| {strategy_metrics['refused_rooms']} "
                f"| {strategy_metrics['empty_rooms_avoided']} "
                f"| {strategy_metrics['net_gain']:.2f} |"
            )
    lines.extend(
        [
            "",
            "Taux de refus sans overbooking par niveau : "
            + " ; ".join(baseline_rates)
            + ".",
        ]
    )

    baseline = metrics["no_overbooking"]
    recommendation = metrics["recommendation"]
    fixed = metrics["fixed_k"]
    best_gain_key = max(order, key=lambda key: metrics[key]["net_gain"])
    best_gain_label = strategies[best_gain_key]["label"]
    lines.extend(
        [
            "",
            "## Conclusion",
            "",
            f"- La recommandation évite {recommendation['empty_rooms_avoided']} chambres vides par rapport au sans-overbooking ; le k fixe en évite {fixed['empty_rooms_avoided']}.",
            f"- Les nuits avec refus et leurs taux sont : sans-overbooking {baseline['refusal_nights']} ({baseline['refusal_rate']:.2%}), recommandation {recommendation['refusal_nights']} ({recommendation['refusal_rate']:.2%}), k fixe {fixed['refusal_nights']} ({fixed['refusal_rate']:.2%}).",
            f"- Le meilleur gain net observé est celui de « {best_gain_label} » ({metrics[best_gain_key]['net_gain']:.2f}) ; gains des trois stratégies : {baseline['net_gain']:.2f}, {recommendation['net_gain']:.2f} et {fixed['net_gain']:.2f}.",
            "",
            "Le détail par hôtel et par nuit est disponible dans `overbooking_backtest_v4.json`.",
            "",
        ]
    )
    return "\n".join(lines)


def run_backtest(
    risk_threshold: float | None = None,
    relocation_cost: float | None = None,
    fixed_overbooking_rate: float = DEFAULT_FIXED_OVERBOOKING_RATE,
    capacity: int | None = None,
) -> dict[str, Any]:
    """Évalue les trois stratégies v4 et écrit les rapports JSON et Markdown."""
    threshold = settings.risk_threshold if risk_threshold is None else risk_threshold
    relocation = (
        settings.relocation_cost if relocation_cost is None else relocation_cost
    )
    if not 0 < threshold < 1:
        raise ValueError("Le seuil de risque doit être compris entre 0 et 1.")
    if relocation < 0:
        raise ValueError("Le coût de relogement doit être positif ou nul.")
    if fixed_overbooking_rate < 0:
        raise ValueError("Le taux d'overbooking fixe doit être positif ou nul.")
    if capacity is not None and capacity <= 0:
        raise ValueError("La capacité doit être un entier strictement positif.")

    model_path = settings.models_dir / "model.joblib"
    if not model_path.is_file():
        raise FileNotFoundError(f"Modèle final introuvable : {model_path}")
    artifact = joblib.load(model_path)

    train, validation, test, split_summary = split_v4(load_raw(settings.data_path))
    test_start = split_summary.test.arrival_date_start.date()
    test_end = split_summary.test.arrival_date_end.date()
    if (test_start, test_end) != (FIRST_TEST_NIGHT, LAST_TEST_NIGHT):
        raise ValueError(
            "Le split v4 ne correspond pas à la période de test attendue "
            f"({FIRST_TEST_NIGHT}–{LAST_TEST_NIGHT}) : {test_start}–{test_end}."
        )

    reference = _with_stay_dates(pd.concat([train, validation], ignore_index=True))
    featured_test = add_derived_features(test)
    kept_features = artifact["kept_features"]
    raw_probabilities = artifact["pipeline"].predict_proba(
        featured_test[kept_features]
    )[:, 1]
    probabilities = artifact["calibrator"].predict_proba(raw_probabilities)[:, 1]
    test_with_dates = _with_stay_dates(test)
    test_with_dates["cancel_probability"] = np.clip(probabilities, 0.0, 1.0)

    hotels = sorted(test_with_dates["hotel"].unique().tolist())
    nights = _nights_between(FIRST_TEST_NIGHT, LAST_TEST_NIGHT + timedelta(days=1))
    reference_start = min(reference["arrival"])
    reference_end = max(reference["departure"])
    reference_nights = _nights_between(reference_start, reference_end)
    if not reference_nights:
        raise ValueError("Train + validation ne contiennent aucune nuit de séjour.")

    capacities_by_level: dict[str, dict[str, int]] = {
        "p90": {},
        "p95": {},
        "p99": {},
        "max": {},
    }
    for hotel in hotels:
        hotel_reference = reference.loc[reference["hotel"].eq(hotel)]
        counts = [
            int(
                hotel_reference.loc[
                    hotel_reference["arrival"].le(night)
                    & hotel_reference["departure"].gt(night),
                    "actual_show",
                ].sum()
            )
            for night in reference_nights
        ]
        if hotel_reference.empty:
            raise ValueError(
                f"Aucune réservation train + validation pour l'hôtel {hotel!r}."
            )
        for level, percentile in (("p90", 0.90), ("p95", 0.95), ("p99", 0.99)):
            capacities_by_level[level][hotel] = math.ceil(
                float(np.quantile(counts, percentile))
            )
        capacities_by_level["max"][hotel] = max(counts)

    capacities = (
        {hotel: capacity for hotel in hotels}
        if capacity is not None
        else capacities_by_level["max"]
    )

    strategy_labels = {
        "no_overbooking": "Sans overbooking",
        "recommendation": "Recommandation du moteur",
        "fixed_k": f"k fixe (+{fixed_overbooking_rate:.0%})",
    }
    strategy_totals: dict[str, dict[str, int | float]] = {
        key: {
            "refusal_nights": 0,
            "refused_rooms": 0,
            "empty_rooms": 0,
            "net_gain": 0.0,
        }
        for key in strategy_labels
    }
    sensitivity_totals = {
        level: {
            key: {
                "refusal_nights": 0,
                "refused_rooms": 0,
                "empty_rooms": 0,
                "net_gain": 0.0,
            }
            for key in strategy_labels
        }
        for level in capacities_by_level
    }
    nightly_results = []

    for hotel_index, hotel in enumerate(hotels):
        hotel_rows = test_with_dates.loc[test_with_dates["hotel"].eq(hotel)]
        for night_index, night in enumerate(nights):
            active = hotel_rows.loc[
                hotel_rows["arrival"].le(night) & hotel_rows["departure"].gt(night)
            ]
            cancel_probabilities = active["cancel_probability"].to_numpy(dtype=float)
            extra_probability = (
                float(np.mean(cancel_probabilities))
                if len(cancel_probabilities)
                else 0.0
            )
            seed = settings.random_seed + hotel_index * len(nights) + night_index
            actual_shows = int(active["actual_show"].sum())
            row_strategies = None
            recommended_extra_for_row = None
            fixed_extra_for_row = None
            risk_for_row = None
            evaluation_capacities = {
                **capacities_by_level,
                "selected": capacities,
            }
            for level, level_capacities in evaluation_capacities.items():
                level_capacity = level_capacities[hotel]
                recommendation_result = calculate_overbooking(
                    cancel_probabilities,
                    level_capacity,
                    risk_threshold=threshold,
                    extra_cancel_probability=extra_probability,
                    max_extra=settings.max_extra,
                    room_revenue=settings.room_revenue,
                    relocation_cost=relocation,
                    n_simulations=BACKTEST_SIMULATIONS,
                    seed=seed,
                )
                recommended_extra = recommendation_result["recommended_extra"]
                fixed_extra = math.ceil(level_capacity * fixed_overbooking_rate)
                outcomes = {
                    "no_overbooking": _simulate_observed_policy(
                        actual_shows,
                        0,
                        extra_probability,
                        level_capacity,
                        seed,
                        settings.room_revenue,
                        relocation,
                    ),
                    "recommendation": _simulate_observed_policy(
                        actual_shows,
                        recommended_extra,
                        extra_probability,
                        level_capacity,
                        seed + 1_000_000,
                        settings.room_revenue,
                        relocation,
                    ),
                    "fixed_k": _simulate_observed_policy(
                        actual_shows,
                        fixed_extra,
                        extra_probability,
                        level_capacity,
                        seed + 2_000_000,
                        settings.room_revenue,
                        relocation,
                    ),
                }
                recommended_row = recommendation_result["risk_table"][
                    recommended_extra
                ]
                if level in sensitivity_totals:
                    totals_for_level = sensitivity_totals[level]
                    for key, outcome in outcomes.items():
                        totals = totals_for_level[key]
                        totals["refusal_nights"] += int(outcome["refusal_night"])
                        totals["refused_rooms"] += int(outcome["refused_rooms"])
                        totals["empty_rooms"] += int(outcome["empty_rooms"])
                        totals["net_gain"] += float(outcome["net_gain"])
                if level == "selected":
                    recommended_extra_for_row = recommended_extra
                    fixed_extra_for_row = fixed_extra
                    risk_for_row = recommended_row["refusal_risk"]
                    row_strategies = outcomes
                    for key, outcome in outcomes.items():
                        totals = strategy_totals[key]
                        totals["refusal_nights"] += int(outcome["refusal_night"])
                        totals["refused_rooms"] += int(outcome["refused_rooms"])
                        totals["empty_rooms"] += int(outcome["empty_rooms"])
                        totals["net_gain"] += float(outcome["net_gain"])

            if row_strategies is None:
                raise RuntimeError("Les résultats de capacité sélectionnée manquent.")
            nightly_results.append(
                {
                    "hotel": hotel,
                    "date": night.isoformat(),
                    "capacity": capacities[hotel],
                    "bookings": len(active),
                    "actual_shows_without_overbooking": actual_shows,
                    "recommended_extra": recommended_extra_for_row,
                    "fixed_extra": fixed_extra_for_row,
                    "predicted_refusal_risk_at_recommendation": risk_for_row,
                    "strategies": row_strategies,
                }
            )

    total_nights = len(hotels) * len(nights)
    baseline_empty = int(strategy_totals["no_overbooking"]["empty_rooms"])
    strategy_metrics = {}
    for key, totals in strategy_totals.items():
        strategy_metrics[key] = {
            **totals,
            "refusal_rate": (
                float(totals["refusal_nights"]) / total_nights if total_nights else 0.0
            ),
            "empty_rooms_avoided": baseline_empty - int(totals["empty_rooms"]),
        }

    def metrics_for_totals(
        totals_by_strategy: dict[str, dict[str, int | float]],
    ) -> dict[str, dict[str, int | float]]:
        baseline_empty_rooms = int(totals_by_strategy["no_overbooking"]["empty_rooms"])
        return {
            key: {
                **totals,
                "refusal_rate": (
                    float(totals["refusal_nights"]) / total_nights
                    if total_nights
                    else 0.0
                ),
                "empty_rooms_avoided": baseline_empty_rooms
                - int(totals["empty_rooms"]),
            }
            for key, totals in totals_by_strategy.items()
        }

    capacity_sensitivity = []
    for level, level_capacities in capacities_by_level.items():
        capacity_sensitivity.append(
            {
                "level": level,
                "label": level.upper() if level != "max" else "max",
                "capacity_by_hotel": level_capacities,
                "metrics": {
                    "strategies": metrics_for_totals(sensitivity_totals[level])
                },
            }
        )
    result = {
        "assumptions": {
            "test_period": f"{FIRST_TEST_NIGHT.isoformat()} à {LAST_TEST_NIGHT.isoformat()}",
            "split": "split_v4 chronologique 70/15/15 par date d'arrivée",
            "model": "models/model.joblib (pipeline v4 et calibrateur chargés, sans réentraînement)",
            "capacity": (
                (
                    f"{capacity} chambre(s) par hôtel (paramètre --capacity)"
                    if capacity is not None
                    else "maximum des présents réels par hôtel et par nuit sur "
                    "train + validation"
                )
            ),
            "capacity_reference_period": (
                f"{reference_start.isoformat()} à "
                f"{(reference_end - timedelta(days=1)).isoformat()}"
            ),
            "room_unit": "une réservation correspond à une chambre",
            "extra_booking_cancellations": (
                "présences simulées selon la probabilité moyenne d'annulation "
                "prédite pour la nuit"
            ),
            "simulation_count_per_night": BACKTEST_SIMULATIONS,
            "risk_threshold": threshold,
            "fixed_overbooking_rate": fixed_overbooking_rate,
            "capacity_override": capacity,
            "room_revenue": settings.room_revenue,
            "relocation_cost": relocation,
        },
        "strategies": {
            key: {"label": label} for key, label in strategy_labels.items()
        },
        "metrics": {
            "nights_per_hotel": len(nights),
            "hotels": len(hotels),
            "nights_evaluated": total_nights,
            "strategies": strategy_metrics,
        },
        "capacity_sensitivity": capacity_sensitivity,
        "capacity_by_hotel": capacities,
        "nights": nightly_results,
    }

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    json_path = REPORTS_DIR / "overbooking_backtest_v4.json"
    markdown_path = REPORTS_DIR / "overbooking_backtest_v4.md"
    json_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    markdown_path.write_text(_markdown_report(result), encoding="utf-8")
    return result


def main() -> None:
    """Lance le backtest avec des paramètres configurables."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--risk-threshold",
        type=float,
        default=settings.risk_threshold,
        help="seuil maximal de risque de refus pour le moteur (défaut : 5 %)",
    )
    parser.add_argument(
        "--relocation-cost",
        type=float,
        default=settings.relocation_cost,
        help="coût par chambre relogée (défaut : configuration du service)",
    )
    parser.add_argument(
        "--fixed-overbooking-rate",
        type=float,
        default=DEFAULT_FIXED_OVERBOOKING_RATE,
        help="taux de capacité ajouté par la stratégie k fixe (défaut : 5 %)",
    )
    parser.add_argument(
        "--capacity",
        type=int,
        default=None,
        help="capacité fixe par hôtel (défaut : maximum observé sur train + validation)",
    )
    args = parser.parse_args()
    result = run_backtest(
        risk_threshold=args.risk_threshold,
        relocation_cost=args.relocation_cost,
        fixed_overbooking_rate=args.fixed_overbooking_rate,
        capacity=args.capacity,
    )
    print(
        f"Backtest terminé : {result['metrics']['nights_evaluated']} couples "
        f"hôtel-nuit évalués ; rapports v4 écrits dans {REPORTS_DIR}"
    )


if __name__ == "__main__":
    main()
