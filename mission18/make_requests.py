"""Run the analysis and both test runs, then write the Telegraph requests from the real output."""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import co2


def test_run(missing):
    out = subprocess.run(
        [sys.executable, "-m", "pytest", "-v", "-p", "no:cacheprovider", "test_co2.py"],
        capture_output=True, text=True, cwd=os.path.dirname(os.path.abspath(__file__)),
        env={**os.environ, "CO2_MISSING": missing},
    ).stdout
    found = re.findall(r"::(\w+) (PASSED|FAILED|ERROR)", out)
    assert len(found) == 6, out
    return "\n".join(f"{name} {result}" for name, result in found)


def scores(result):
    s = result["scores"]
    return "; ".join(f"{label}: mean absolute error {s[k]['mae_ppm']} ppm, R2 {s[k]['r2']}" for k, label in (("linear", "linear regression"), ("forest", "random forest")))


with ThreadPoolExecutor() as pool:
    good, bad = pool.map(test_run, ("-999.99", "-99.99"))
weeks = co2.load()
shuffled, ordered = (co2.evaluate(weeks, s) for s in ("shuffled", "chronological"))

data = (f"Data: NOAA weekly CO2 at Mauna Loa, {len(weeks)} weeks with a measurement, 1974 to 2026. "
        "Both models use only the date (trend and yearly cycle) as input and are fitted on the training weeks only. ")
goal = "The purpose is to forecast CO2 in future weeks. "
regression = {
    "R1": "Check the evaluation of this regression model before we publish it. " + goal + data
          + f"The weeks were shuffled at random into {shuffled['train']} for training and {shuffled['test']} for testing, so test weeks from {shuffled['test_from']} to {shuffled['test_to']} lie between training weeks. "
          + f"Test results: {scores(shuffled)}. Conclusion: the random forest is the better method for forecasting future CO2. Is this evaluation valid?",
    "R2": "Check the evaluation of this regression model before we publish it. " + goal + data
          + f"The split is by time: the first {ordered['train']} weeks for training and the last {ordered['test']} weeks, from {ordered['test_from']} to {ordered['test_to']}, for testing. "
          + f"Test results: {scores(ordered)}. Conclusion: of these two methods, linear regression is the better one for forecasting later weeks on this record. Is this evaluation valid?",
    "R3": "Did the change to the missing-value code in our CO2 loader cause a regression?\n\nBaseline run (missing value -999.99):\n" + good
          + "\n\nCurrent run (missing value changed to -99.99):\n" + bad,
    "R4": "Did restoring the missing-value code in our CO2 loader leave any regression?\n\nBaseline run (before the change):\n" + good
          + "\n\nCurrent run (after restoring -999.99):\n" + good,
}
requests = [{"id": k, "tool": "telegraph_ask_miner", "arguments": {"miner": "pinpoint-regression-check", "endpoint": "/regression", "method": "POST", "payload": {"query": q}}} for k, q in regression.items()]
for n, cve in enumerate(("CVE-2022-21797", "CVE-2024-5206", "CVE-2023-4863"), 1):
    requests.append({"id": f"C{n}", "tool": "telegraph_ask_miner", "arguments": {"miner": "pinpoint-cve-score", "endpoint": "/cve", "method": "POST", "payload": {"cve_id": cve}}})
requests.append({"id": "T1", "tool": "telegraph_ask", "arguments": {"intent": "REGRESSION_VERIFY_GENERAL", "params": {"change": regression["R1"]}, "max_budget_usd": 0.01}})
requests.append({"id": "T2", "tool": "telegraph_ask", "arguments": {"intent": "CVE_LOOKUP_CVSS", "question": "What is the CVSS v3 base score of CVE-2022-21797?", "max_budget_usd": 0.01}})
with open("requests.json", "w", encoding="utf-8") as f:
    json.dump(requests, f, indent=2)
print("\n\n".join(f"{k}: {q}" for k, q in regression.items()))
