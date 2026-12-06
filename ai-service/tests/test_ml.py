"""Tests synthétiques du modèle, de ses explications et de l'API."""

import json
from datetime import date

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from lightgbm import LGBMClassifier

from app.data.features import ABLATION_CANDIDATES, EXPLANATORY_FEATURES
from app.data.schema import ReservationFeatures
from app.main import app
from app.ml.explain import aggregate_shap_values, explain_reservation
from app.ml.predictor import Predictor
from app.ml.train import (
    ProbabilityCalibrator,
    _fit_validation_calibration,
    _leakage_table,
    build_pipeline,
)
from app.ml.validation import arrival_dates, temporal_folds

MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def synthetic_frame(rows_per_month: int = 8) -> tuple[pd.DataFrame, pd.Series]:
    """Construit des lignes cohérentes sans utiliser le fichier réel."""
    generator = np.random.default_rng(42)
    rows = []
    labels = []
    periods = [(2015, month) for month in range(7, 13)]
    periods += [(2016, month) for month in range(1, 13)]
    for year, month in periods:
        for _ in range(rows_per_month):
            lead_time = int(generator.integers(0, 300))
            deposit = generator.choice(["No Deposit", "Non Refund", "Refundable"])
            segment = generator.choice(["Online TA", "Direct", "Groups", "Corporate"])
            special_requests = int(generator.integers(0, 4))
            row = {
                "hotel": generator.choice(["City Hotel", "Resort Hotel"]),
                "lead_time": lead_time,
                "arrival_date_month": MONTHS[month - 1],
                "stays_in_weekend_nights": int(generator.integers(0, 3)),
                "stays_in_week_nights": int(generator.integers(1, 6)),
                "adults": int(generator.integers(1, 4)),
                "children": int(generator.integers(0, 3)),
                "babies": int(generator.integers(0, 2)),
                "meal": generator.choice(["BB", "HB", "SC"]),
                "country": generator.choice(["PRT", "ESP", "FRA", "inconnu"]),
                "market_segment": segment,
                "distribution_channel": generator.choice(["TA/TO", "Direct", "Corporate"]),
                "is_repeated_guest": int(generator.integers(0, 2)),
                "previous_cancellations": int(generator.integers(0, 4)),
                "previous_bookings_not_canceled": int(generator.integers(0, 6)),
                "reserved_room_type": generator.choice(["A", "B", "C"]),
                "booking_changes": int(generator.integers(0, 4)),
                "deposit_type": deposit,
                "has_company": int(generator.integers(0, 2)),
                "customer_type": generator.choice(["Transient", "Transient-Party", "Contract"]),
                "adr": float(generator.uniform(20, 250)),
                "required_car_parking_spaces": int(generator.integers(0, 2)),
                "total_of_special_requests": special_requests,
                "arrival_date_year": year,
                "arrival_date_day_of_month": int(generator.integers(1, 29)),
            }
            logit = -1.2 + lead_time / 100 + (deposit == "Non Refund") * 1.0
            logit -= special_requests * 0.55
            probability = 1 / (1 + np.exp(-logit))
            labels.append(int(generator.random() < probability))
            rows.append(row)
    return pd.DataFrame(rows), pd.Series(labels, name="is_canceled")


def test_temporal_folds_expand_without_future_periods() -> None:
    """Les quatre folds expansifs gardent les dates entières dans l'ordre."""
    frame, _ = synthetic_frame()
    folds = temporal_folds(frame)
    dates = arrival_dates(frame).to_numpy()
    assert len(folds) == 4
    for fit, validate in folds:
        assert dates[fit].max() < dates[validate].min()
        assert set(dates[fit]).isdisjoint(set(dates[validate]))


def test_full_pipeline_predicts_probabilities_and_handles_unseen_category() -> None:
    """Le pipeline complet fonctionne sur une catégorie inconnue à l'inférence."""
    frame, target = synthetic_frame(rows_per_month=10)
    assert len(EXPLANATORY_FEATURES) == 22
    assert "required_car_parking_spaces" not in EXPLANATORY_FEATURES
    X = frame[EXPLANATORY_FEATURES]
    pipeline = build_pipeline(
        LGBMClassifier(n_estimators=8, max_depth=3, random_state=42, n_jobs=1)
    )
    pipeline.fit(X, target)
    probabilities = pipeline.predict_proba(X.iloc[:5])[:, 1]
    assert np.all((probabilities >= 0) & (probabilities <= 1))
    unseen = X.iloc[[0]].copy()
    unseen["market_segment"] = "Catégorie jamais observée"
    transformed = pipeline.named_steps["preprocessor"].transform(unseen)
    assert transformed.shape[1] == pipeline.named_steps["preprocessor"].transform(X.iloc[:1]).shape[1]
    assert 0 <= pipeline.predict_proba(unseen)[0, 1] <= 1


def test_leakage_table_counts_groups_and_clips_at_three() -> None:
    """Le rapport regroupe les variables et borne les deux comptes à trois."""
    frame = pd.DataFrame(
        {
            "required_car_parking_spaces": [0, 1, 2, 0],
            "total_of_special_requests": [0, 1, 4, 0],
            "booking_changes": [0, 2, 5, 0],
            "is_canceled": [1, 0, 0, 1],
        }
    )
    result = _leakage_table(frame)

    assert ABLATION_CANDIDATES == ["booking_changes"]
    assert result["required_car_parking_spaces"]["0"] == {
        "rows": 2,
        "cancellationRate": 1.0,
    }
    assert result["required_car_parking_spaces"][">0"] == {
        "rows": 2,
        "cancellationRate": 0.0,
    }
    assert result["total_of_special_requests"]["3+"]["rows"] == 1
    assert result["booking_changes"]["3+"]["rows"] == 1


def test_isotonic_calibration_fits_on_validation_rows() -> None:
    """Le calibrateur isotone est ajusté uniquement sur les probabilités validation."""
    raw_validation = np.linspace(0.05, 0.95, 30)
    validation_target = pd.Series((raw_validation > 0.5).astype(int))

    calibrator, threshold, calibrated_validation = _fit_validation_calibration(
        validation_target, raw_validation
    )

    assert calibrator.method == "isotonic"
    assert calibrator.n_training_rows_ == len(validation_target)
    assert len(calibrated_validation) == len(validation_target)
    assert np.isfinite(calibrated_validation).all()
    assert 0 <= threshold <= 1


def test_isotonic_probability_calibration_is_monotone() -> None:
    """Le calibrateur isotone ne renverse pas l'ordre des scores bruts."""
    raw = np.linspace(0.05, 0.95, 30)
    target = pd.Series((raw > 0.5).astype(int))
    calibrator = ProbabilityCalibrator("isotonic").fit(raw, target)
    calibrated = calibrator.predict_proba(raw)[:, 1]
    assert np.all(np.diff(calibrated) >= -1e-12)


def test_shap_aggregation_uses_original_features_and_matching_sign() -> None:
    """Les facteurs SHAP sont agrégés et leur direction suit le signe."""
    values = np.array([[0.3, -0.1, -0.4]])
    aggregated = aggregate_shap_values(
        values,
        [
            "categorical__market_segment_Online TA",
            "categorical__market_segment_Direct",
            "numeric__lead_time",
        ],
        ["market_segment", "lead_time"],
    )
    assert aggregated == [
        {"feature": "lead_time", "impact": -0.4},
        {"feature": "market_segment", "impact": pytest.approx(0.2)},
    ]

    frame, target = synthetic_frame(rows_per_month=10)
    X = frame[EXPLANATORY_FEATURES]
    pipeline = build_pipeline(
        LGBMClassifier(n_estimators=8, max_depth=3, random_state=42, n_jobs=1)
    )
    pipeline.fit(X, target)
    factors = explain_reservation(pipeline, X.iloc[[0]], EXPLANATORY_FEATURES)
    assert len(factors) <= 5
    assert all(factor["feature"] in EXPLANATORY_FEATURES for factor in factors)
    assert all("_" not in factor["feature"] or factor["feature"] in EXPLANATORY_FEATURES for factor in factors)
    assert all(
        factor["direction"]
        == ("INCREASES_RISK" if factor["impact"] >= 0 else "DECREASES_RISK")
        for factor in factors
    )


def _reservation_payload() -> dict:
    """Retourne un corps JSON valide pour le contrat de réservation."""
    return ReservationFeatures(
        lead_time_days=240,
        check_in_date=date(2017, 6, 15),
        check_out_date=date(2017, 6, 18),
        adults=2,
        children=0,
        babies=0,
        meal_plan="BB",
        deposit_type="NON_REFUND",
        market_segment="ONLINE_TA",
        distribution_channel="TA_TO",
        customer_type="TRANSIENT",
        room_type_code="A",
        nightly_rate=125.5,
        special_requests=0,
        parking_spaces=0,
        booking_changes=0,
        is_repeated_guest=False,
        previous_cancellations=0,
        previous_bookings_not_canceled=0,
        country="FRA",
    ).model_dump(mode="json")


def test_api_unavailable_and_loaded_model_info_and_prediction(tmp_path, monkeypatch) -> None:
    """L'API répond 503 sans modèle puis prédit avec un petit artefact chargé."""
    class UnavailablePredictor:
        available = False

        def info(self):
            return {"available": False}

    monkeypatch.setattr("app.main.Predictor", lambda: UnavailablePredictor())
    with TestClient(app) as client:
        assert client.get("/model/info").json() == {"available": False}
        assert client.post("/predict", json=_reservation_payload()).status_code == 503

    frame, target = synthetic_frame(rows_per_month=10)
    X = frame[EXPLANATORY_FEATURES]
    pipeline = build_pipeline(
        LGBMClassifier(n_estimators=8, max_depth=3, random_state=42, n_jobs=1)
    )
    pipeline.fit(X.iloc[:120], target.iloc[:120])
    calibration_raw = pipeline.predict_proba(X.iloc[120:])[:, 1]
    calibrator = ProbabilityCalibrator("isotonic").fit(
        calibration_raw, target.iloc[120:]
    )
    artifact_path = tmp_path / "model.joblib"
    metrics_path = tmp_path / "metrics_v4.json"
    metrics_path.write_text(
        json.dumps(
            {
                "trainedAt": "2026-01-02T00:00:00+00:00",
                "datasetSizes": {"train": 70, "validation": 15, "test": 15},
                "test": {
                    "final": {
                        "aucRoc": 0.81,
                        "aucPr": 0.72,
                        "f1": 0.61,
                        "brier": 0.19,
                    }
                },
            }
        ),
        encoding="utf-8",
    )
    joblib.dump(
        {
            "pipeline": pipeline,
            "calibrator": calibrator,
            "kept_features": EXPLANATORY_FEATURES,
            "threshold": 0.5,
            "metadata": {
                "version": "v1-test",
                "trained_at": "2026-01-01T00:00:00+00:00",
                "metrics": {"aucRoc": 0.8, "aucPr": 0.7, "f1": 0.6, "brier": 0.2},
            },
        },
        artifact_path,
    )
    loaded_predictor = Predictor(artifact_path, metrics_path)
    monkeypatch.setattr("app.main.Predictor", lambda: loaded_predictor)
    with TestClient(app) as client:
        response = client.post("/predict", json=_reservation_payload())
        assert response.status_code == 200
        prediction = response.json()
        assert 0 <= prediction["cancellationProbability"] <= 1
        assert len(prediction["topFactors"]) <= 5
        assert prediction["modelVersion"] == "v1-test"
        assert client.get("/health").json() == {"status": "ok", "modelLoaded": True}
        info = client.get("/model/info").json()
        assert info == {
            "version": "v1-test",
            "trainedAt": "2026-01-02T00:00:00+00:00",
            "available": True,
            "metrics": {
                "aucRoc": 0.81,
                "aucPr": 0.72,
                "f1": 0.61,
                "brier": 0.19,
                "split": {
                    "train": {"rows": 70, "percentage": 70.0},
                    "validation": {"rows": 15, "percentage": 15.0},
                    "test": {"rows": 15, "percentage": 15.0},
                },
            },
        }
