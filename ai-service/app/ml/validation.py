"""Validation temporelle sans mélange des dates d'arrivée."""

import numpy as np
import pandas as pd

def arrival_dates(frame: pd.DataFrame) -> pd.Series:
    """Construit les dates d'arrivée complètes à partir des colonnes source."""
    months = pd.to_datetime(frame["arrival_date_month"], format="%B").dt.month
    return pd.to_datetime(
        {
            "year": frame["arrival_date_year"],
            "month": months,
            "day": frame["arrival_date_day_of_month"],
        }
    )


def temporal_folds(frame: pd.DataFrame) -> list[tuple[np.ndarray, np.ndarray]]:
    """Retourne quatre fenêtres expansives sans séparer les dates identiques."""
    dates = arrival_dates(frame).to_numpy()
    unique_dates = np.sort(np.unique(dates))
    if len(unique_dates) < 5:
        raise ValueError("La validation temporelle requiert au moins cinq dates distinctes.")

    date_chunks = np.array_split(unique_dates, 5)
    folds = []
    for validation_dates in date_chunks[1:]:
        fit_indices = np.flatnonzero(dates < validation_dates[0])
        validation_indices = np.flatnonzero(np.isin(dates, validation_dates))
        if not len(fit_indices) or not len(validation_indices):
            raise ValueError("Une fenêtre de validation temporelle est vide.")
        if dates[fit_indices].max() >= dates[validation_indices].min():
            raise ValueError("Une fenêtre temporelle contient une fuite vers le futur.")
        folds.append((fit_indices, validation_indices))
    return folds
