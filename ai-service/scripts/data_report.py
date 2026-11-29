"""Produit un rapport concis sur le jeu réel et son découpage temporel."""

from app.config import settings
from app.data.cleaning import clean
from app.data.loader import load_raw
from app.data.split import temporal_split


def main() -> None:
    """Charge, nettoie et découpe le classeur local."""
    raw = load_raw(settings.data_path)
    print(f"Lignes brutes : {len(raw):,}")
    cleaned, report = clean(raw)
    print(
        "Synthèse des lignes : "
        f"{report.rows_before:,} -> {report.rows_after_deduplication:,} après dédoublonnage "
        f"-> {report.rows_after:,} après nettoyage"
    )
    print(
        "Taux d'annulation avant/après dédoublonnage : "
        f"{report.cancellation_rate_before:.1%} -> "
        f"{report.cancellation_rate_after_deduplication:.1%}"
    )
    temporal_split(cleaned)


if __name__ == "__main__":
    main()
