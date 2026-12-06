"""Tests du découpage chronologique v4."""

from datetime import date, timedelta

import pandas as pd
import pytest

from app.data.split_v4 import split_v4


@pytest.fixture
def dated_reservations(sample_frame: pd.DataFrame) -> pd.DataFrame:
    """Construit dix réservations distinctes pour chacune de cent dates."""
    first_date = date(2020, 1, 1)
    rows = []
    for index in range(1000):
        arrival = first_date + timedelta(days=index // 10)
        row = sample_frame.iloc[0].copy()
        row["arrival_date_year"] = arrival.year
        row["arrival_date_month"] = arrival.strftime("%B")
        row["arrival_date_day_of_month"] = arrival.day
        row["lead_time"] = index
        row["is_canceled"] = index % 2
        rows.append(row)
    return pd.DataFrame(rows).reset_index(drop=True)


def _dates(frame: pd.DataFrame) -> pd.Series:
    """Reconstruit les dates d'arrivée utilisées pour vérifier le découpage."""
    return pd.to_datetime(
        {
            "year": frame["arrival_date_year"],
            "month": pd.to_datetime(
                frame["arrival_date_month"], format="%B"
            ).dt.month,
            "day": frame["arrival_date_day_of_month"],
        }
    )


def test_split_v4_keeps_dates_together_and_in_chronological_order(
    dated_reservations: pd.DataFrame,
) -> None:
    """Aucune date n'est partagée et les ensembles sont dans l'ordre chronologique."""
    train, validation, test, _ = split_v4(dated_reservations)
    train_dates = set(_dates(train))
    validation_dates = set(_dates(validation))
    test_dates = set(_dates(test))

    assert train_dates.isdisjoint(validation_dates)
    assert train_dates.isdisjoint(test_dates)
    assert validation_dates.isdisjoint(test_dates)
    assert max(train_dates) < min(validation_dates)
    assert max(validation_dates) < min(test_dates)


def test_split_v4_approximates_requested_proportions_and_summarizes(
    dated_reservations: pd.DataFrame,
) -> None:
    """Le découpage approche 70/15/15 et son résumé décrit les ensembles."""
    train, validation, test, summary = split_v4(dated_reservations)
    total = len(train) + len(validation) + len(test)

    assert len(train) / total == pytest.approx(0.70, abs=0.02)
    assert len(validation) / total == pytest.approx(0.15, abs=0.02)
    assert len(test) / total == pytest.approx(0.15, abs=0.02)
    assert summary.train.rows == len(train)
    assert summary.validation.rows == len(validation)
    assert summary.test.rows == len(test)
    assert summary.train.cancellation_rate == pytest.approx(0.5)
    assert summary.validation.cancellation_rate == pytest.approx(0.5)
    assert summary.test.cancellation_rate == pytest.approx(0.5)
    assert summary.train.arrival_date_end == max(_dates(train))
    assert summary.validation.arrival_date_start == min(_dates(validation))
    assert summary.validation.arrival_date_end == max(_dates(validation))
    assert summary.test.arrival_date_start == min(_dates(test))
