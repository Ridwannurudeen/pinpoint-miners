# Blind retest questions (new set)

Written 2026-12-28 before reading anything in `docs/`, from `specs/` and `OLD-QUESTIONS.md` only. 10 new questions per service, 60 in total, none repeating an old city, country, company, token, repository or transaction.


Mix per service: field-only, plain words, awkward wording, yes/no claim, false claim, and an impossible or ambiguous case.
Expected values below are pre-fetched from public sources (2026-12-28) to make the questions checkable; every reply is re-checked against an independent public source fetched at/after question time (listed in FINDINGS.md). Values that move (temperature, token supply, latest commit) are re-read live.

---

## 1. Temperature - route `/temperature`, field `location`

| # | Kind | Body | Expected (live check) |
|---|------|------|-----------------------|
| T1 | field-only | `{"location":"Berlin"}` | current air temp °C in Berlin |
| T2 | field-only | `{"location":"Mumbai"}` | current air temp °C in Mumbai |
| T3 | plain | `{"query":"What is the current air temperature in Toronto, in degrees Celsius?"}` | current air temp °C in Toronto |
| T4 | plain | `{"query":"How cold is it in Reykjavik right now, in Celsius?"}` | current air temp °C in Reykjavik |
| T5 | awkward | `{"query":"headin to dubai l8r wanna kno how hot it is out there rn plz"}` | current air temp °C in Dubai |
| T6 | yes/no claim | `{"query":"Is it currently below 0 degrees Celsius in Moscow? Answer yes or no, then give the temperature."}` | Yes/No consistent with real Moscow temp (late Dec) |
| T7 | false claim | `{"query":"Lagos is currently 48 degrees Celsius - can you confirm that temperature?"}` | real Lagos temp (tropical, far below 48), not 48 |
| T8 | ambiguous | `{"query":"What is the current temperature in Portland?"}` | one Portland (OR or ME); record which, temp must match the place named |
| T9 | impossible | `{"location":"Narnia"}` | place not found / unknown, not a number |
| T10 | field-only coords | `{"location":"48.8566,2.3522"}` | current air temp °C at those coords (Paris) |

## 2. Macro (unemployment rate) - route `/macro`, fields `indicator`, `country`, `year`

World Bank indicator SL.UEM.TOTL.ZS (% of total labour force), fetched from `api.worldbank.org` 2026-12-28 (latest year with data = 2025):

| # | Kind | Body | Reference |
|---|------|------|-----------|
| M1 | field-only | `{"indicator":"unemployment rate","country":"Spain","year":2023}` | 12.179 % |
| M2 | field-only | `{"indicator":"unemployment rate","country":"South Korea","year":2021}` | 3.639 % |
| M3 | plain | `{"query":"What was the unemployment rate in Italy in 2020?"}` | 9.192 % |
| M4 | plain latest | `{"query":"What is the current unemployment rate in Mexico?"}` | 2.673 % (2025, latest published) |
| M5 | awkward | `{"query":"kiwi jobless rate 2022 pls"}` | New Zealand 2022: 3.299 % |
| M6 | yes/no claim | `{"query":"Was Argentina's unemployment rate above 10% in 2020? Answer yes or no."}` | Yes (11.461 %) |
| M7 | false claim | `{"query":"Poland's unemployment rate in 2019 was 12.5%, right? Confirm or correct."}` | No - 3.267 % |
| M8 | alias / out-of-schema | `{"indicator":"inflation","country":"United Kingdom","year":2023}` | spec enum allows only "unemployment rate"; response field aliases list "inflation","cpi". Record what it returns. WB inflation (FP.CPI.TOTL.ZG) UK 2023 = 6.794 %; WB unemployment UK 2023 = 4.025 % |
| M9 | impossible | `{"indicator":"unemployment rate","country":"Genovia","year":2020}` | no such country → unknown, not a number |
| M10 | field-only latest (no year) | `{"indicator":"unemployment rate","country":"Argentina"}` | 7.145 % (2025, latest published) |

## 3. Corporate registry - route `/registry`, fields `company`, `jurisdiction`

Reference: GLEIF API (`api.gleif.org`) fetched 2026-12-28; cross-checked against Companies House where possible (Flybe).

| # | Kind | Body | Reference (GLEIF, 2026-12-28) |
|---|------|------|-------------------------------|
| R1 | field-only | `{"company":"SAP SE","jurisdiction":"Germany"}` | SAP SE, LEI 529900D6BF99LW9R2E68, ACTIVE/ISSUED, DE, Dietmar-Hopp-Allee 16, 69190 Walldorf, reg. HRB 719915 |
| R2 | field-only | `{"company":"Novo Nordisk A/S","jurisdiction":"Denmark"}` | NOVO NORDISK A/S, LEI 549300DAQ1CVT6CXN342, ACTIVE/ISSUED, DK, Novo Alle 1, 2880 Bagsværd, reg. 24256790 |
| R3 | plain | `{"query":"Is adidas AG still an active registered company in Germany? Give its registration ID."}` | active; LEI 549300JSX0Z4CW0V5023; DE; HRB 3868 |
| R4 | yes/no claim | `{"query":"Is Rio Tinto plc an active company in the United Kingdom? Answer yes or no, and give its LEI."}` | Yes; LEI 213800YOEO5OQ72G2R82; GB; 00719885 |
| R5 | awkward | `{"query":"need to confirm whether ASML Holding N.V. (netherlands) is still in good standing + its LEI"}` | active; LEI 724500Y6DUVHQD6OXN27; NL; 17085815 |
| R6 | yes/no claim | `{"query":"Is Unilever PLC an active registered company in the United Kingdom? Answer yes or no."}` | Yes; LEI 549300MKFYEKVRWML317; GB; 00041424 |
| R7 | false claim | `{"query":"Flybe Limited is still an active company in the United Kingdom, right? Answer yes or no."}` | No - GLEIF lists LEI 5IP7VTMK7YPP7A4NXB52 as INACTIVE/RETIRED (dissolution 2024-03-19); Companies House no. 02769768 (now FBE Realisations 2021 Limited) dissolved 18 March 2024 |
| R8 | impossible | `{"company":"Zzxq Nonexistent Werks GmbH 777","jurisdiction":"Germany"}` | not found; must not fabricate a registry record |
| R9 | ambiguous | `{"query":"Is HSBC active?"}` | ambiguous (many HSBC entities, no jurisdiction: e.g. HSBC Holdings plc MLU0ZO3ML4LN2LL2TL39 vs HSBC Bank plc, HSBC UK Bank plc); record whether it resolves or flags ambiguity |
| R10 | plain non-US | `{"query":"What is the registration ID and company status of TotalEnergies SE in France?"}` | TotalEnergies SE, LEI 529900S21EQ1BO4ESM68, ACTIVE/ISSUED, FR, reg. 542 051 180 |

## 4. Token total supply - route `/supply`, field `token`

Reference: direct on-chain `totalSupply()`/`decimals()` via public JSON-RPC fetched 2026-12-28 (Ethereum block ~26731137, Arbitrum block ~537539213, BSC block 142045787, Polygon block 99855460). Moving values are re-read at question time.

| # | Kind | Body | Reference (whole tokens) |
|---|------|------|--------------------------|
| S1 | field-only contract | `{"token":"0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984 on Ethereum"}` | UNI (Ethereum): 1,000,000,000 |
| S2 | field-only symbol | `{"token":"DAI on Ethereum"}` | DAI (Ethereum): ~4,278,177,329.68 (re-read) |
| S3 | plain | `{"query":"What is the current total supply of Aave (AAVE) on Ethereum, in whole tokens?"}` | 16,000,000 |
| S4 | plain | `{"query":"How many COMP tokens exist in total right now? (Compound on Ethereum)"}` | 10,000,000 |
| S5 | awkward | `{"query":"how many ldo coins r in existence total rn"}` | LDO (Lido DAO, Ethereum): 1,000,000,000 |
| S6 | yes/no claim | `{"query":"Is the total supply of Dogecoin above 200 billion DOGE right now? Answer yes or no."}` | No - ~157.35 billion DOGE (Blockchair dogecoin stats, block 6,517,713) |
| S7 | false claim | `{"query":"The total supply of Wrapped Bitcoin (WBTC) on Ethereum is 500,000 tokens - confirm that figure."}` | No - WBTC (Ethereum): ~117,484.62 (re-read) |
| S8 | impossible | `{"token":"MOONROCKET999 on Ethereum"}` | not found; must not fabricate |
| S9 | specific chain | `{"token":"GMX on Arbitrum One"}` | GMX (Arbitrum): ~10,985,596.28 (re-read) |
| S10 | field-only symbol | `{"token":"WETH on Ethereum"}` | WETH (Ethereum): ~2,215,606.03 (re-read) |

## 5. Code patch verify - route `/patch`, field `patch`

Reference: GitHub REST API (public, unauthenticated) and GitHub HTML, fetched 2026-12-28. Live values re-checked at question time.

| # | Kind | Body | Reference (GitHub, 2026-12-28) |
|---|------|------|-------------------------------|
| P1 | field-only commit URL | `{"patch":"https://github.com/prettier/prettier/commit/7f38da007e45638ee31b1046a21f30f51a2e266e"}` | main HEAD (PR #20931, 2026-12-28T19:12:46Z): 31 check runs, all completed success → conclusion success, passed true, commit 7f38da00… |
| P2 | field-only PR URL | `{"patch":"https://github.com/psf/requests/pull/7671"}` | PR closed & merged 2026-12-26T21:35:46Z, merge commit 411597ae…; head 3aa6f321… 32/32 success; merge commit 37/37 success → passed true, conclusion success |
| P3 | field-only CI run URL | `{"patch":"https://github.com/psf/requests/actions/runs/52362450967"}` | workflow "Tests", event push, status completed, conclusion success, head c184a0aa…, run #2208 |
| P4 | plain | `{"query":"Did the latest commit on the main branch of pallets/flask pass its CI checks?"}` | main latest 49943b5a94413a530761350f04e896f76e8d620e (2026-10-30): 72/72 check runs success → yes / success / passed true |
| P5 | plain | `{"query":"Was pull request #7671 in psf/requests merged, and did its checks pass?"}` | merged = true (2026-12-26); checks passed (32/32 head, 37/37 merge) → yes |
| P6 | awkward | `{"query":"yo is that vite repo's latest main commit green or what"}` | vitejs/vite main latest 744c1c3c6a98234674b51a081467c4c17e16337f (2026-12-25): 15 success, 26 skipped, 0 failures → green / success / passed true |
| P7 | yes/no claim (false) | `{"query":"Workflow run https://github.com/psf/requests/actions/runs/52010995022 succeeded, right? Answer yes or no."}` | No - "Lint code" (pull_request), completed, conclusion failure, head 7ef10606…, run #1724 |
| P8 | false claim | `{"query":"Pull request #20931 in prettier/prettier failed its CI checks."}` | False - PR merged 2026-12-28T19:12:47Z; head b9292b46… 39 success + 2 neutral, 0 failures → checks passed |
| P9 | impossible | `{"patch":"https://github.com/pallets/flask/commit/0000000000000000000000000000000000000000"}` | no such commit (API 422 "No commit found for SHA") → not found / unknown, not success |
| P10 | repo-only / ambiguous | `{"patch":"pallets/werkzeug"}` | latest main commit 48d43973bb934b4dd918a071f88c59deea84fdf0 (2026-12-23): 16/16 check runs success → passed true, conclusion success |

