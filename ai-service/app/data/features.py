"""Variables dérivées et transformations utilisées par le modèle."""

from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

EXPECTED_COLUMNS = [
    "hotel",
    "is_canceled",
    "lead_time",
    "arrival_date_year",
    "arrival_date_month",
    "arrival_date_week_number",
    "arrival_date_day_of_month",
    "stays_in_weekend_nights",
    "stays_in_week_nights",
    "adults",
    "children",
    "babies",
    "meal",
    "country",
    "market_segment",
    "distribution_channel",
    "is_repeated_guest",
    "previous_cancellations",
    "previous_bookings_not_canceled",
    "reserved_room_type",
    "assigned_room_type",
    "booking_changes",
    "deposit_type",
    "agent",
    "company",
    "days_in_waiting_list",
    "customer_type",
    "adr",
    "required_car_parking_spaces",
    "total_of_special_requests",
    "reservation_status",
    "reservation_status_date",
]

TARGET = "is_canceled"
SPLIT_COLUMN = "arrival_date_year"
# Les deux colonnes reservation_status* révèlent directement l'issue de la réservation.
EXCLUDED = [
    "arrival_date_week_number",
    "arrival_date_day_of_month",
    "assigned_room_type",
    "agent",
    "days_in_waiting_list",
    "reservation_status",
    "reservation_status_date",
    # Fuite de cible : 0 annulation parmi 7 290 réservations avec parking > 0 ;
    # ce champ n'est rempli que pour les clients effectivement arrivés.
    "required_car_parking_spaces",
]

EXPLANATORY_FEATURES = [
    "hotel",
    "lead_time",
    "arrival_date_month",
    "stays_in_weekend_nights",
    "stays_in_week_nights",
    "adults",
    "children",
    "babies",
    "meal",
    "country",
    "market_segment",
    "distribution_channel",
    "is_repeated_guest",
    "previous_cancellations",
    "previous_bookings_not_canceled",
    "reserved_room_type",
    "booking_changes",
    "deposit_type",
    "has_company",
    "customer_type",
    "adr",
    "total_of_special_requests",
]
NUMERIC_FEATURES = [
    "lead_time",
    "stays_in_weekend_nights",
    "stays_in_week_nights",
    "adults",
    "children",
    "babies",
    "is_repeated_guest",
    "previous_cancellations",
    "previous_bookings_not_canceled",
    "booking_changes",
    "has_company",
    "adr",
    "total_of_special_requests",
    "total_nights",
    "total_guests",
]
CATEGORICAL_FEATURES = [
    "hotel",
    "arrival_date_month",
    "meal",
    "country",
    "market_segment",
    "distribution_channel",
    "reserved_room_type",
    "deposit_type",
    "customer_type",
]
ABLATION_CANDIDATES = ["booking_changes"]


def add_derived_features(df: pd.DataFrame) -> pd.DataFrame:
    """Ajoute les totaux de nuits et de voyageurs ainsi que l'indicateur société."""
    featured = df.copy()
    featured["total_nights"] = (
        featured["stays_in_weekend_nights"] + featured["stays_in_week_nights"]
    )
    featured["total_guests"] = (
        featured["adults"] + featured["children"] + featured["babies"]
    )
    featured["has_company"] = featured["company"].notna().astype("int64")
    return featured


class CountryGrouper(BaseEstimator, TransformerMixin):
    """Regroupe les pays rares, en apprenant les fréquences sur l'entraînement."""

    def __init__(self, min_count: int = 200) -> None:
        self.min_count = min_count

    def fit(self, X: Any, y: Any = None) -> "CountryGrouper":
        """Mémorise les pays atteignant le seuil dans les données d'entraînement."""
        values = self._as_series(X)
        self.frequent_countries_ = set(values.value_counts(dropna=False).loc[lambda s: s >= self.min_count].index)
        self.n_features_in_ = 1
        if isinstance(X, pd.DataFrame):
            self.feature_names_in_ = np.asarray(X.columns, dtype=object)
        return self

    def get_feature_names_out(self, input_features: Any = None) -> np.ndarray:
        """Conserve le nom de la colonne pays pour les transformations suivantes."""
        if input_features is not None:
            return np.asarray(input_features, dtype=object)
        if hasattr(self, "feature_names_in_"):
            return self.feature_names_in_
        return np.asarray(["x0"], dtype=object)

    def transform(self, X: Any) -> np.ndarray:
        """Conserve les pays fréquents et ``inconnu``, regroupe les autres."""
        if not hasattr(self, "frequent_countries_"):
            raise RuntimeError("CountryGrouper doit être ajusté avant transform.")
        values = self._as_series(X)
        return np.asarray(
            [
                value
                if value == "inconnu" or value in self.frequent_countries_
                else "Autre"
                for value in values
            ],
            dtype=object,
        ).reshape(-1, 1)

    @staticmethod
    def _as_series(X: Any) -> pd.Series:
        """Convertit les formats usuels de scikit-learn en série de valeurs."""
        if isinstance(X, pd.DataFrame):
            return X.iloc[:, 0]
        if isinstance(X, pd.Series):
            return X
        array = np.asarray(X, dtype=object)
        return pd.Series(array.reshape(-1) if array.ndim > 1 else array)


class AdrWinsorizer(BaseEstimator, TransformerMixin):
    """Borne l'ADR au quantile 99,9 % appris sur l'entraînement."""

    def fit(self, X: Any, y: Any = None) -> "AdrWinsorizer":
        """Apprend le seuil supérieur des tarifs d'entraînement."""
        values = np.asarray(X, dtype=float)
        self.upper_bound_ = float(np.nanquantile(values, 0.999))
        self.n_features_in_ = values.shape[1] if values.ndim > 1 else 1
        return self

    def transform(self, X: Any) -> np.ndarray:
        """Écrête les tarifs au seuil appris."""
        if not hasattr(self, "upper_bound_"):
            raise RuntimeError("AdrWinsorizer doit être ajusté avant transform.")
        values = np.asarray(X, dtype=float)
        return np.clip(values, None, self.upper_bound_)

    def get_feature_names_out(self, input_features: Any = None) -> np.ndarray:
        """Conserve les noms des colonnes dont les tarifs sont écrêtés."""
        if input_features is not None:
            return np.asarray(input_features, dtype=object)
        if hasattr(self, "feature_names_in_"):
            return self.feature_names_in_
        return np.asarray(["x0"], dtype=object)


def build_preprocessor() -> ColumnTransformer:
    """Construit le prétraitement tabulaire intégrable à un Pipeline."""
    numeric_without_adr = [column for column in NUMERIC_FEATURES if column != "adr"]
    country_pipeline = Pipeline(
        [
            ("group_countries", CountryGrouper()),
            ("one_hot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    adr_pipeline = Pipeline(
        [
            ("impute", SimpleImputer(strategy="median")),
            ("winsorize", AdrWinsorizer()),
        ]
    )
    transformers: list[tuple[str, Any, list[str]]] = [
        ("numeric", SimpleImputer(strategy="median"), numeric_without_adr),
        ("adr", adr_pipeline, ["adr"]),
        ("categorical", OneHotEncoder(handle_unknown="ignore"), [
            column for column in CATEGORICAL_FEATURES if column != "country"
        ]),
        ("country", country_pipeline, ["country"]),
    ]
    return ColumnTransformer(transformers=transformers, remainder="drop")
