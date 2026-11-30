"""Validation temporelle sans mélange des périodes."""

import numpy as np
import pandas as pd

MONTH_NUMBERS = {
    month.lower(): number
    for number, month in enumerate(
        (
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ),
        start=1,
    )
}


def period_index(frame: pd.DataFrame) -> pd.Series:
    """Construit l'indice annuel-mensuel des réservations."""
    months = frame["arrival_date_month"].astype(str).str.strip().str.lower()
    month_numbers = months.map(MONTH_NUMBERS)
    if month_numbers.isna().any():
        unknown = sorted(months.loc[month_numbers.isna()].unique())
        raise ValueError(f"Mois d'arrivée inconnus : {', '.join(unknown)}")
    return frame["arrival_date_year"].astype(int) * 12 + month_numbers.astype(int)


def temporal_folds(frame: pd.DataFrame) -> list[tuple[np.ndarray, np.ndarray]]:
    """Retourne quatre fenêtres expansives de validation trimestrielle."""
    periods = period_index(frame).to_numpy()
    if periods.max() >= 2017 * 12 + 1:
        raise ValueError("La validation temporelle accepte uniquement les données train.")
    boundaries = (
        (2016 * 12 + 1, 2016 * 12 + 4),
        (2016 * 12 + 4, 2016 * 12 + 7),
        (2016 * 12 + 7, 2016 * 12 + 10),
        (2016 * 12 + 10, 2017 * 12 + 1),
    )
    folds = []
    for fit_before, validate_before in boundaries:
        fit_indices = np.flatnonzero(periods < fit_before)
        validation_indices = np.flatnonzero(
            (periods >= fit_before) & (periods < validate_before)
        )
        if not len(fit_indices) or not len(validation_indices):
            raise ValueError("Une fenêtre de validation temporelle est vide.")
        if periods[fit_indices].max() >= periods[validation_indices].min():
            raise ValueError("Une fenêtre temporelle contient une fuite vers le futur.")
        folds.append((fit_indices, validation_indices))
    return folds


def period_mask(
    frame: pd.DataFrame, start_inclusive: int | None = None, end_exclusive: int | None = None
) -> np.ndarray:
    """Sélectionne une plage de périodes avec une borne de fin exclusive."""
    periods = period_index(frame).to_numpy()
    mask = np.ones(len(frame), dtype=bool)
    if start_inclusive is not None:
        mask &= periods >= start_inclusive
    if end_exclusive is not None:
        mask &= periods < end_exclusive
    return mask
