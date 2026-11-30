"""Nettoyage du jeu de données des réservations."""

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class CleaningReport:
    """Bilan des volumes et taux d'annulation pendant le nettoyage."""

    rows_before: int
    rows_after_deduplication: int
    zero_night_rows_after_deduplication: int
    rows_after_guest_filter: int
    rows_after_nights_filter: int
    rows_after_adr_filter: int
    rows_after: int
    cancellation_rate_before: float | None
    cancellation_rate_after_deduplication: float | None
    cancellation_rate_after: float | None

    def __str__(self) -> str:
        """Présente lisiblement les étapes et les taux d'annulation."""
        if self.cancellation_rate_before is None:
            rate_summary = "  Taux d'annulation : non calculé"
        else:
            rate_summary = (
                f"  Taux d'annulation : {self.cancellation_rate_before:.1%} avant, "
                f"{self.cancellation_rate_after_deduplication:.1%} après dédoublonnage, "
                f"{self.cancellation_rate_after:.1%} après nettoyage"
            )
        return (
            "Rapport de nettoyage\n"
            f"  Lignes initiales : {self.rows_before:,}\n"
            f"  Après dédoublonnage : {self.rows_after_deduplication:,} "
            f"(-{self.rows_before - self.rows_after_deduplication:,})\n"
            f"  Séjours de 0 nuit parmi les lignes dédoublonnées : "
            f"{self.zero_night_rows_after_deduplication:,}\n"
            f"  Après filtre voyageurs : {self.rows_after_guest_filter:,} "
            f"(-{self.rows_after_deduplication - self.rows_after_guest_filter:,})\n"
            f"  Après filtre séjours de 0 nuit : {self.rows_after_nights_filter:,} "
            f"(-{self.rows_after_guest_filter - self.rows_after_nights_filter:,})\n"
            f"  Après filtre ADR négatif : {self.rows_after_adr_filter:,} "
            f"(-{self.rows_after_nights_filter - self.rows_after_adr_filter:,})\n"
            f"  Après imputations : {self.rows_after:,}\n"
            f"{rate_summary}"
        )


def _cancellation_rate(frame: pd.DataFrame) -> float:
    """Calcule le taux d'annulation, ou zéro pour un tableau vide."""
    return float(frame["is_canceled"].mean()) if not frame.empty else 0.0


def clean(
    df: pd.DataFrame,
    include_cancellation_rates: bool = True,
    print_report: bool = True,
) -> tuple[pd.DataFrame, CleaningReport]:
    """Nettoie une copie du jeu de données et retourne son rapport."""
    cleaned = df.copy()
    rows_before = len(cleaned)
    cancellation_rate_before = (
        _cancellation_rate(cleaned) if include_cancellation_rates else None
    )

    cleaned = cleaned.drop_duplicates().copy()
    rows_after_deduplication = len(cleaned)
    cancellation_rate_after_deduplication = (
        _cancellation_rate(cleaned) if include_cancellation_rates else None
    )
    zero_night_rows_after_deduplication = int(
        (
            cleaned["stays_in_weekend_nights"] + cleaned["stays_in_week_nights"]
        ).eq(0).sum()
    )

    cleaned = cleaned.loc[
        (cleaned["adults"] + cleaned["children"] + cleaned["babies"]) != 0
    ].copy()
    rows_after_guest_filter = len(cleaned)

    cleaned = cleaned.loc[
        (cleaned["stays_in_weekend_nights"] + cleaned["stays_in_week_nights"]) != 0
    ].copy()
    rows_after_nights_filter = len(cleaned)

    cleaned = cleaned.loc[cleaned["adr"] >= 0].copy()
    rows_after_adr_filter = len(cleaned)

    cleaned["children"] = cleaned["children"].fillna(0)
    cleaned["country"] = cleaned["country"].fillna("inconnu")
    cleaned["meal"] = cleaned["meal"].replace("Undefined", "SC")
    rows_after = len(cleaned)

    report = CleaningReport(
        rows_before=rows_before,
        rows_after_deduplication=rows_after_deduplication,
        zero_night_rows_after_deduplication=zero_night_rows_after_deduplication,
        rows_after_guest_filter=rows_after_guest_filter,
        rows_after_nights_filter=rows_after_nights_filter,
        rows_after_adr_filter=rows_after_adr_filter,
        rows_after=rows_after,
        cancellation_rate_before=cancellation_rate_before,
        cancellation_rate_after_deduplication=cancellation_rate_after_deduplication,
        cancellation_rate_after=(
            _cancellation_rate(cleaned) if include_cancellation_rates else None
        ),
    )
    if print_report:
        print(report)
    return cleaned, report
