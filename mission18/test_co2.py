import numpy as np
import pytest

import co2


@pytest.fixture(scope="module")
def weeks():
    return co2.load()


def test_first_week_matches_noaa_file(weeks):
    assert weeks["average"].iloc[0] == 333.37


def test_no_value_below_300_ppm(weeks):
    assert weeks["average"].min() > 300


def test_missing_weeks_are_dropped(weeks):
    assert len(weeks) == 2744 - 20


def test_weeks_are_in_time_order(weeks):
    assert weeks["decimal"].is_monotonic_increasing


def test_growth_since_2015_is_2_to_3_ppm_per_year(weeks):
    recent = weeks[weeks["decimal"] >= 2015]
    slope = np.polyfit(recent["decimal"], recent["average"], 1)[0]
    assert 2 < slope < 3


def test_features_have_six_columns(weeks):
    assert co2.features(weeks["decimal"]).shape == (len(weeks), 6)
