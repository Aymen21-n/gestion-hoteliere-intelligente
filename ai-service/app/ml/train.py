"""Entraîne, calibre et évalue le modèle d'annulation sans fuite temporelle."""

import json
from datetime import datetime, timezone
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from lightgbm import LGBMClassifier
from scipy.stats import randint, uniform
from sklearn.calibration import calibration_curve
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.isotonic import IsotonicRegression
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import RandomizedSearchCV, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

from app.config import settings
from app.data.cleaning import clean
from app.data.features import (
    ABLATION_CANDIDATES,
    CATEGORICAL_FEATURES,
    EXPLANATORY_FEATURES,
    NUMERIC_FEATURES,
    AdrWinsorizer,
    CountryGrouper,
)
from app.data.loader import load_raw
from app.data.split import temporal_split
from app.ml.explain import global_shap_importance
from app.ml.validation import period_index, temporal_folds

SEED = 42
BASE_DIR = Path(__file__).resolve().parents[2]
REPORTS_DIR = BASE_DIR / "reports"
MODELS_DIR = BASE_DIR / "models"
SKEWED_NUMERIC_FEATURES = {
    "previous_cancellations",
    "previous_bookings_not_canceled",
    "booking_changes",
    "lead_time",
    "adr",
}


def build_model_preprocessor(
    features: list[str] | tuple[str, ...], scale_numeric: bool = False
) -> ColumnTransformer:
    """Construit un prétraitement adapté aux variables explicatives retenues."""
    numeric = [name for name in NUMERIC_FEATURES if name in features]
    categorical = [name for name in CATEGORICAL_FEATURES if name in features]
    scaled = [name for name in numeric if scale_numeric and name in SKEWED_NUMERIC_FEATURES]
    unscaled = [name for name in numeric if name not in scaled and name != "adr"]
    transformers: list[tuple[str, Any, list[str]]] = []
    if unscaled:
        transformers.append(
            ("numeric", SimpleImputer(strategy="median"), unscaled)
        )
    if "adr" in numeric:
        adr_steps: list[tuple[str, Any]] = [
            ("impute", SimpleImputer(strategy="median")),
            ("winsorize", AdrWinsorizer()),
        ]
        if scale_numeric:
            adr_steps.extend(
                [
                    ("log1p", FunctionTransformer(np.log1p, feature_names_out="one-to-one")),
                    ("scale", StandardScaler()),
                ]
            )
        transformers.append(("adr", Pipeline(adr_steps), ["adr"]))
    if scaled:
        count_features = [name for name in scaled if name != "adr"]
        if count_features:
            transformers.append(
                (
                    "scaled_counts",
                    Pipeline(
                        [
                            ("impute", SimpleImputer(strategy="median")),
                            (
                                "log1p",
                                FunctionTransformer(np.log1p, feature_names_out="one-to-one"),
                            ),
                            ("scale", StandardScaler()),
                        ]
                    ),
                    count_features,
                )
            )
    regular_categories = [name for name in categorical if name != "country"]
    if regular_categories:
        transformers.append(
            (
                "categorical",
                OneHotEncoder(handle_unknown="ignore"),
                regular_categories,
            )
        )
    if "country" in categorical:
        transformers.append(
            (
                "country",
                Pipeline(
                    [
                        ("group_countries", CountryGrouper()),
                        ("one_hot", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                ["country"],
            )
        )
    return ColumnTransformer(transformers=transformers, remainder="drop")


def build_pipeline(
    classifier: Any,
    features: list[str] | tuple[str, ...] = EXPLANATORY_FEATURES,
    scale_numeric: bool = False,
) -> Pipeline:
    """Assemble le prétraitement et le classifieur dans un seul Pipeline."""
    return Pipeline(
        [
            ("preprocessor", build_model_preprocessor(features, scale_numeric)),
            ("classifier", classifier),
        ]
    )


def _baseline_classifier() -> LogisticRegression:
    """Crée la référence logistique avec graine fixe et sans pondération de classe."""
    return LogisticRegression(
        max_iter=2000,
        class_weight=None,
        random_state=SEED,
        solver="lbfgs",
    )


def _candidate_estimators() -> dict[str, tuple[Any, dict[str, Any]]]:
    """Définit les espaces de recherche réduits pour les deux modèles d'arbres."""
    lightgbm = LGBMClassifier(
        objective="binary",
        random_state=SEED,
        n_jobs=1,
        verbosity=-1,
        deterministic=True,
        force_col_wise=True,
        subsample_freq=1,
    )
    xgboost = XGBClassifier(
        objective="binary:logistic",
        eval_metric="logloss",
        random_state=SEED,
        n_jobs=1,
        tree_method="hist",
        verbosity=0,
    )
    lightgbm_space = {
        "classifier__n_estimators": [150, 250, 400, 600],
        "classifier__learning_rate": [0.02, 0.04, 0.06, 0.1],
        "classifier__max_depth": [-1, 5, 8, 12],
        "classifier__num_leaves": [15, 31, 47, 63],
        "classifier__min_child_samples": [20, 40, 70, 100],
        "classifier__subsample": [0.7, 0.85, 1.0],
        "classifier__colsample_bytree": [0.7, 0.85, 1.0],
        "classifier__reg_lambda": [0.5, 1.0, 3.0, 8.0],
    }
    xgboost_space = {
        "classifier__n_estimators": randint(150, 601),
        "classifier__learning_rate": uniform(0.02, 0.09),
        "classifier__max_depth": randint(3, 10),
        "classifier__min_child_weight": [1, 3, 5, 8],
        "classifier__subsample": uniform(0.65, 0.35),
        "classifier__colsample_bytree": uniform(0.65, 0.35),
        "classifier__reg_lambda": uniform(0.5, 7.5),
    }
    return {
        "LightGBM": (lightgbm, lightgbm_space),
        "XGBoost": (xgboost, xgboost_space),
    }


def _cv_mean_auc(
    classifier: Any,
    X: pd.DataFrame,
    y: pd.Series,
    folds: list[tuple[np.ndarray, np.ndarray]],
    features: list[str],
) -> float:
    """Calcule l'AUC moyenne uniquement sur les fenêtres temporelles."""
    return float(np.mean(_cv_fold_aucs(classifier, X, y, folds, features)))


def _cv_fold_aucs(
    classifier: Any,
    X: pd.DataFrame,
    y: pd.Series,
    folds: list[tuple[np.ndarray, np.ndarray]],
    features: list[str],
    scale_numeric: bool = False,
) -> list[float]:
    """Calcule l'AUC de chaque fenêtre de validation temporelle."""
    pipeline = build_pipeline(classifier, features, scale_numeric=scale_numeric)
    scores = cross_val_score(
        pipeline,
        X[features],
        y,
        cv=folds,
        scoring="roc_auc",
        n_jobs=1,
        error_score="raise",
    )
    return [float(score) for score in scores]


def _oof_probabilities(
    classifier: Any,
    X: pd.DataFrame,
    y: pd.Series,
    folds: list[tuple[np.ndarray, np.ndarray]],
    features: list[str],
    scale_numeric: bool = False,
) -> tuple[np.ndarray, np.ndarray]:
    """Produit des prédictions hors échantillon sur les blocs de validation."""
    probabilities = np.full(len(y), np.nan, dtype=float)
    validation_indices = []
    for fit_indices, valid_indices in folds:
        pipeline = build_pipeline(clone(classifier), features, scale_numeric=scale_numeric)
        pipeline.fit(X.iloc[fit_indices][features], y.iloc[fit_indices])
        probabilities[valid_indices] = pipeline.predict_proba(
            X.iloc[valid_indices][features]
        )[:, 1]
        validation_indices.extend(valid_indices.tolist())
    indices = np.asarray(validation_indices, dtype=int)
    if not np.isfinite(probabilities[indices]).all():
        raise ValueError("Les prédictions OOF contiennent des valeurs manquantes.")
    return probabilities, indices


class ProbabilityCalibrator:
    """Calibre des probabilités brutes avec une régression isotone ou sigmoïde."""

    def __init__(self, method: str) -> None:
        if method not in {"isotonic", "sigmoid"}:
            raise ValueError(f"Méthode de calibration inconnue : {method}")
        self.method = method

    def fit(self, probabilities: np.ndarray, y_true: pd.Series) -> "ProbabilityCalibrator":
        scores = np.asarray(probabilities, dtype=float).reshape(-1)
        if self.method == "isotonic":
            self.estimator_ = IsotonicRegression(out_of_bounds="clip").fit(
                scores, np.asarray(y_true)
            )
        else:
            self.estimator_ = LogisticRegression(
                max_iter=1000, random_state=SEED
            ).fit(scores.reshape(-1, 1), y_true)
        self.n_training_rows_ = len(scores)
        return self

    def predict_proba(self, probabilities: np.ndarray) -> np.ndarray:
        scores = np.asarray(probabilities, dtype=float).reshape(-1)
        if not hasattr(self, "estimator_"):
            raise RuntimeError("Le calibrateur doit être ajusté avant predict_proba.")
        if self.method == "isotonic":
            calibrated = self.estimator_.predict(scores)
        else:
            calibrated = self.estimator_.predict_proba(scores.reshape(-1, 1))[:, 1]
        return np.column_stack((1 - calibrated, calibrated))


def _fit_oof_calibration(
    y_true: pd.Series,
    oof_probabilities: np.ndarray,
    validation_indices: np.ndarray,
    folds: list[tuple[np.ndarray, np.ndarray]],
) -> tuple[ProbabilityCalibrator, dict[str, Any], float, np.ndarray]:
    """Choisit la calibration sur trois blocs, puis l'ajuste sur tous les OOF."""
    calibration_indices = np.asarray(validation_indices, dtype=int)
    early_indices = np.concatenate([valid for _, valid in folds[:-1]])
    last_indices = np.asarray(folds[-1][1], dtype=int)
    comparison: dict[str, Any] = {}
    for method in ("isotonic", "sigmoid"):
        candidate = ProbabilityCalibrator(method).fit(
            oof_probabilities[early_indices], y_true.iloc[early_indices]
        )
        last_probabilities = candidate.predict_proba(
            oof_probabilities[last_indices]
        )[:, 1]
        comparison[method] = {
            "brier": float(brier_score_loss(y_true.iloc[last_indices], last_probabilities)),
            "fitRows": int(len(early_indices)),
            "validationRows": int(len(last_indices)),
        }
    method = min(comparison, key=lambda name: comparison[name]["brier"])
    calibrator = ProbabilityCalibrator(method).fit(
        oof_probabilities[calibration_indices], y_true.iloc[calibration_indices]
    )
    calibrated_oof = calibrator.predict_proba(
        oof_probabilities[calibration_indices]
    )[:, 1]
    threshold = _select_threshold(
        y_true.iloc[calibration_indices], calibrated_oof
    )
    return calibrator, comparison, threshold, calibrated_oof


def _select_threshold(y_true: pd.Series, probabilities: np.ndarray) -> float:
    """Choisit le seuil maximisant le F1 sur la fenêtre de calibration."""
    precision, recall, thresholds = precision_recall_curve(y_true, probabilities)
    if not len(thresholds):
        raise ValueError("Impossible de choisir un seuil sur une fenêtre vide.")
    scores = 2 * precision[:-1] * recall[:-1] / (
        precision[:-1] + recall[:-1] + np.finfo(float).eps
    )
    best = np.flatnonzero(scores == np.max(scores))
    return float(thresholds[best[-1]])


def _classification_metrics(
    y_true: pd.Series, probabilities: np.ndarray, threshold: float
) -> dict[str, float]:
    """Calcule les métriques de classement à un seuil donné."""
    predictions = probabilities >= threshold
    return {
        "precision": float(precision_score(y_true, predictions, zero_division=0)),
        "recall": float(recall_score(y_true, predictions, zero_division=0)),
        "f1": float(f1_score(y_true, predictions, zero_division=0)),
    }


def _test_metrics(
    y_true: pd.Series,
    probabilities: np.ndarray,
    threshold: float,
) -> dict[str, Any]:
    """Calcule toutes les métriques demandées pour une seule évaluation test."""
    return {
        "aucRoc": float(roc_auc_score(y_true, probabilities)),
        "aucPr": float(average_precision_score(y_true, probabilities)),
        "brier": float(brier_score_loss(y_true, probabilities)),
        "thresholds": {
            "0.5": _classification_metrics(y_true, probabilities, 0.5),
            "chosen": {
                "threshold": threshold,
                **_classification_metrics(y_true, probabilities, threshold),
            },
        },
    }


def _json_safe(value: Any) -> Any:
    """Convertit les scalaires numpy en types JSON natifs."""
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    if isinstance(value, np.generic):
        return value.item()
    return value


def _leakage_table(cleaned: pd.DataFrame) -> dict[str, dict[str, dict[str, float | int]]]:
    """Calcule les volumes et taux d'annulation pour les groupes de variables."""
    table: dict[str, dict[str, dict[str, float | int]]] = {}
    for feature in (
        "required_car_parking_spaces",
        "total_of_special_requests",
        "booking_changes",
    ):
        values = cleaned[feature]
        if feature != "required_car_parking_spaces":
            values = values.clip(upper=3)
        table[feature] = {}
        groups = (
            (("0", values.eq(0)), (">0", values.gt(0)))
            if feature == "required_car_parking_spaces"
            else tuple(
                (f"{value}+" if value == 3 else str(value), values.eq(value))
                for value in range(4)
            )
        )
        for label, mask in groups:
            group = cleaned.loc[mask]
            table[feature][label] = {
                "rows": int(len(group)),
                "cancellationRate": (
                    float(group["is_canceled"].mean()) if len(group) else 0.0
                ),
            }
    return table


def _period_label(period: int) -> str:
    """Formate un indice annuel-mensuel (1 à 12) en AAAA-MM."""
    year, month = divmod(period - 1, 12)
    return f"{year:04d}-{month + 1:02d}"


def _plot_evaluation(
    y_test: pd.Series,
    baseline_probabilities: np.ndarray,
    raw_probabilities: np.ndarray,
    final_probabilities: np.ndarray,
    yearly_rates: dict[str, dict[str, float]],
    pipeline: Pipeline,
    X_train: pd.DataFrame,
    kept_features: list[str],
    sensitivity_results: list[dict[str, Any]],
) -> None:
    """Génère les graphiques de comparaison, de calibration, de SHAP et de dérive."""
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    baseline_fpr, baseline_tpr, _ = roc_curve(y_test, baseline_probabilities)
    final_fpr, final_tpr, _ = roc_curve(y_test, final_probabilities)
    fig, axis = plt.subplots(figsize=(7, 6))
    axis.plot(baseline_fpr, baseline_tpr, label="Régression logistique")
    axis.plot(final_fpr, final_tpr, label="Modèle final calibré")
    axis.plot([0, 1], [0, 1], linestyle="--", color="grey")
    axis.set(title="Courbes ROC — test 2017", xlabel="Taux de faux positifs", ylabel="Taux de vrais positifs")
    axis.legend()
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "roc_curve.png", dpi=150)
    plt.close(fig)

    precision, recall, _ = precision_recall_curve(y_test, final_probabilities)
    fig, axis = plt.subplots(figsize=(7, 6))
    axis.plot(recall, precision, label="Modèle final calibré")
    axis.set(title="Courbe précision-rappel — test 2017", xlabel="Rappel", ylabel="Précision")
    axis.legend()
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "precision_recall_curve.png", dpi=150)
    plt.close(fig)

    fig, axis = plt.subplots(figsize=(7, 6))
    for probabilities, label in (
        (raw_probabilities, "Avant calibration"),
        (final_probabilities, "Après calibration"),
    ):
        observed, predicted = calibration_curve(
            y_test, probabilities, n_bins=10, strategy="quantile"
        )
        axis.plot(predicted, observed, marker="o", label=label)
    axis.plot([0, 1], [0, 1], linestyle="--", color="grey")
    axis.set(
        title="Calibration des probabilités — test 2017",
        xlabel="Probabilité moyenne prédite",
        ylabel="Fréquence observée",
    )
    axis.legend()
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "calibration_curve.png", dpi=150)
    plt.close(fig)

    global_importance = global_shap_importance(
        pipeline, X_train[kept_features], kept_features
    )
    ranked_importance = sorted(
        global_importance.items(), key=lambda item: item[1], reverse=True
    )[:20]
    fig, axis = plt.subplots(figsize=(9, 7))
    labels, values = zip(*ranked_importance)
    axis.barh(list(labels)[::-1], list(values)[::-1], color="#4472C4")
    axis.set(title="Importance globale SHAP (variables sources)", xlabel="Moyenne de |SHAP|")
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "shap_summary.png", dpi=150)
    plt.close(fig)

    years = sorted(yearly_rates, key=int)
    rates = [yearly_rates[year]["cancellationRate"] for year in years]
    colors = [
        "#4472C4" if yearly_rates[year]["dataset"] == "train" else "#ED7D31"
        for year in years
    ]
    fig, axis = plt.subplots(figsize=(7, 5))
    axis.bar(years, rates, color=colors)
    axis.set(
        title="Taux d'annulation par année — dérive temporelle",
        xlabel="Année d'arrivée",
        ylabel="Taux d'annulation",
        ylim=(0, max(rates) * 1.2),
    )
    for year, rate in zip(years, rates):
        axis.text(year, rate, f" {rate:.1%}", va="bottom", ha="center")
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "cancellation_rate_by_year.png", dpi=150)
    plt.close(fig)

    fig, axis = plt.subplots(figsize=(10, 5))
    labels = [result["label"] for result in sensitivity_results]
    positions = np.arange(len(labels))
    width = 0.36
    baseline_aucs = [
        result["baseline"]["test"]["aucRoc"] for result in sensitivity_results
    ]
    final_aucs = [result["final"]["test"]["aucRoc"] for result in sensitivity_results]
    baseline_bars = axis.bar(
        positions - width / 2, baseline_aucs, width, label="Baseline",
        color="#A5A5A5",
    )
    final_bars = axis.bar(
        positions + width / 2, final_aucs, width, label="Modèle final",
        color="#4472C4",
    )
    axis.axhline(0.85, linestyle="--", color="grey", label="Cible AUC = 0,85")
    axis.set(
        title="Sensibilité des modèles — AUC-ROC test",
        ylabel="AUC-ROC",
        ylim=(0, 1),
    )
    axis.set_xticks(positions, labels, rotation=15, ha="right")
    axis.legend()
    for bars, aucs in ((baseline_bars, baseline_aucs), (final_bars, final_aucs)):
        for bar, auc in zip(bars, aucs):
            axis.text(
                bar.get_x() + bar.get_width() / 2,
                auc,
                f"{auc:.3f}",
                ha="center",
                va="bottom",
                fontsize=8,
            )
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "sensitivity_test_auc.png", dpi=150)
    plt.close(fig)


def train_and_evaluate() -> dict[str, Any]:
    """Exécute le pipeline complet et écrit les rapports et artefacts."""
    raw = load_raw(settings.data_path)
    cleaned, _ = clean(
        raw, include_cancellation_rates=False, print_report=False
    )
    X_train_all, X_test_all, y_train, y_test = temporal_split(cleaned)
    features = list(EXPLANATORY_FEATURES)
    X_train = X_train_all[features].copy()
    timing_train = cleaned.loc[X_train.index, ["arrival_date_year", "arrival_date_month"]]
    folds = temporal_folds(timing_train)
    fold_labels = ("2016-01..03", "2016-04..06", "2016-07..09", "2016-10..12")

    baseline = build_pipeline(_baseline_classifier(), features, scale_numeric=True)
    baseline_scores = cross_val_score(
        baseline,
        X_train,
        y_train,
        cv=folds,
        scoring="roc_auc",
        n_jobs=1,
        error_score="raise",
    )
    cv_scores: dict[str, Any] = {
        "baseline": {
            "foldAuc": [float(score) for score in baseline_scores],
            "meanAuc": float(np.mean(baseline_scores)),
        },
        "candidates": {},
    }

    searches: dict[str, RandomizedSearchCV] = {}
    estimators = _candidate_estimators()
    for name, (classifier, parameter_space) in estimators.items():
        search = RandomizedSearchCV(
            estimator=build_pipeline(classifier, features),
            param_distributions=parameter_space,
            n_iter=20,
            scoring="roc_auc",
            cv=folds,
            random_state=SEED,
            n_jobs=1,
            refit=False,
            error_score="raise",
            return_train_score=False,
        )
        search.fit(X_train, y_train)
        searches[name] = search
        cv_scores["candidates"][name] = {
            "meanAuc": float(search.best_score_),
            "foldAuc": [
                float(search.cv_results_[f"split{index}_test_score"][search.best_index_])
                for index in range(len(folds))
            ],
            "bestParams": search.best_params_,
        }

    chosen_name = max(
        searches, key=lambda name: searches[name].best_score_
    )
    chosen_classifier = estimators[chosen_name][0].set_params(
        **{
            parameter.removeprefix("classifier__"): value
            for parameter, value in searches[chosen_name].best_params_.items()
        }
    )
    chosen_params = searches[chosen_name].best_params_
    full_fold_aucs = _cv_fold_aucs(chosen_classifier, X_train, y_train, folds, features)
    full_auc = float(np.mean(full_fold_aucs))
    ablation_rows = [
        {
            "featuresRemoved": [],
            "meanAuc": full_auc,
            "foldAuc": full_fold_aucs,
            "featureCount": len(features),
            "withinTolerance": True,
        }
    ]
    for feature in ABLATION_CANDIDATES:
        reduced = [name for name in features if name != feature]
        fold_aucs = _cv_fold_aucs(chosen_classifier, X_train, y_train, folds, reduced)
        score = float(np.mean(fold_aucs))
        ablation_rows.append(
            {
                "featuresRemoved": [feature],
                "meanAuc": score,
                "foldAuc": fold_aucs,
                "featureCount": len(reduced),
                "withinTolerance": score >= full_auc - 0.002,
            }
        )

    # Ces variables peuvent parfois être consignées après la réservation initiale.
    # Elles sont donc examinées ici uniquement comme scénarios de disponibilité.
    sensitivity_specs = [
        ("Modèle principal", []),
        ("Sans booking_changes", ["booking_changes"]),
        (
            "Sans booking_changes ni demandes",
            ["booking_changes", "total_of_special_requests"],
        ),
    ]
    model_specs = []
    for label, removed in sensitivity_specs:
        variant_features = [name for name in features if name not in removed]
        fold_aucs = _cv_fold_aucs(
            chosen_classifier, X_train, y_train, folds, variant_features
        )
        oof_raw, oof_indices = _oof_probabilities(
            chosen_classifier, X_train, y_train, folds, variant_features
        )
        calibrator, comparison, variant_threshold, calibrated_oof = _fit_oof_calibration(
            y_train, oof_raw, oof_indices, folds
        )
        final_pipeline = build_pipeline(clone(chosen_classifier), variant_features)
        final_pipeline.fit(X_train[variant_features], y_train)
        baseline_fold_aucs = _cv_fold_aucs(
            _baseline_classifier(),
            X_train,
            y_train,
            folds,
            variant_features,
            scale_numeric=True,
        )
        baseline_oof_raw, baseline_oof_indices = _oof_probabilities(
            _baseline_classifier(),
            X_train,
            y_train,
            folds,
            variant_features,
            scale_numeric=True,
        )
        baseline_calibrator, baseline_comparison, _, _ = _fit_oof_calibration(
            y_train, baseline_oof_raw, baseline_oof_indices, folds
        )
        baseline_pipeline = build_pipeline(
            _baseline_classifier(), variant_features, scale_numeric=True
        )
        baseline_pipeline.fit(X_train[variant_features], y_train)
        model_specs.append(
            {
                "label": label,
                "featuresRemoved": removed,
                "features": variant_features,
                "foldAuc": fold_aucs,
                "cvMeanAuc": float(np.mean(fold_aucs)),
                "oofRaw": oof_raw,
                "oofIndices": oof_indices,
                "calibrator": calibrator,
                "calibrationComparison": comparison,
                "threshold": variant_threshold,
                "calibratedOof": calibrated_oof,
                "pipeline": final_pipeline,
                "baselineFoldAuc": baseline_fold_aucs,
                "baselineCvMeanAuc": float(np.mean(baseline_fold_aucs)),
                "baselineCalibrator": baseline_calibrator,
                "baselineCalibrationComparison": baseline_comparison,
                "baselinePipeline": baseline_pipeline,
            }
        )

    main_model = model_specs[0]
    baseline_calibrator = main_model["baselineCalibrator"]
    baseline_calibration_comparison = main_model["baselineCalibrationComparison"]
    baseline_final = main_model["baselinePipeline"]
    calibration_method = main_model["calibrator"].method
    final_pipeline = main_model["pipeline"]
    final_calibrator = main_model["calibrator"]
    threshold = main_model["threshold"]
    kept_features = main_model["features"]
    oof_y = y_train.iloc[main_model["oofIndices"]]

    # Le test n'est consulté qu'ici, après validation, sélection et ajustement final.
    X_test = X_test_all[features].copy()
    timing_test = cleaned.loc[X_test.index, ["arrival_date_year", "arrival_date_month"]]
    test_predictions = []
    baseline_test_predictions = []
    for model in model_specs:
        raw_probabilities = model["pipeline"].predict_proba(X_test[model["features"]])[:, 1]
        test_predictions.append(
            model["calibrator"].predict_proba(raw_probabilities)[:, 1]
        )
        baseline_raw_probabilities = model["baselinePipeline"].predict_proba(
            X_test[model["features"]]
        )[:, 1]
        baseline_test_predictions.append(
            model["baselineCalibrator"].predict_proba(baseline_raw_probabilities)[:, 1]
        )
    raw_test_probabilities = final_pipeline.predict_proba(X_test[kept_features])[:, 1]
    final_test_probabilities = test_predictions[0]
    baseline_test_probabilities = baseline_test_predictions[0]
    baseline_metrics = _test_metrics(y_test, baseline_test_probabilities, threshold)
    final_metrics = _test_metrics(y_test, final_test_probabilities, threshold)
    sensitivity_results = []
    for model, probabilities, baseline_probabilities in zip(
        model_specs, test_predictions, baseline_test_predictions
    ):
        test_metrics = _test_metrics(y_test, probabilities, threshold)
        baseline_variant_metrics = _test_metrics(
            y_test, baseline_probabilities, threshold
        )
        sensitivity_results.append(
            {
                "label": model["label"],
                "featuresRemoved": model["featuresRemoved"],
                "featureCount": len(model["features"]),
                "final": {
                    "cvMeanAuc": model["cvMeanAuc"],
                    "cvFoldAuc": model["foldAuc"],
                    "calibrationMethod": model["calibrator"].method,
                    "test": {
                        "aucRoc": test_metrics["aucRoc"],
                        "aucPr": test_metrics["aucPr"],
                        "brier": test_metrics["brier"],
                    },
                },
                "baseline": {
                    "cvMeanAuc": model["baselineCvMeanAuc"],
                    "cvFoldAuc": model["baselineFoldAuc"],
                    "calibrationMethod": model["baselineCalibrator"].method,
                    "test": {
                        "aucRoc": baseline_variant_metrics["aucRoc"],
                        "aucPr": baseline_variant_metrics["aucPr"],
                        "brier": baseline_variant_metrics["brier"],
                    },
                },
            }
        )
    test_observed_rate = float(y_test.mean())
    mean_predicted_rate = float(np.mean(final_test_probabilities))

    quarter = ((timing_test["arrival_date_month"].map({
        month: (number - 1) // 3 + 1
        for number, month in enumerate(
            ("January", "February", "March", "April", "May", "June", "July", "August",
             "September", "October", "November", "December"),
            start=1,
        )
    })).astype(int))
    quarter_metrics: dict[str, dict[str, float | int]] = {}
    for number in sorted(quarter.unique()):
        selected = quarter.to_numpy() == number
        quarter_metrics[f"2017-Q{number}"] = {
            "rows": int(selected.sum()),
            "observedCancellationRate": float(y_test.iloc[selected].mean()),
            "meanPredictedProbability": float(final_test_probabilities[selected].mean()),
        }

    years = sorted(cleaned["arrival_date_year"].dropna().astype(int).unique())
    yearly_rates = {}
    for year in years:
        year_frame = cleaned.loc[cleaned["arrival_date_year"].astype(int).eq(year)]
        yearly_rates[str(year)] = {
            "dataset": "test" if year == 2017 else "train",
            "rows": int(len(year_frame)),
            "cancellationRate": float(year_frame["is_canceled"].mean()),
        }

    test_results = {
        "baseline": baseline_metrics,
        "final": final_metrics,
        "observedCancellationRate": test_observed_rate,
        "meanPredictedProbability": mean_predicted_rate,
        "quarterly": quarter_metrics,
    }
    targets = {
        "aucRocAtLeast0_85": final_metrics["aucRoc"] >= 0.85,
        "betterThanBaseline": final_metrics["aucRoc"] > baseline_metrics["aucRoc"],
    }
    drift = {
        "trainingCancellationRate": float(y_train.mean()),
        "oofCancellationRate": float(oof_y.mean()),
        "testCancellationRate": test_observed_rate,
        "byYear": yearly_rates,
    }
    fit_start = int(period_index(timing_train).min())
    fit_end = int(period_index(timing_train).max())
    fit_period_range = [_period_label(fit_start), _period_label(fit_end)]
    leakage_analysis = _leakage_table(cleaned)

    _plot_evaluation(
        y_test,
        baseline_test_probabilities,
        raw_test_probabilities,
        final_test_probabilities,
        yearly_rates,
        final_pipeline,
        X_train,
        kept_features,
        sensitivity_results,
    )

    all_metrics = {
        "protocolVersion": "v3",
        "cvScores": cv_scores,
        "ablation": {
            "results": ablation_rows,
            "tolerance": 0.002,
            "eligibleForRemoval": [
                row["featuresRemoved"][0]
                for row in ablation_rows
                if row["featuresRemoved"] and row["withinTolerance"]
            ],
            "selectedFeaturesRemoved": [],
            "selectedFeatures": kept_features,
        },
        "calibration": {
            "method": calibration_method,
            "comparison": main_model["calibrationComparison"],
            "baselineComparison": baseline_calibration_comparison,
            "threshold": threshold,
            "oofRows": int(len(main_model["oofIndices"])),
            "oofPeriod": "2016-01 à 2016-12",
            "crossCheckPeriod": "2016-10 à 2016-12",
            "refitRows": int(main_model["calibrator"].n_training_rows_),
        },
        "sensitivity": sensitivity_results,
        "leakageAnalysis": leakage_analysis,
        "test": test_results,
        "drift": drift,
        "testPeriod": "2017-01 à 2017-08",
        "datasetCoverage": {
            "2015": "juillet-décembre",
            "2017": "janvier-août",
        },
        "targets": targets,
        "datasetSizes": {
            "train": int(len(y_train)),
            "test": int(len(y_test)),
            "fit": int(len(y_train)),
            "calibration": int(len(main_model["oofIndices"])),
            "inputFeatures": len(features),
            "keptFeatures": len(kept_features),
        },
        "fitRows": {
            "baseline": {
                "count": int(len(y_train)),
                "periodRange": fit_period_range,
            },
            "final": {
                "count": int(len(y_train)),
                "periodRange": fit_period_range,
            },
        },
        "chosenModel": chosen_name,
        "chosenHyperparameters": chosen_params,
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / ".gitkeep").touch(exist_ok=True)
    with (REPORTS_DIR / "metrics.json").open("w", encoding="utf-8") as file:
        json.dump(_json_safe(all_metrics), file, ensure_ascii=False, indent=2)

    try:
        lightgbm_version = version("lightgbm")
    except PackageNotFoundError:
        lightgbm_version = "unknown"
    try:
        xgboost_version = version("xgboost")
    except PackageNotFoundError:
        xgboost_version = "unknown"
    trained_datetime = datetime.now(timezone.utc)
    trained_at = trained_datetime.isoformat()
    model_version = f"v3-{trained_datetime:%Y%m%d}"
    metadata = {
        "version": model_version,
        "trained_at": trained_at,
        "metrics": {
            "aucRoc": final_metrics["aucRoc"],
            "aucPr": final_metrics["aucPr"],
            "f1": final_metrics["thresholds"]["chosen"]["f1"],
            "brier": final_metrics["brier"],
        },
        "versions": {
            "sklearn": sklearn.__version__,
            "xgboost": xgboost_version,
            "lightgbm": lightgbm_version,
        },
    }
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "pipeline": final_pipeline,
            "calibrator": final_calibrator,
            "baseline_pipeline": baseline_final,
            "baseline_calibrator": baseline_calibrator,
            "kept_features": kept_features,
            "threshold": threshold,
            "metadata": metadata,
        },
        MODELS_DIR / "model.joblib",
    )

    print("\nRésumé de l'entraînement")
    print(
        f"  Protocole : v3 ; train={len(y_train):,}, test={len(y_test):,}, "
        f"OOF={len(main_model['oofIndices']):,}"
    )
    fit_range = f"{_period_label(fit_start)} à {_period_label(fit_end)}"
    print(f"  Lignes d'ajustement baseline : {len(y_train):,} ({fit_range})")
    print(f"  Lignes d'ajustement modèle final : {len(y_train):,} ({fit_range})")
    print(
        "  AUC baseline par fold : "
        + ", ".join(f"{label}={score:.4f}" for label, score in zip(fold_labels, baseline_scores))
    )
    print(f"  AUC moyenne baseline (CV temporelle) : {np.mean(baseline_scores):.4f}")
    for name, result in cv_scores["candidates"].items():
        print(
            f"  AUC {name} par fold : "
            + ", ".join(
                f"{label}={score:.4f}"
                for label, score in zip(fold_labels, result["foldAuc"])
            )
        )
        print(f"  AUC moyenne {name} (CV temporelle) : {result['meanAuc']:.4f}")
    print(f"  Modèle retenu : {chosen_name}")
    print(f"  Hyperparamètres : {json.dumps(chosen_params, ensure_ascii=False, sort_keys=True)}")
    print("  Ablation (AUC CV moyenne) :")
    for row in ablation_rows:
        removed = ", ".join(row["featuresRemoved"]) if row["featuresRemoved"] else "aucune"
        fold_scores = ", ".join(f"{score:.4f}" for score in row["foldAuc"])
        print(
            f"    retrait={removed}: {row['meanAuc']:.4f} "
            f"({row['featureCount']} variables ; folds={fold_scores} ; "
            f"écart <= 0,002 : {'oui' if row['withinTolerance'] else 'non'})"
        )
    print("  Variables du modèle principal : 22")
    print(
        f"  Calibration OOF : {calibration_method} "
        f"(Brier dernier bloc isotone={main_model['calibrationComparison']['isotonic']['brier']:.4f}, "
        f"sigmoïde={main_model['calibrationComparison']['sigmoid']['brier']:.4f}), "
        f"seuil F1 OOF={threshold:.4f}"
    )
    print("  Calibration : choix sur 2016-01..09 / vérification sur 2016-10..12, puis réajustement sur tous les OOF.")
    print("  Couverture : 2015-juillet..décembre ; test 2017-janvier..août.")
    print(
        f"  Dérive : taux train 2015-2016="
        f"{drift['trainingCancellationRate']:.1%}, OOF 2016="
        f"{drift['oofCancellationRate']:.1%}, test 2017="
        f"{drift['testCancellationRate']:.1%}"
    )
    print("  Taux par année : " + ", ".join(
        f"{year}={item['cancellationRate']:.1%}" for year, item in yearly_rates.items()
    ))
    print("  Taux d'annulation par variable (valeur ; lignes ; taux) :")
    for feature, groups in leakage_analysis.items():
        print(
            f"    {feature} : "
            + " ; ".join(
                f"{value}={group['rows']:,} ; {group['cancellationRate']:.1%}"
                for value, group in groups.items()
            )
        )
    print("  Métriques test — baseline : " + json.dumps(baseline_metrics, ensure_ascii=False))
    print("  Métriques test — modèle final : " + json.dumps(final_metrics, ensure_ascii=False))
    print(
        f"  Test : probabilité moyenne={mean_predicted_rate:.1%}, "
        f"taux observé={test_observed_rate:.1%}"
    )
    print("  Résultats par trimestre : " + json.dumps(quarter_metrics, ensure_ascii=False))
    print(
        f"  AUC finale vs baseline : {final_metrics['aucRoc']:.4f} vs "
        f"{baseline_metrics['aucRoc']:.4f}"
    )
    print(f"  cible AUC >= 0.85 : {'atteinte' if targets['aucRocAtLeast0_85'] else 'non'}")
    print(f"  meilleure que la baseline : {'oui' if targets['betterThanBaseline'] else 'non'}")
    print("  Sensibilité (CV AUC / test ROC / test PR / Brier) :")
    for row in sensitivity_results:
        print(
            f"    {row['label']} ({row['featureCount']} variables) — "
            f"final={row['final']['cvMeanAuc']:.4f} / "
            f"{row['final']['test']['aucRoc']:.4f} / "
            f"{row['final']['test']['aucPr']:.4f} / "
            f"{row['final']['test']['brier']:.4f} ; "
            f"baseline={row['baseline']['cvMeanAuc']:.4f} / "
            f"{row['baseline']['test']['aucRoc']:.4f} / "
            f"{row['baseline']['test']['aucPr']:.4f} / "
            f"{row['baseline']['test']['brier']:.4f}"
        )
    print(f"  Artefacts : {MODELS_DIR / 'model.joblib'} et {REPORTS_DIR}")
    return all_metrics
