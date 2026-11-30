"""Tests synthétiques du modèle, de ses explications et de l'API."""

from datetime import date

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from lightgbm import LGBMClassifier
from sklearn.linear_model import LogisticRegression

from app.data.features import ABLATION_CANDIDATES, EXPLANATORY_FEATURES
from app.data.schema import ReservationFeatures
from app.main import app
from app.ml.explain import aggregate_shap_values, explain_reservation
from app.ml.predictor import Predictor
from app.ml.train import (
    ProbabilityCalibrator,
    _fit_oof_calibration,
    _leakage_table,
    _oof_probabilities,
    build_pipeline,
)
from app.ml.validation import period_index, temporal_folds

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
            }
            logit = -1.2 + lead_time / 100 + (deposit == "Non Refund") * 1.0
            logit -= special_requests * 0.55
            probability = 1 / (1 + np.exp(-logit))
            labels.append(int(generator.random() < probability))
            rows.append(row)
    return pd.DataFrame(rows), pd.Series(labels, name="is_canceled")


def test_temporal_folds_expand_without_future_periods() -> None:
    """Chaque validation est strictement postérieure à sa fenêtre d'ajustement."""
    frame, _ = synthetic_frame()
    folds = temporal_folds(frame)
    periods = period_index(frame).to_numpy()
    expected_validation = [
        (2016 * 12 + 1, 2016 * 12 + 4),
        (2016 * 12 + 4, 2016 * 12 + 7),
        (2016 * 12 + 7, 2016 * 12 + 10),
        (2016 * 12 + 10, 2017 * 12 + 1),
    ]
    assert len(folds) == 4
    for (fit, validate), (start, end) in zip(folds, expected_validation):
        assert periods[fit].max() < periods[validate].min()
        assert np.all(periods[validate] >= start)
        assert np.all(periods[validate] < end)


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


def test_oof_calibration_uses_temporal_holdout_then_refits_all_oof_rows() -> None:
    """Les méthodes sont comparées sur le dernier bloc avant le réajustement OOF."""
    frame, target = synthetic_frame(rows_per_month=8)
    folds = temporal_folds(frame)
    features = ["lead_time"]
    raw_oof, oof_indices = _oof_probabilities(
        LogisticRegression(max_iter=1000, random_state=42),
        frame[features],
        target,
        folds,
        features,
    )

    calibrator, comparison, threshold, calibrated_oof = _fit_oof_calibration(
        target, raw_oof, oof_indices, folds
    )

    assert len(oof_indices) == 12 * 8
    assert calibrator.n_training_rows_ == len(oof_indices)
    assert calibrator.method == min(comparison, key=lambda method: comparison[method]["brier"])
    assert comparison[calibrator.method]["fitRows"] == 9 * 8
    assert comparison[calibrator.method]["validationRows"] == 3 * 8
    assert len(calibrated_oof) == len(oof_indices)
    assert np.isfinite(calibrated_oof).all()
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
    calibrator = ProbabilityCalibrator("sigmoid").fit(
        calibration_raw, target.iloc[120:]
    )
    artifact_path = tmp_path / "model.joblib"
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
    loaded_predictor = Predictor(artifact_path)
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
            "trainedAt": "2026-01-01T00:00:00+00:00",
            "available": True,
            "metrics": {"aucRoc": 0.8, "aucPr": 0.7, "f1": 0.6, "brier": 0.2},
        }
