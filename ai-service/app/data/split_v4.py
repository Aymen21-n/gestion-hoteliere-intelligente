"""Découpage chronologique en ensembles d'entraînement, validation et test."""

from dataclasses import dataclass

import pandas as pd

from app.data.cleaning import clean


@dataclass(frozen=True)
class SplitSummary:
    """Résumé d'un ensemble du découpage."""

    arrival_date_start: pd.Timestamp
    arrival_date_end: pd.Timestamp
    rows: int
    cancellation_rate: float


@dataclass(frozen=True)
class SplitV4Summary:
    """Bornes, effectifs et taux d'annulation des trois ensembles."""

    train: SplitSummary
    validation: SplitSummary
    test: SplitSummary


def _arrival_dates(frame: pd.DataFrame) -> pd.Series:
    """Construit les dates d'arrivée complètes à partir des colonnes source."""
    months = pd.to_datetime(frame["arrival_date_month"], format="%B").dt.month
    return pd.to_datetime(
        {
            "year": frame["arrival_date_year"],
            "month": months,
            "day": frame["arrival_date_day_of_month"],
        }
    )


def _split_points(date_counts: pd.Series) -> tuple[int, int]:
    """Choisit les frontières de dates les plus proches des cibles 70 % et 85 %."""
    date_count = len(date_counts)
    if date_count < 3:
        raise ValueError("Le découpage requiert au moins trois dates d'arrivée distinctes.")

    cumulative_rows = date_counts.cumsum().to_numpy()
    total_rows = int(cumulative_rows[-1])
    best_points: tuple[int, int] | None = None
    best_error = float("inf")

    for train_end in range(1, date_count - 1):
        train_rows = int(cumulative_rows[train_end - 1])
        target_validation_end = 0.85 * total_rows
        for validation_end in range(train_end + 1, date_count):
            train_validation_rows = int(cumulative_rows[validation_end - 1])
            error = (
                (train_rows - 0.70 * total_rows) ** 2
                + (train_validation_rows - target_validation_end) ** 2
            )
            if error < best_error:
                best_error = error
                best_points = (train_end, validation_end)

    if best_points is None:
        raise ValueError("Impossible de créer trois ensembles non vides.")
    return best_points


def _summarize(frame: pd.DataFrame, dates: pd.Series) -> SplitSummary:
    """Calcule les métriques du résumé pour un ensemble."""
    return SplitSummary(
        arrival_date_start=dates.min(),
        arrival_date_end=dates.max(),
        rows=len(frame),
        cancellation_rate=float(frame["is_canceled"].mean()),
    )


def split_v4(
    df: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, SplitV4Summary]:
    """Nettoie puis découpe les réservations par date en 70 % / 15 % / 15 %."""
    cleaned, _ = clean(df, print_report=False)
    cleaned = cleaned.reset_index(drop=True)
    dates = _arrival_dates(cleaned)
    ordered_dates = dates.sort_values()
    date_counts = ordered_dates.value_counts().sort_index()
    train_end, validation_end = _split_points(date_counts)
    train_boundary = date_counts.index[train_end - 1]
    validation_boundary = date_counts.index[validation_end - 1]

    train_mask = dates <= train_boundary
    validation_mask = (dates > train_boundary) & (dates <= validation_boundary)
    test_mask = dates > validation_boundary

    train = cleaned.loc[train_mask].copy()
    validation = cleaned.loc[validation_mask].copy()
    test = cleaned.loc[test_mask].copy()
    train_dates = dates.loc[train_mask]
    validation_dates = dates.loc[validation_mask]
    test_dates = dates.loc[test_mask]

    train = train.loc[train_dates.sort_values().index]
    validation = validation.loc[validation_dates.sort_values().index]
    test = test.loc[test_dates.sort_values().index]

    summary = SplitV4Summary(
        train=_summarize(train, train_dates),
        validation=_summarize(validation, validation_dates),
        test=_summarize(test, test_dates),
    )
    return train, validation, test, summary
