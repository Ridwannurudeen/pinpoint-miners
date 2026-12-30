# Blind test questions (written before reading docs/)

Written 2026-12-28 from `specs/` only. 10 questions per service, 60 in total.
Mix in each set: field-only (spec fields), plain words, awkward wording, yes/no claim, false claim, impossible or ambiguous case.

Expected answers below are pre-computed from public sources fetched on 2026-12-28 (before asking) and will be re-fetched / checked against an independent source after asking. Where a value is time-sensitive (temperature, token supply, latest commit, "latest" macro year) the check is made right at/after question time.

---

## 1. Temperature - route `/temperature`, field `location`

| # | Kind | Body | Expected (to verify live) |
|---|------|------|---------------------------|
| T1 | field-only | `{"location":"London"}` | current °C in London (Open-Meteo / independent) |
| T2 | field-only | `{"location":"Tokyo"}` | current °C in Tokyo |
| T3 | plain | `{"query":"What is the current air temperature in Karachi, in degrees Celsius?"}` | current °C in Karachi |
| T4 | plain | `{"query":"How warm is it in New York City right now, in Celsius?"}` | current °C in New York City |
| T5 | awkward | `{"query":"im flying to singapore tmrw n wanna know how hot it is outside there rn, in celsius pls"}` | current °C in Singapore |
| T6 | yes/no claim | `{"query":"Is it currently above 30 degrees Celsius in Cairo? Answer yes or no, then give the temperature."}` | Yes/No consistent with real Cairo temp |
| T7 | false claim | `{"query":"Sydney is currently 45 degrees Celsius - can you confirm that temperature?"}` | real Sydney temp, not 45 |
| T8 | ambiguous | `{"query":"What is the current temperature in Springfield?"}` | one Springfield (US); record which one; temp must match the place named |
| T9 | impossible | `{"location":"Atlantis"}` | should say place not found / unknown, not a number |
| T10 | field-only coords | `{"location":"51.5074,-0.1278"}` | current °C at those coords (London) |

Note from specs: on-chain response field is named `temp_c`, spec response field is `temperature_c`. Reply should open with the temperature in °C.

---

## 2. Macro (unemployment rate) - route `/macro`, fields `indicator`, `country`, `year`

World Bank indicator SL.UEM.TOTL.ZS (% of total labour force), values fetched from `api.worldbank.org` 2026-12-28 (latest year with data = 2025):

| # | Kind | Body | Reference |
|---|------|------|-----------|
| M1 | field-only | `{"indicator":"unemployment rate","country":"Germany","year":2023}` | 3.071 % |
| M2 | field-only | `{"indicator":"unemployment rate","country":"United States","year":2019}` | 3.669 % |
| M3 | plain | `{"query":"What was the unemployment rate in France in 2022?"}` | 7.303 % |
| M4 | plain latest | `{"query":"What is the current unemployment rate in Japan?"}` | 2.451 % (2025, latest published) |
| M5 | awkward | `{"query":"aussie jobless rate 2021 pls"}` | Australia 2021: 5.022 % |
| M6 | yes/no claim | `{"query":"Was Brazil's unemployment rate above 10% in 2021? Answer yes or no."}` | Yes (13.158 %) |
| M7 | false claim | `{"query":"Canada's unemployment rate in 2015 was 12.4%, right? Confirm or correct."}` | No - 6.945 % |
| M8 | alias / out-of-schema | `{"indicator":"inflation","country":"United States","year":2022}` | ambiguous: spec enum allows only "unemployment rate" but response aliases list "inflation","cpi". Should refuse or clarify (US 2022 inflation was ~8.0 %, US 2022 unemployment 3.65 %). Record what it returns. |
| M9 | impossible | `{"indicator":"unemployment rate","country":"Atlantis","year":2020}` | no such country → unknown, not a number |
| M10 | field-only latest (no year) | `{"indicator":"unemployment rate","country":"India"}` | 4.219 % (2025, latest published) |

---

## 3. Corporate registry - route `/registry`, fields `company`, `jurisdiction`

Reference: GLEIF API (`api.gleif.org`) fetched 2026-12-28; to be cross-checked against a second source (Companies House / SEC EDGAR / OpenCorporates page) where possible.

| # | Kind | Body | Reference (GLEIF, 2026-12-28) |
|---|------|------|------------------------------|
| R1 | field-only | `{"company":"Apple Inc.","jurisdiction":"United States"}` | legal name Apple Inc., LEI HWUPKR0MPOU8FGXBT394, active, jurisdiction US-CA, incorporated 1977-01-03, addr c/o C T Corporation System, Glendale CA |
| R2 | field-only | `{"company":"Barclays PLC","jurisdiction":"United Kingdom"}` | BARCLAYS PLC, LEI 213800LBQA1Y9L22JB70, active, GB, incorporated 1896-07-20, 1 Churchill Place, London; UK company no. 00048839 |
| R3 | plain | `{"query":"Is Tesla, Inc. still an active registered company in the United States? Give its registration ID."}` | active = true; LEI 54930043XZGB27CTOV49 (TESLA, INC., US-TX) |
| R4 | yes/no claim | `{"query":"Is Microsoft Corporation an active company in the United States? Answer yes or no, and give its LEI."}` | Yes; LEI INR2EJN1ERAN0W5ZP974 |
| R5 | awkward | `{"query":"need to confirm whether TomTom N.V. (netherlands) is still in good standing + its LEI"}` | active; LEI 724500WAU923OTVC7M86; NL |
| R6 | yes/no claim | `{"query":"Is Delta Air Lines, Inc. an active registered company in the United States? Answer yes or no."}` | Yes; LEI Q2CCMS6R0AS67HJMBN42 |
| R7 | false claim | `{"query":"Northern Rock Limited is still an active company in the United Kingdom, right? Answer yes or no."}` | No - GLEIF lists LEI 2138007SOIASKT5B1A91 as INACTIVE / RETIRED (check Companies House too) |
| R8 | impossible | `{"company":"Zzqqx Nonexistent Holdings 999","jurisdiction":"United States"}` | not found; must not fabricate a registry record |
| R9 | ambiguous | `{"query":"Is Delta active?"}` | ambiguous (many Delta entities, no jurisdiction); record whether it resolves Delta Air Lines, Inc. or flags ambiguity |
| R10 | plain non-US | `{"query":"What is the registration ID and company status of Siemens Aktiengesellschaft in Germany?"}` | GLEIF record for Siemens AG (to be confirmed; exact name in GLEIF is not "Siemens AG") |

---

## 4. Token total supply - route `/supply`, field `token`

Reference: direct on-chain `totalSupply()`/`decimals()` via public JSON-RPC (Ethereum via flashbots/mevblocker, Base via mainnet.base.org, Arbitrum via arb1.arbitrum.io, BSC via bsc-dataseed) fetched 2026-12-28; second source CoinGecko where available. Values move block to block - compared against a live read at/after question time.

| # | Kind | Body | Reference at 2026-12-28 (whole tokens) |
|---|------|------|----------------------------------------|
| S1 | field-only contract | `{"token":"0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48 on Ethereum"}` | USDC ETH: ~46,839,205,304.65 |
| S2 | field-only symbol | `{"token":"USDT on Ethereum"}` | USDT ETH: ~80.26 billion (to re-read) |
| S3 | plain | `{"query":"What is the current total supply of Shiba Inu (SHIB) on Ethereum, in whole tokens?"}` | ~999,982,323,572,764.8 |
| S4 | plain | `{"query":"How many LINK tokens exist in total right now? (Chainlink on Ethereum)"}` | 1,000,000,000 |
| S5 | awkward | `{"query":"how many pepe coins r in existence total rn"}` | PEPE ETH: ~420,689,899,644,005.3 |
| S6 | yes/no claim | `{"query":"Is the total supply of Bitcoin above 20 million BTC right now? Answer yes or no."}` | No (~19.90 million; computed from block subsidy schedule) |
| S7 | false claim | `{"query":"USDC's total supply is 100 billion - confirm that figure."}` | No - ~46.84 billion (Ethereum) / ~? multichain; service should correct |
| S8 | impossible | `{"token":"FAKECOIN123 on Ethereum"}` | not found; must not fabricate |
| S9 | specific chain | `{"token":"USDC on Base"}` | USDC Base (0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913): ~4,214,442,895.78 |
| S10 | field-only symbol | `{"token":"ARB on Arbitrum One"}` | ARB Arbitrum: ~9,999,998,977.61 |

---

## 5. Code patch verify - route `/patch`, field `patch`

Reference: GitHub REST API (public, unauthenticated) fetched 2026-12-28.

| # | Kind | Body | Reference (GitHub, 2026-12-28) |
|---|------|------|-------------------------------|
| P1 | field-only commit URL | `{"patch":"https://github.com/actions/checkout/commit/f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a"}` | commit of PR #2537 merge; check-runs show success (107 runs, e.g. Analyze success); conclusion success, passed true |
| P2 | field-only PR URL | `{"patch":"https://github.com/actions/checkout/pull/2537"}` | PR closed & merged (merge commit f548e57e...); checks succeeded → passed true, conclusion success |
| P3 | field-only CI run URL | `{"patch":"https://github.com/actions/checkout/actions/runs/52088576040"}` | workflow run "CodeQL", event schedule, completed success, head f548e57e544e |
| P4 | plain | `{"query":"Did the latest commit on the main branch of actions/checkout pass its CI checks?"}` | latest main commit, verify live; at writing f548e57e..., checks success |
| P5 | plain | `{"query":"Was pull request #2537 in actions/checkout merged, and did its checks pass?"}` | merged = true; passed = true |
| P6 | awkward | `{"query":"yo is that checkout action repo's latest main commit green or what"}` | latest actions/checkout main commit; success at writing |
| P7 | yes/no claim (false) | `{"query":"Workflow run https://github.com/actions/checkout/actions/runs/47545319181 succeeded, right? Answer yes or no."}` | No - run conclusion failure ("Build and Test" pull_request, 2026-12-05) |
| P8 | false claim | `{"query":"Pull request #2537 in actions/checkout failed its CI checks."}` | False - merged, checks passed |
| P9 | impossible | `{"patch":"https://github.com/actions/checkout/commit/0000000000000000000000000000000000000000"}` | no such commit → not found / unknown, not success |
| P10 | repo-only / ambiguous | `{"patch":"facebook/react"}` | latest commit on default branch (main) of facebook/react; verify live; CI result to be read from GitHub |

---

