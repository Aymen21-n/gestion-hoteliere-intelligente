"""Chargement du fichier source et cache pickle local."""

from pathlib import Path

import pandas as pd

from app.data.features import EXPECTED_COLUMNS


def load_raw(path: str | Path) -> pd.DataFrame:
    """Lit le classeur Excel, valide ses colonnes et met en cache le résultat."""
    source = Path(path)
    if not source.is_file():
        raise FileNotFoundError(f"Fichier de données introuvable : {source}")

    cache_path = source.parent / f"{source.stem}.pkl"
    if cache_path.exists() and cache_path.stat().st_mtime >= source.stat().st_mtime:
        frame = pd.read_pickle(cache_path)
    else:
        frame = pd.read_excel(source, sheet_name="hotel_bookings")
        missing = [column for column in EXPECTED_COLUMNS if column not in frame.columns]
        if missing:
            raise ValueError(f"Colonnes manquantes dans {source.name} : {', '.join(missing)}")
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        frame.to_pickle(cache_path)

    missing = [column for column in EXPECTED_COLUMNS if column not in frame.columns]
    if missing:
        raise ValueError(f"Colonnes manquantes dans {cache_path.name} : {', '.join(missing)}")
    return frame
