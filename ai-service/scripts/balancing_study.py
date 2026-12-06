"""Compare les stratégies de rééquilibrage selon le protocole temporel v4."""

import json
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.model_selection import cross_val_score

from app.config import settings
from app.data.features import EXPLANATORY_FEATURES, add_derived_features
from app.data.loader import load_raw
from app.data.split_v4 import split_v4
from app.ml.balancing import build_pipeline
from app.ml.train import (
    _evaluation_metrics,
    _fit_validation_calibration,
)
from app.ml.validation import temporal_folds

REPORT_PATH = Path(__file__).resolve().parents[1] / "reports" / "balancing_v4.json"
MARKDOWN_REPORT_PATH = (
    Path(__file__).resolve().parents[1] / "reports" / "balancing_v4.md"
)
VARIANTS = ("none", "class_weight", "undersample", "smote")


def _evaluate_split(
    y_true: Any,
    probabilities: np.ndarray,
    threshold: float,
) -> dict[str, Any]:
    """Ajoute la moyenne prédite et la fréquence observée aux métriques usuelles."""
    metrics = _evaluation_metrics(y_true, probabilities, threshold)
    observed_rate = float(y_true.mean())
    mean_probability = float(np.mean(probabilities))
    metrics["meanProbability"] = mean_probability
    metrics["observedRate"] = observed_rate
    metrics["meanProbabilityMinusObservedRate"] = mean_probability - observed_rate
    return metrics


def _markdown_report(report: dict[str, Any]) -> str:
    """Formate les métriques de validation et de test en tableau comparatif."""
    lines = [
        "# Étude de rééquilibrage — protocole v4",
        "",
        "Les métriques de classification utilisent le seuil F1 choisi sur la validation. "
        "La probabilité moyenne et le taux observé sont exprimés en pourcentage.",
        "",
        "| Variante | Validation AUC-ROC | Validation AUC-PR | Validation rappel | Validation précision | Validation F1 | Validation Brier | Validation prob. moyenne / taux observé | Test AUC-ROC | Test AUC-PR | Test rappel | Test précision | Test F1 | Test Brier | Test prob. moyenne / taux observé |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]

    for variant, result in report["variants"].items():
        validation = result["validation"]
        test = result["test"]
        lines.append(
            f"| {variant} "
            f"| {validation['aucRoc']:.4f} "
            f"| {validation['aucPr']:.4f} "
            f"| {validation['recall']:.4f} "
            f"| {validation['precision']:.4f} "
            f"| {validation['f1']:.4f} "
            f"| {validation['brier']:.4f} "
            f"| {validation['meanProbability']:.2%} / "
            f"{validation['observedRate']:.2%} "
            f"| {test['aucRoc']:.4f} "
            f"| {test['aucPr']:.4f} "
            f"| {test['recall']:.4f} "
            f"| {test['precision']:.4f} "
            f"| {test['f1']:.4f} "
            f"| {test['brier']:.4f} "
            f"| {test['meanProbability']:.2%} / "
            f"{test['observedRate']:.2%} |"
        )

    def best_variant(split: str, metric: str, *, maximize: bool) -> str:
        variants = report["variants"]
        return (
            max(variants, key=lambda variant: variants[variant][split][metric])
            if maximize
            else min(variants, key=lambda variant: variants[variant][split][metric])
        )

    winners = []
    for split in ("validation", "test"):
        auc_pr_best = best_variant(split, "aucPr", maximize=True)
        brier_best = best_variant(split, "brier", maximize=False)
        if auc_pr_best == brier_best:
            outcome = f"**{auc_pr_best}** sur les deux critères"
        else:
            outcome = (
                f"aucune variante sur les deux critères "
                f"(AUC-PR : **{auc_pr_best}** ; Brier : **{brier_best}**)"
            )
        winners.append(f"{split} : {outcome}")
    lines.extend(
        [
            "",
            "**Meilleure sur AUC-PR (maximum) et Brier (minimum)** — "
            + "; ".join(winners)
            + ".",
        ]
    )

    return "\n".join(lines) + "\n"


def run_study() -> dict[str, Any]:
    """Évalue les variantes et écrit le rapport sans toucher au modèle de production."""
    train, validation, test, split_summary = split_v4(load_raw(settings.data_path))
    features = list(EXPLANATORY_FEATURES)

    X_train = add_derived_features(train)[features].copy()
    y_train = train["is_canceled"].copy()
    X_validation = add_derived_features(validation)[features].copy()
    y_validation = validation["is_canceled"].copy()
    X_test = add_derived_features(test)[features].copy()
    y_test = test["is_canceled"].copy()
    folds = temporal_folds(train)
    if len(folds) != 4:
        raise ValueError(f"Quatre folds temporels sont requis; {len(folds)} obtenus.")

    results: dict[str, Any] = {}
    for variant in VARIANTS:
        pipeline = build_pipeline(variant)
        fold_aucs = cross_val_score(
            pipeline,
            X_train,
            y_train,
            cv=folds,
            scoring="roc_auc",
            n_jobs=1,
            error_score="raise",
        )

        pipeline.fit(X_train, y_train)
        raw_validation = pipeline.predict_proba(X_validation)[:, 1]
        calibrator, threshold, calibrated_validation = _fit_validation_calibration(
            y_validation, raw_validation
        )
        raw_test = pipeline.predict_proba(X_test)[:, 1]
        calibrated_test = calibrator.predict_proba(raw_test)[:, 1]

        results[variant] = {
            "cvTrain": {
                "foldAucRoc": [float(score) for score in fold_aucs],
                "meanAucRoc": float(np.mean(fold_aucs)),
                "folds": len(fold_aucs),
            },
            "calibration": {
                "method": "isotonic",
                "trainingRows": calibrator.n_training_rows_,
                "f1Threshold": threshold,
            },
            "validation": _evaluate_split(
                y_validation, calibrated_validation, threshold
            ),
            "test": _evaluate_split(y_test, calibrated_test, threshold),
        }

    report = {
        "protocol": "v4 temporal split; four expanding temporal folds on train",
        "split": {
            name: {
                "rows": summary.rows,
                "startDate": summary.arrival_date_start.date().isoformat(),
                "endDate": summary.arrival_date_end.date().isoformat(),
                "observedRate": summary.cancellation_rate,
            }
            for name, summary in (
                ("train", split_summary.train),
                ("validation", split_summary.validation),
                ("test", split_summary.test),
            )
        },
        "variants": results,
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    MARKDOWN_REPORT_PATH.write_text(_markdown_report(report), encoding="utf-8")
    return report


def main() -> None:
    """Lance l'étude comparative."""
    report = run_study()
    print(f"Étude de rééquilibrage écrite dans {REPORT_PATH}")
    print(f"Rapport comparatif écrit dans {MARKDOWN_REPORT_PATH}")
    for variant, result in report["variants"].items():
        print(
            f"{variant}: CV AUC={result['cvTrain']['meanAucRoc']:.4f}, "
            f"validation AUC={result['validation']['aucRoc']:.4f}, "
            f"test AUC={result['test']['aucRoc']:.4f}"
        )


if __name__ == "__main__":
    main()
