"""Global monthly methane (NOAA GML): forecast a month's mean 12 months ahead."""
import os

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error

DATA = os.path.join(os.path.dirname(__file__), "data", "ch4_mm_gl.csv")

# The measured monthly mean is in "average". CH4_COLUMN lets the test suite be
# run against the seeded defect (reading "trend" instead), see README.md.
COLUMN = os.environ.get("CH4_COLUMN", "average")

FIRST_TEST_YEAR = 2016


def load(path=DATA):
    months = pd.read_csv(path, comment="#")
    months["ppb"] = months[COLUMN]
    months["ppb_12"] = months["ppb"].shift(12)
    months["ppb_24"] = months["ppb"].shift(24)
    return months.dropna().reset_index(drop=True)


def evaluate(months, columns):
    year = 2 * np.pi * months["decimal"]
    x = np.column_stack([np.sin(year), np.cos(year), months[columns]])
    train = (months["year"] < FIRST_TEST_YEAR).to_numpy()
    model = LinearRegression().fit(x[train], months["ppb"][train])
    test = months[~train]
    growth = (months["ppb"] - months["ppb_12"])[train].mean()
    return {
        "train": int(train.sum()),
        "test": len(test),
        "mae_ppb": round(mean_absolute_error(test["ppb"], model.predict(x[~train])), 1),
        "baseline_mae_ppb": round(mean_absolute_error(test["ppb"], test["ppb_12"] + growth), 1),
    }


if __name__ == "__main__":
    months = load()
    print(len(months), "months,", months["decimal"].min(), "to", months["decimal"].max())
    print("same-month trend:", evaluate(months, ["trend"]))
    print("values 12 and 24 months earlier:", evaluate(months, ["ppb_12", "ppb_24"]))
