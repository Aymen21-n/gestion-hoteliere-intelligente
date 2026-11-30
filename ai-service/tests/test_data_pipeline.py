"""Tests du nettoyage, des variables et des découpages temporels."""

import numpy as np
import pandas as pd

from app.data.cleaning import clean
from app.data.features import (
    CATEGORICAL_FEATURES,
    EXCLUDED,
    NUMERIC_FEATURES,
    AdrWinsorizer,
    CountryGrouper,
    add_derived_features,
    build_preprocessor,
)
from app.data.split import temporal_split


def test_clean_removes_duplicates_before_filters(sample_frame: pd.DataFrame) -> None:
    """Une ligne dupliquée est retirée avant l'application des filtres."""
    sample_frame.loc[0, ["adults", "children", "babies"]] = [0, 0, 0]
    duplicated = pd.concat([sample_frame, sample_frame.iloc[[0]]], ignore_index=True)
    result, report = clean(duplicated)
    assert report.rows_after_deduplication == len(sample_frame)
    assert report.rows_after_guest_filter == len(sample_frame) - 1
    assert len(result) == len(sample_frame) - 1


def test_clean_filters_guests_nights_and_negative_adr(sample_frame: pd.DataFrame) -> None:
    """Retire les séjours sans voyageurs, sans nuit et à tarif négatif."""
    sample_frame.loc[0, ["adults", "children", "babies"]] = [0, 0, 0]
    sample_frame.loc[1, ["stays_in_weekend_nights", "stays_in_week_nights"]] = [0, 0]
    sample_frame.loc[2, "adr"] = -1
    result, report = clean(sample_frame)
    assert report.rows_after_guest_filter == 7
    assert report.rows_after_nights_filter == 6
    assert report.rows_after_adr_filter == 5
    assert len(result) == 5


def test_clean_missing_values_and_meal_merge(sample_frame: pd.DataFrame) -> None:
    """Impute les enfants et pays absents et fusionne Undefined avec SC."""
    sample_frame.loc[0, ["children", "country", "meal"]] = [np.nan, None, "Undefined"]
    result, _ = clean(sample_frame)
    assert result.loc[0, "children"] == 0
    assert result.loc[0, "country"] == "inconnu"
    assert result.loc[0, "meal"] == "SC"


def test_derived_features_and_feature_matrix_exclusions(sample_frame: pd.DataFrame) -> None:
    """Calcule les dérivées sans laisser fuiter les colonnes exclues."""
    sample_frame.loc[0, "company"] = 42
    featured = add_derived_features(sample_frame)
    assert featured.loc[0, "total_nights"] == 3
    assert featured.loc[0, "total_guests"] == 1
    assert featured.loc[0, "has_company"] == 1
    matrix_columns = set(NUMERIC_FEATURES + CATEGORICAL_FEATURES)
    assert not matrix_columns.intersection(EXCLUDED)
    assert "required_car_parking_spaces" not in matrix_columns


def test_preprocessor_fits_feature_matrix(sample_frame: pd.DataFrame) -> None:
    """Le prétraitement complet s'intègre à un pipeline scikit-learn."""
    featured = add_derived_features(sample_frame)
    matrix = featured[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    transformed = build_preprocessor().fit_transform(matrix)
    assert transformed.shape[0] == len(sample_frame)
    assert transformed.shape[1] > len(NUMERIC_FEATURES)


def test_country_grouper_learns_training_countries_only() -> None:
    """Un pays fréquent uniquement dans le test est regroupé en Autre."""
    grouper = CountryGrouper(min_count=2).fit(pd.DataFrame({"country": ["PRT", "PRT", "ESP"]}))
    transformed = grouper.transform(pd.DataFrame({"country": ["PRT", "ESP", "USA", "inconnu"]}))
    assert transformed[:, 0].tolist() == ["PRT", "Autre", "Autre", "inconnu"]


def test_adr_winsorizer_clips_at_training_quantile() -> None:
    """Le tarif de test supérieur au quantile d'entraînement est écrêté."""
    train = np.arange(1000, dtype=float).reshape(-1, 1)
    transformer = AdrWinsorizer().fit(train)
    transformed = transformer.transform(np.array([[2000.0]]))
    assert transformed[0, 0] == transformer.upper_bound_
    assert transformer.upper_bound_ < 2000


def test_temporal_split_has_no_year_overlap(sample_frame: pd.DataFrame) -> None:
    """Le train porte sur 2015-2016 et le test uniquement sur 2017."""
    X_train, X_test, y_train, y_test = temporal_split(sample_frame)
    assert set(sample_frame.loc[X_train.index, "arrival_date_year"]) == {2015, 2016}
    assert set(sample_frame.loc[X_test.index, "arrival_date_year"]) == {2017}
    assert len(X_train) == len(y_train)
    assert len(X_test) == len(y_test)
    assert not set(X_train.index).intersection(X_test.index)
