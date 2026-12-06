"""Produit un rapport concis sur le jeu réel et son découpage temporel."""

from app.config import settings
from app.data.loader import load_raw
from app.data.split_v4 import split_v4


def main() -> None:
    """Charge, nettoie et découpe le classeur local."""
    train, validation, test, summary = split_v4(load_raw(settings.data_path))
    for name, frame, stats in (
        ("train", train, summary.train),
        ("validation", validation, summary.validation),
        ("test", test, summary.test),
    ):
        print(
            f"{name} : {stats.rows:,} lignes, "
            f"{stats.arrival_date_start.date()} à {stats.arrival_date_end.date()}, "
            f"taux d'annulation={stats.cancellation_rate:.1%}"
        )


if __name__ == "__main__":
    main()
