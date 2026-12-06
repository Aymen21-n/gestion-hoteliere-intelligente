"""Pipelines LightGBM avec rééquilibrage limité à la phase d'entraînement."""

from typing import Any

import numpy as np
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline
from imblearn.under_sampling import RandomUnderSampler
from lightgbm import LGBMClassifier

from app.data.features import EXPLANATORY_FEATURES
from app.ml.train import SEED, build_model_preprocessor


class _WeightedLGBMClassifier(LGBMClassifier):
    """Calcule le poids de la classe positive à partir des seules données de fit."""

    def fit(self, X: Any, y: Any, **kwargs: Any) -> "_WeightedLGBMClassifier":
        labels = np.asarray(y)
        positives = np.count_nonzero(labels == 1)
        negatives = np.count_nonzero(labels == 0)
        if positives == 0 or negatives == 0:
            raise ValueError("Le rééquilibrage exige des exemples des deux classes 0 et 1.")
        self.set_params(scale_pos_weight=negatives / positives)
        super().fit(X, y, **kwargs)
        return self


def build_pipeline(
    variant: str,
    features: list[str] | tuple[str, ...] = EXPLANATORY_FEATURES,
) -> Pipeline:
    """Construit le pipeline existant avec une stratégie de rééquilibrage."""
    samplers = {
        "none": "passthrough",
        "class_weight": "passthrough",
        "undersample": RandomUnderSampler(random_state=SEED),
        "smote": SMOTE(random_state=SEED),
    }
    if variant not in samplers:
        raise ValueError(
            f"Variante inconnue {variant!r}; choix possibles : "
            f"{', '.join(samplers)}."
        )

    classifier_type = (
        _WeightedLGBMClassifier if variant == "class_weight" else LGBMClassifier
    )
    classifier = classifier_type(
        objective="binary",
        random_state=SEED,
        n_jobs=1,
        verbosity=-1,
        deterministic=True,
        force_col_wise=True,
        subsample_freq=1,
    )
    return Pipeline(
        [
            ("preprocessor", build_model_preprocessor(features)),
            ("sampler", samplers[variant]),
            ("classifier", classifier),
        ]
    )
