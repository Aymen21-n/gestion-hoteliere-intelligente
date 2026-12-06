"""Tests du rééquilibrage du pipeline LightGBM."""

import numpy as np
import pandas as pd

from app.ml.balancing import build_pipeline


def test_undersampling_only_changes_training_rows() -> None:
    """Le sampler équilibre le fit sans changer le nombre de prédictions."""
    X = pd.DataFrame({"lead_time": np.arange(100, dtype=float)})
    y = pd.Series([0] * 90 + [1] * 10)
    pipeline = build_pipeline("undersample", features=["lead_time"])

    pipeline.fit(X, y)

    sampler = pipeline.named_steps["sampler"]
    sampled_labels = y.iloc[sampler.sample_indices_]
    assert sampled_labels.value_counts().to_dict() == {0: 10, 1: 10}
    assert len(pipeline.predict(X.iloc[:17])) == 17
