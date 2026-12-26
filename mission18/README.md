# Mission 18: check a CO2 forecast before release

**Job.** A small analysis uses NOAA's weekly CO2 record to forecast future weeks and picks the better of two methods. Before release, ask Telegraph three things: is the evaluation valid, did a code change break the loader, and how severe are known vulnerabilities in the old library versions.

**Why it matters.** With weeks shuffled at random, the random forest looks twice as accurate as the linear model. Tested on later weeks, which is what a forecast has to do, it is almost five times worse. The wrong split picks the wrong method.

| Split | Linear, mean error | Random forest, mean error |
|---|---|---|
| Shuffled | 0.70 ppm | 0.36 ppm |
| Past to future | 2.33 ppm | 11.07 ppm |

## Requests (`requests.json`)

| Id | Sent to | Question | Expected |
|---|---|---|---|
| R1 | our regression service | Is the shuffled evaluation valid? | fail |
| R2 | our regression service | Is the past-to-future evaluation valid? | pass |
| R3 | our regression service | Did changing the missing-value code break anything? | fail, 3 tests |
| R4 | our regression service | Is it fixed after restoring the code? | pass |
| C1 | our CVE service | CVE-2022-21797 (joblib 1.1.0) | 9.8 |
| C2 | our CVE service | CVE-2024-5206 (scikit-learn 1.3.2) | 4.7 |
| C3 | our CVE service | CVE-2023-4863 (Pillow 10.0.0) | 8.8 |
| T1 | whichever miner Telegraph ranks first | same as R1 | fail |
| T2 | whichever miner Telegraph ranks first | same as C1 | 9.8 |

## Second set: a methane forecast (`requests-2.json`)

**Job.** Before publishing a model that forecasts global monthly methane 12 months ahead, ask the same three things.

**Why it matters.** With a smoothed column that is only known after the month is measured, the model appears to beat a simple rule. Using only values known 12 months ahead, it is much worse than the rule and should not be published.

| Inputs | Model, mean error | Simple rule, mean error |
|---|---|---|
| Same-month trend (not known in advance) | 2.5 ppb | 4.2 ppb |
| Values 12 and 24 months earlier | 7.8 ppb | 4.2 ppb |

| Id | Sent to | Question | Expected |
|---|---|---|---|
| S1 | our regression service | Is the evaluation with the same-month trend valid? | fail |
| S2 | our regression service | Is the evaluation with earlier values valid? | pass |
| S3 | our regression service | Did changing the loader's column break anything? | fail, 3 tests; 1 was already failing |
| S4 | our regression service | Is it fixed after restoring the column? | pass; 1 still failing as before |
| D1 | our CVE service | CVE-2024-35195 (requests 2.31.0) | 5.6 |
| D2 | our CVE service | CVE-2024-34064 (Jinja2 3.1.3) | 5.4 |
| D3 | our CVE service | CVE-2024-52804 (tornado 6.4.1) | 7.5 |
| U1 | the miner Telegraph chose: our regression service, ranked first | same as S1 | fail |
| U2 | the miner Telegraph chose: `a1-preflight`, ranked second with the same score as the first | same as D3 | 7.5 |

The test that was already failing is real: NOAA's file gives no uncertainty yet for the latest months. The changed column in S3 is a seeded defect, and the library versions are examples with more known vulnerabilities than the one looked up.

## Reproduce

```
python co2.py              # the two evaluations
python make_requests.py    # runs the tests both ways and writes requests.json
python ch4.py              # the methane evaluations
python make_requests_2.py  # the same for requests-2.json
```

Python 3.12 with numpy, pandas, scikit-learn 1.9.0 and pytest.

## What is real and what is staged

- The data, model scores and test results are real output of this code.
- The broken loader is a seeded defect: the missing-value marker -999.99 is changed to -99.99 for one test run.
- `requirements-old.txt` is an example of an old environment, not one we run. C1 to C3 look up one known vulnerability per package; Pillow 10.0.0 has more.
- We run the services that R1 to R4, C1 to C3, S1 to S4 and D1 to D3 are sent to, and Telegraph routed U1 to one of them too. Other miners answered only T1, T2 and U2. We sent every request ourselves, so this is our own use, not independent demand.
- R1, R2, S1, S2 and U1 are judged by a language model that must reach the same verdict twice. R3, R4, S3 and S4 are compared by code.

Data: Lan, X., et al., NOAA Global Monitoring Laboratory, weekly CO2 at Mauna Loa, file created 24 December 2026, https://gml.noaa.gov/ccgg/trends/. The most recent months are preliminary. December 2022 to 4 July 2023 was measured at Maunakea.

Methane: Lan, X., et al., NOAA Global Monitoring Laboratory, global monthly means, file created 16 December 2026, https://gml.noaa.gov/ccgg/trends_ch4/. The last year is subject to change.

## Receipts

Each request, its answer and its receipt: [25 December](evidence/2026-12-25.json) and [26 December 2026](evidence/2026-12-26.json). Each cost $0.01 in test USDC. The paying address and the account balance are left out of these copies.
