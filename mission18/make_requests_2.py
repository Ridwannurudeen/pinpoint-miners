"""Second set: run the methane analysis and both test runs, then write the Telegraph requests from the real output."""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import ch4


def test_run(column):
    out = subprocess.run(
        [sys.executable, "-m", "pytest", "-v", "-p", "no:cacheprovider", "test_ch4.py"],
        capture_output=True, text=True, cwd=os.path.dirname(os.path.abspath(__file__)),
        env={**os.environ, "CH4_COLUMN": column},
    ).stdout
    found = re.findall(r"::(\w+) (PASSED|FAILED|ERROR)", out)
    assert len(found) == 6, out
    return "\n".join(f"{name} {result}" for name, result in found)


with ThreadPoolExecutor() as pool:
    good, bad = pool.map(test_run, ("average", "trend"))
months = ch4.load()
leaky, honest = ch4.evaluate(months, ["trend"]), ch4.evaluate(months, ["ppb_12", "ppb_24"])

goal = ("Check the evaluation of this regression model before we publish it. The purpose is to forecast the global monthly mean of methane 12 months ahead. "
        f"Data: NOAA global monthly methane, {len(months)} months, 1985 to 2026. Linear regression, fitted on the {leaky['train']} months before {ch4.FIRST_TEST_YEAR} and tested on the {leaky['test']} months from {ch4.FIRST_TEST_YEAR} on. ")
rule = f"A simple rule, the value 12 months earlier plus the average yearly growth of the training months, has a mean absolute error of {leaky['baseline_mae_ppb']} ppb on the same test months. "
regression = {
    "S1": goal + "Inputs: the time of year, and NOAA's trend value for the same month that is being forecast. NOAA computes that trend from the monthly measurements, including the month itself. "
          + f"Test result: mean absolute error {leaky['mae_ppb']} ppb. " + rule + "Conclusion: the model forecasts methane 12 months ahead better than the simple rule. Is this evaluation valid?",
    "S2": goal + "Inputs: the time of year, and the measured monthly means 12 and 24 months before the month being forecast. "
          + f"Test result: mean absolute error {honest['mae_ppb']} ppb. " + rule + "Conclusion: on these test months the model is worse than the simple rule, so we will not publish it as an improvement. Is this evaluation valid?",
    "S3": "Did changing the column our methane loader reads cause a regression?\n\nBaseline run (column average):\n" + good
          + "\n\nCurrent run (column changed to trend):\n" + bad,
    "S4": "Did restoring the column our methane loader reads leave any regression?\n\nBaseline run (before the change):\n" + good
          + "\n\nCurrent run (after restoring average):\n" + good,
}
requests = [{"id": k, "tool": "telegraph_ask_miner", "arguments": {"miner": "pinpoint-regression-check", "endpoint": "/regression", "method": "POST", "payload": {"query": q}}} for k, q in regression.items()]
for n, cve in enumerate(("CVE-2024-35195", "CVE-2024-34064", "CVE-2024-52804"), 1):
    requests.append({"id": f"D{n}", "tool": "telegraph_ask_miner", "arguments": {"miner": "pinpoint-cve-score", "endpoint": "/cve", "method": "POST", "payload": {"cve_id": cve}}})
requests.append({"id": "U1", "tool": "telegraph_ask", "arguments": {"intent": "REGRESSION_VERIFY_GENERAL", "params": {"change": regression["S1"]}, "max_budget_usd": 0.01}})
requests.append({"id": "U2", "tool": "telegraph_ask", "arguments": {"intent": "CVE_LOOKUP_CVSS", "question": "What is the CVSS v3 base score of CVE-2024-52804?", "max_budget_usd": 0.01}})
with open("requests-2.json", "w", encoding="utf-8") as f:
    json.dump(requests, f, indent=2)
print("\n\n".join(f"{k}: {q}" for k, q in regression.items()))
