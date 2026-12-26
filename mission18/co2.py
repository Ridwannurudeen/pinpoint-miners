"""Weekly CO2 at Mauna Loa (NOAA GML): load the record and test two forecasting methods."""
import os

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

DATA = os.path.join(os.path.dirname(__file__), "data", "co2_weekly_mlo.csv")

# NOAA marks a week without a measurement as -999.99. CO2_MISSING lets the test
# suite be run against the seeded defect (-99.99), see README.md.
MISSING = float(os.environ.get("CO2_MISSING", "-999.99"))


def load(path=DATA):
    weeks = pd.read_csv(path, comment="#")
    weeks = weeks[weeks["average"] != MISSING]
    return weeks[["decimal", "average"]].reset_index(drop=True)


def features(decimal):
    t = np.asarray(decimal) - 2000
    year = 2 * np.pi * np.asarray(decimal)
    return np.column_stack([t, t**2, np.sin(year), np.cos(year), np.sin(2 * year), np.cos(2 * year)])


METHODS = {
    "linear": lambda: LinearRegression(),
    "forest": lambda: RandomForestRegressor(n_estimators=200, random_state=0),
}


def evaluate(weeks, split):
    if split == "shuffled":
        train, test = train_test_split(weeks, test_size=0.2, random_state=0)
    else:
        cut = int(len(weeks) * 0.8)
        train, test = weeks.iloc[:cut], weeks.iloc[cut:]
    scores = {}
    for name, make in METHODS.items():
        model = make().fit(features(train["decimal"]), train["average"])
        guess = model.predict(features(test["decimal"]))
        scores[name] = {
            "mae_ppm": round(mean_absolute_error(test["average"], guess), 2),
            "r2": round(r2_score(test["average"], guess), 4),
        }
    return {"train": len(train), "test": len(test), "test_from": round(float(test["decimal"].min()), 2), "test_to": round(float(test["decimal"].max()), 2), "scores": scores}


if __name__ == "__main__":
    weeks = load()
    print(len(weeks), "weeks,", weeks["decimal"].min(), "to", weeks["decimal"].max())
    for split in ("shuffled", "chronological"):
        print(split, evaluate(weeks, split))
