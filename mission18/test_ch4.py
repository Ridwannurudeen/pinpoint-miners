import pytest

import ch4


@pytest.fixture(scope="module")
def months():
    return ch4.load()


def test_july_1985_matches_noaa_file(months):
    row = months[(months["year"] == 1985) & (months["month"] == 7)]
    assert row["ppb"].iloc[0] == row["average"].iloc[0]


def test_one_row_per_month(months):
    assert not months.duplicated(["year", "month"]).any()


def test_first_24_months_have_no_forecast(months):
    assert len(months) == 518 - 24


def test_yearly_cycle_is_over_10_ppb(months):
    recent = months[(months["year"] >= 2010) & (months["year"] <= 2025)]
    by_year = recent.groupby("year")["ppb"]
    assert (by_year.max() - by_year.min()).mean() > 10


def test_july_is_below_the_trend(months):
    july = months[months["month"] == 7]
    assert (july["ppb"] < july["trend"]).all()


def test_uncertainty_is_known_for_every_month(months):
    assert (months["average_unc"] > 0).all()
