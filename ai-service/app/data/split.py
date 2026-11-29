"""Découpage temporel du jeu de données."""

import pandas as pd

from app.data.features import (
    CATEGORICAL_FEATURES,
    EXCLUDED,
    NUMERIC_FEATURES,
    SPLIT_COLUMN,
    TARGET,
    add_derived_features,
)


def temporal_split(
    df: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series, pd.Series]:
    """Sépare l'entraînement (2015-2016) du test (2017), sans tirage aléatoire."""
    featured = add_derived_features(df)
    train_mask = featured[SPLIT_COLUMN].isin([2015, 2016])
    test_mask = featured[SPLIT_COLUMN].eq(2017)

    features = [*NUMERIC_FEATURES, *CATEGORICAL_FEATURES]
    features = list(dict.fromkeys(column for column in features if column not in EXCLUDED))
    X_train = featured.loc[train_mask, features].copy()
    X_test = featured.loc[test_mask, features].copy()
    y_train = featured.loc[train_mask, TARGET].copy()
    y_test = featured.loc[test_mask, TARGET].copy()

    print(
        f"Découpage temporel : train={len(X_train):,} lignes "
        f"({y_train.mean():.1%} d'annulations), test={len(X_test):,} lignes "
        f"({y_test.mean():.1%} d'annulations)"
    )
    return X_train, X_test, y_train, y_test
