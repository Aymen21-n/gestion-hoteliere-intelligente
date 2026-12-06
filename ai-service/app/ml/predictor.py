"""Chargement unique du modèle et prédictions sans dépendance de persistance."""

import json
from pathlib import Path
from typing import Any

import joblib

from app.config import settings
from app.data.schema import ReservationFeatures, to_model_frame
from app.ml.explain import explain_reservation


class Predictor:
    """Expose l'inférence et les métadonnées du modèle entraîné."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        metrics_path: str | Path | None = None,
    ) -> None:
        self.model_path = Path(model_path) if model_path else settings.models_dir / "model.joblib"
        self.metrics_path = (
            Path(metrics_path)
            if metrics_path
            else Path(__file__).resolve().parents[2] / "reports" / "metrics_v4.json"
        )
        self.artifact: dict[str, Any] | None = None
        if self.model_path.is_file():
            self.artifact = joblib.load(self.model_path)

    @property
    def available(self) -> bool:
        """Indique si un artefact a été chargé."""
        return self.artifact is not None

    def predict(self, features: ReservationFeatures) -> dict[str, Any]:
        """Retourne la probabilité calibrée, les facteurs SHAP et la version."""
        if self.artifact is None:
            raise RuntimeError("Le modèle d'annulation n'est pas chargé.")
        frame = to_model_frame(features)
        kept_features = self.artifact["kept_features"]
        model_frame = frame[kept_features]
        raw_probability = self.artifact["pipeline"].predict_proba(model_frame)[:, 1]
        probability = float(
            self.artifact["calibrator"].predict_proba(raw_probability)[0, 1]
        )
        return {
            "cancellationProbability": min(1.0, max(0.0, probability)),
            "topFactors": explain_reservation(
                self.artifact["pipeline"], model_frame, kept_features, top_n=5
            ),
            "modelVersion": self.artifact["metadata"]["version"],
        }

    def info(self) -> dict[str, Any]:
        """Retourne la version et les métriques du jeu de test."""
        if self.artifact is None:
            return {"available": False}
        metadata = self.artifact["metadata"]
        with self.metrics_path.open(encoding="utf-8") as file:
            metrics_report = json.load(file)
        test_metrics = metrics_report["test"]["final"]
        dataset_sizes = metrics_report["datasetSizes"]
        total_rows = sum(
            dataset_sizes[split] for split in ("train", "validation", "test")
        )
        split = {
            name: {
                "rows": dataset_sizes[name],
                "percentage": round(dataset_sizes[name] / total_rows * 100, 2),
            }
            for name in ("train", "validation", "test")
        }
        return {
            "version": metadata["version"],
            "trainedAt": metrics_report["trainedAt"],
            "available": True,
            "metrics": {
                "aucRoc": test_metrics["aucRoc"],
                "aucPr": test_metrics["aucPr"],
                "f1": test_metrics["f1"],
                "brier": test_metrics["brier"],
                "split": split,
            },
        }
