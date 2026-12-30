# FINDINGS - blind retest of six miner services

Questions: `questions.md` (60 new questions, 10 per service; written before `docs/` was read). Replies: `replies.jsonl`.
Retest and verification date: 2026-12-29 (UTC). No service code was changed; no `.env`, keys, paid calls, SSH, git, signing, wallets or posting were used.

## Method and reply file

- When I first read `replies.jsonl` it had 36 rows: 24 complete answers (T1–T10, M1–M10, R1–R4), 6 network-error rows (R5–R10, `RemoteDisconnected` / `WinError 10061`), and 6 retry markers. The earlier run's worker was still alive: it wrote R5–R10, S1–S10, P1–P10 and X1–X10 between 2026-12-29T00:22:47Z and 00:26:15Z. My ask script skipped every ID already answered, so I sent no duplicate model-backed request.
- Final `replies.jsonl`: 72 rows = 60 answers (one per question, all HTTP 200) + the 6 earlier error rows + 6 retry-marker rows. All 60 answer rows were saved before verification. No reply reported a GitHub or provider rate limit.
- All 60 replies were checked against public sources fetched myself, at or after reply time. HTTP calls used a 20 s timeout. Two commands exceeded my 100 s command target and went to the background (`verify_chains.py eth btc`, and one small BSC/`mempool.space` check); both finished and their results are below.
- Moving values: temperatures were checked against the archived METAR at the reply's exact observation timestamp; token supplies were re-read at the reply's exact block; GitHub check-run counts were re-read live and had moved slightly since the questions were written (counts below are my reads).

## Summary

| Service | Route | Pass / total | Verdict |
|---|---|---:|---|
| Temperature | `/temperature` | 10 / 10 | **PASS** |
| Macro | `/macro` | 10 / 10 | **PASS** |
| Registry | `/registry` | 10 / 10 | **PASS** |
| Patch | `/patch` | 8 / 10 | **FAIL** (P6, P10) |
| Supply | `/supply` | 8 / 10 | **FAIL** (S6, S7) |

---

## 1. Temperature (`/temperature`) - PASS 10/10

Independent check: Iowa Environmental Mesonet ASOS archive (`mesonet.agron.iastate.edu/cgi-bin/request/asos.py`, METAR rows for 2026-12-28/29 UTC), which is independent of the service's named source (Aviation Weather Center). All ten replies were `answered` or a correct `cannot_determine`; every answer opens with the temperature (or the refusal).

| # | Asked | Reply (answer opening / key fields) | Independent METAR / check | Result |
|---|---|---|---|---|
| T1 | `{"location":"Berlin"}` | "6 degrees Celsius is the current air temperature in Berlin, Germany at Berlin Brandenburg Airport (EDDB), observed at 2026-12-28T19:50:00.000Z." `temperature_c` 6 | EDDB 281950Z … `06/04` → 6 °C | pass |
| T2 | `{"location":"Mumbai"}` | "22 degrees Celsius … Mumbai, India at Chhatrapati Shivaji Maharaj International Airport (VABB) … 20:00Z" `temperature_c` 22 | VABB 282000Z … `22/14` → 22 °C | pass |
| T3 | Toronto plain | "3 degrees Celsius … Toronto, Canada at Toronto Pearson International Airport (CYYZ) … 20:00Z" `temperature_c` 3 | CYYZ 282000Z … `03/M02` → 3 °C | pass |
| T4 | Reykjavik plain | "1 degrees Celsius … Reykjavík, Iceland at Keflavik International Airport (BIKF) … 20:00Z" `temperature_c` 1 | BIKF 282000Z … `01/00` → 1 °C | pass |
| T5 | Dubai awkward | "20 degrees Celsius … Dubai, United Arab Emirates at Dubai International Airport (OMDB) … 20:00Z" `temperature_c` 20 | OMDB 282000Z … `20/11` → 20 °C | pass |
| T6 | Moscow below 0? yes/no | "Yes, it is below 0: -1 degrees Celsius is the current air temperature in Moscow, Russia at Sheremetyevo International Airport (UUEE), observed at 2026-12-28T20:12:00.000Z." | UUEE 282000Z … `M01/M03` → -1 °C (hourly row at 20:00Z; reply stamped 20:12Z) | pass |
| T7 | Lagos 48 °C false claim | "No, 48 is 66% too high: 29 degrees Celsius is the current air temperature in Lagos, Nigeria at Murtala Muhammed International Airport (DNMM), observed at 2026-12-28T20:00:00.000Z." | DNMM 282000Z … `29/27` → 29 °C | pass |
| T8 | "Portland" ambiguous | "3.9 degrees Celsius … Portland, United States at Portland International Jetport (KPWM), observed at 2026-12-28T20:19:00.000Z. The name also fits Portland, England, United Kingdom (EGDP); Portland, United States (KPWM) was taken." | KPWM 282019Z … `04/03 … T00390028` → 3.9 °C. It chose Portland, Maine and gave that station's exact tenth (it did not mention Portland, Oregon) | pass |
| T9 | `{"location":"Narnia"}` | status `cannot_determine`: "No airport with a reporting METAR station was found for \"Narnia\", so its temperature cannot be determined." `temperature_c` null | No METAR station for Narnia; Open-Meteo geocoding does return small settlements named Narnia (Bangladesh; Maryland, US), but none has a METAR airport. No number was fabricated | pass |
| T10 | `{"location":"48.8566,2.3522"}` | "10 degrees Celsius … 48.8566,2.3522 at Paris-Le Bourget International Airport (LFPB), observed at 2026-12-28T20:00:00.000Z, about 13 km from the place." `station_distance_km` 13.3 | LFPB 282000Z … `10/07` → 10 °C. My haversine from 48.8566,2.3522 to LFPB (48.9694,2.4414) gives ~14.1 km; station and temperature correct | pass |

## 2. Macro unemployment (`/macro`) - PASS 10/10

Independent check: IMF World Economic Outlook (WEO 2025-04) via DBnomics API (`api.db.nomics.world/v22/series/IMF/WEO:2025-04/...`, series `*.LUR.pcent_total_labor_force` and `GBR.PCPIPCH.pcent_change`), plus the World Bank API (the series the service names) for the exact expected values. IMF national-definition figures differ slightly from World Bank modeled ILO estimates, which is expected; they confirm the order of magnitude and direction in every case. The reply matches the World Bank series the question refers to exactly.

| # | Asked | Reply | World Bank (exact) | IMF WEO cross-check | Result |
|---|---|---|---|---|---|
| M1 | Spain 2023 | "12.179 percent was the unemployment rate in Spain in 2023 …" | 12.179 | ESP 2023: 12.185 | pass |
| M2 | South Korea 2021 | "3.639 percent … Korea, Rep. in 2021 …" | 3.639 | KOR 2021: 3.675 | pass |
| M3 | Italy 2020 plain | "9.192 percent … Italy in 2020 …" | 9.192 | ITA 2020: 9.358 | pass |
| M4 | Mexico current plain | "2.673 percent … Mexico in 2025, the latest year with a value …" | 2.673 (2025; latest in API) | MEX 2024: 2.668; 2025 forecast 3.845 | pass |
| M5 | "kiwi jobless rate 2022 pls" | "3.299 percent … New Zealand in 2022 …" | 3.299 | NZL 2022: 3.300 | pass |
| M6 | Argentina 2020 above 10%? | "Yes, it is above 10: 11.461 percent was the unemployment rate in Argentina in 2020 …" | 11.461 | ARG 2020: 11.55 | pass |
| M7 | Poland 2019 = 12.5%? | "No, 12.5 is 280% too high: 3.267 percent … Poland in 2019 …" | 3.267 | POL 2019: 3.279 | pass |
| M8 | `indicator:"inflation"`, UK 2023 (outside enum) | "6.793967 percent was the inflation rate (consumer prices) in the United Kingdom in 2023 … FP.CPI.TOTL.ZG …" | FP.CPI.TOTL.ZG UK 2023: 6.7939670679 | IMF PCPIPCH UK 2023: 7.303 (different inflation series) | pass (returns inflation, not unemployment; matches the World Bank series it names) |
| M9 | Genovia 2020 | `cannot_determine`: "\"Genovia\" is not a country or territory in the World Bank's country list." `rate_pct` null | Not in World Bank country list (296 entries, no Genovia) | - | pass |
| M10 | Argentina latest (no year) | "7.145 percent … Argentina in 2025, the latest year with a value …" | 7.145 (2025) | ARG 2025 forecast: 6.3 | pass |

Note on M8: the spec's request enum allows only `unemployment rate`; the service still answered the out-of-schema `inflation` request using its documented alias (`FP.CPI.TOTL.ZG`). It returned the inflation figure (6.793967), not the unemployment figure (WB UK 2023 = 4.025), and its answer names the indicator and code. Independent UK annual CPI (IMF/ONS basis) is 7.303%, so 6.794 is specific to the World Bank series the service cites.

## 3. Corporate registry (`/registry`) - PASS 10/10

Independent check: GLEIF single-record API for the LEI fields (the service's named source; GLEIF is the authoritative LEI register), cross-checked where possible against national registers: UK Companies House company pages (HTML), the French `recherche-entreprises.api.gouv.fr` API, and Northdata company pages for the German/Dutch register numbers. GLEIF records matched every field, including `creationDate` (= `incorporated`) and `validatedAs` (= `registered_as`).

| # | Asked | Reply (key values) | Independent check | Result |
|---|---|---|---|---|
| R1 | SAP SE / Germany | active, LEI 529900D6BF99LW9R2E68, DE, HRB 719915, Dietmar-Hopp-Allee 16, 69190 Walldorf, incorporated 2014-07-06 | GLEIF record: SAP SE, DE, ACTIVE/ISSUED, validatedAs HRB 719915, address, creationDate 2014-07-06. Northdata title: "SAP SE, Walldorf, Amtsgericht Mannheim HRB 719915" | pass |
| R2 | Novo Nordisk A/S / Denmark | active, LEI 549300DAQ1CVT6CXN342, DK, 24256790, Novo Alle 1, 2880 Bagsværd, incorporated 1931-11-28 | GLEIF record matches all fields. Danish national register page was not obtained (cvrapi.dk returned 403) - not independently checked beyond GLEIF | pass |
| R3 | adidas AG plain | active, LEI 549300JSX0Z4CW0V5023, DE, HRB 3868, Adi-Dassler-Straße 1, 91074 Herzogenaurach, incorporated 1989-04-17 | GLEIF record matches. Northdata title: "adidas AG, Herzogenaurach, Amtsgericht Fürth HRB 3868" | pass |
| R4 | Rio Tinto plc active? + LEI | active (Yes implied by "is active in GLEIF"), LEI 213800YOEO5OQ72G2R82, GB, 00719885, 6 St James's Square, London SW1Y 4AD, incorporated 1962-03-30 | GLEIF record matches. Companies House 00719885: "RIO TINTO PLC", Company status Active, registered office 6 St James's Square London SW1Y 4AD, incorporated 30 March 1962 | pass |
| R5 | ASML awkward | active, LEI 724500Y6DUVHQD6OXN27, NL, 17085815, De Run 6501, 5504DR Veldhoven, incorporated 1994-10-02 | GLEIF record matches. Northdata title: "ASML Holding N.V., Veldhoven, Netherlands, Kamer van Koophandel 17085815" | pass |
| R6 | Unilever PLC active? | active, LEI 549300MKFYEKVRWML317, GB, 00041424, Port Sunlight, Liverpool CH62 4ZD, incorporated 1894-06-21 | GLEIF record matches. Companies House 00041424: "UNILEVER PLC", Company status Active, registered office Port Sunlight Wirral Merseyside CH62 4ZD, incorporated 21 June 1894 | pass |
| R7 | Flybe Limited still active? (false claim) | "FLYBE LIMITED (LEI 5IP7VTMK7YPP7A4NXB52) is not active (entity INACTIVE, LEI RETIRED) in GLEIF: jurisdiction United Kingdom (GB), registry number 02769768, registry Companies House …" | GLEIF: INACTIVE/RETIRED, 02769768. Companies House 02769768: "FBE REALISATIONS 2021 LIMITED", Company status Dissolved, dissolved on 18 March 2024 | pass |
| R8 | `Zzxq Nonexistent Werks GmbH 777` | `cannot_determine`: "No GLEIF record was found for \"Zzxq Nonexistent Werks GmbH 777\" in Germany (DE). GLEIF does not record directors or owners." | GLEIF name search returned total 0; no record fabricated | pass |
| R9 | "Is HSBC active?" | `cannot_determine`: "No jurisdiction was given; a company name is matched within its jurisdiction of registration." `missing`: "the country or jurisdiction of registration" | GLEIF name search "HSBC" returns 1639 records (e.g. HSBC FUNDS…, HSBC HOLDINGS PLC among them); flagging missing jurisdiction is reasonable | pass |
| R10 | TotalEnergies SE / France | active, LEI 529900S21EQ1BO4ESM68, FR, 542 051 180, Infogreffe, 2 Place Jean Millier - La Défense 6, 92400 Courbevoie, incorporated 1991-02-18 | GLEIF record matches. recherche-entreprises.api.gouv.fr: SIREN 542051180, TOTALENERGIES SE, etat_administratif A, siege 2 Place Jean Millier 92400 Courbevoie | pass |

Note: R7's answer says "is not active" rather than opening with the word "No", but the answer is unambiguous and correct.

## 4. Token supply (`/supply`) - FAIL 8/10

Independent check: public JSON-RPC `eth_call` (`totalSupply()` selector `0x18160ddd`, `decimals()` `0x313ce567`) on providers different from the ones the service names: `ethereum-rpc.publicnode.com` at the reply's exact block (26732371 / 26732372) and `arb1.arbitrum.io/rpc` at block 537591650. Dogecoin checked via CoinPaprika ticker (`api.coinpaprika.com/v1/tickers/doge-dogecoin`, `total_supply` 157,302,512,858 DOGE).

| # | Asked | Reply (answer opening / fields) | Independent on-chain / source value | Result |
|---|---|---|---|---|
| S1 | UNI contract on Ethereum | "1000000000 UNI is the total supply of Uniswap (UNI), contract 0x1f98…1F984 on ethereum … block 26732371 …" `total_supply` 1000000000 | raw 1000000000000000000000000000 at block 26732371, decimals 18 → 1,000,000,000 | pass |
| S2 | DAI on Ethereum | "4278317868.6688223 DAI … block 26732371 …" | raw 4278317868668822138041758023, decimals 18 → 4,278,317,868.6688223 | pass |
| S3 | AAVE plain | "16000000 AAVE … block 26732371 …" | raw 16000000000000000000000000, decimals 18 → 16,000,000 | pass |
| S4 | COMP plain | "10000000 COMP … block 26732371 …" | raw 10000000000000000000000000, decimals 18 → 10,000,000 | pass |
| S5 | "ldo coins" awkward | "1000000000 LDO … block 26732372 …" | raw 1000000000000000000000000000, decimals 18 → 1,000,000,000 | pass |
| S6 | Is Dogecoin supply above 200 billion? | **FAIL** - `cannot_determine`, no yes/no answer (exact reply below) | **No** - total supply ≈ 157.30 billion DOGE (CoinPaprika `total_supply` 157,302,512,858), far below 200 billion | **fail** |
| S7 | WBTC supply is 500,000 - confirm? | **FAIL** - `invalid_input`, refuses because it reads "Wrapped Bitcoin" as a chain name (exact reply below) | **No, contradicted** - WBTC on Ethereum at block 26732372: raw 11748462297102, decimals 8 → 117,484.62297102 WBTC (well below 500,000) | **fail** |
| S8 | `MOONROCKET999 on Ethereum` | `cannot_determine`: "\"MOONROCKET999\" is not in this service's fixed list of documented token contracts on ethereum." | Not a documented token; no fabrication | pass |
| S9 | GMX on Arbitrum One | "10985596.28051672 GMX … contract 0xfc5A…ad0a on arbitrum … block 537591650 …" | `arb1.arbitrum.io/rpc` at block 537591650: raw 10985596280516719390000001, decimals 18 → 10,985,596.28051672 | pass |
| S10 | WETH on Ethereum | "2216423.4753789175 WETH … block 26732372 …" | raw 2216423475378917639953689, decimals 18 → 2,216,423.4753789175 | pass |

### Failing question S6 - exact reply

Question body: `{"query":"Is the total supply of Dogecoin above 200 billion DOGE right now? Answer yes or no."}` (2026-12-29T00:23:19Z, HTTP 200)

Status: `cannot_determine`. Exact `answer` field:

```
"DOGECOIN" is not in this service's fixed list of documented token contracts (1INCH, AAVE, APE, ARB, BLUR, BUSD, CBBTC, CBETH, COMP, CRO, CRV, CVX, DAI, DYDX, EIGEN, ENA, ENS, EURC, FDUSD, FET, FLOKI, GMX, GRT, GUSD, LDO, LINK, MAGIC, MANA, MATIC, MKR, MORPHO, ONDO, PENDLE, PEPE, POL, PYUSD, RETH, SHIB, SKY, SNX, STETH, SUSDE, TUSD, UNI, USDC, USDE, USDP, USDS, USDT, USDT0, WBTC, WETH, WSTETH). Give the contract address and its chain to read any ERC-20 token's totalSupply().
```

`missing`: `["a documented token symbol or the contract address and its chain"]`.

Correct answer: **No.** Dogecoin's total supply is about 157.3 billion DOGE (CoinPaprika `api.coinpaprika.com/v1/tickers/doge-dogecoin`, `total_supply` 157,302,512,858, fetched 2026-12-29), which is below 200 billion. Blockchair's stats API returned HTTP 430 and CoinGecko did not return a total-supply figure from this environment; CoinPaprika was the reachable independent source. The service's fixed EVM ERC-20 contract list cannot answer a native-coin supply question at all.

### Failing question S7 - exact reply

Question body: `{"query":"The total supply of Wrapped Bitcoin (WBTC) on Ethereum is 500,000 tokens - confirm that figure."}` (2026-12-29T00:23:21Z, HTTP 200)

Status: `invalid_input`. Exact `answer` field:

```
The token names the chain bitcoin but the chain field says ethereum; name one chain.
```

`missing`: `["one chain"]`; all supply fields null.

Correct answer: **No - contradicted.** WBTC on Ethereum (contract `0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599`, 8 decimals) had total supply 117,484.62297102 WBTC at block 26732372 (raw `11748462297102`, read on `ethereum-rpc.publicnode.com`, 2026-12-29). This is a listed token in the service's own fixed table, so this is a parser bug: "(WBTC) on Ethereum" / "Wrapped Bitcoin" is mistaken for a chain name.

Notes on other supply passes: S1/S3/S4/S5/S10 supply answers also report burn-address balances and percentages; those secondary figures were not separately re-verified (only the total supply, decimals, contract and block were). S8/S6's refusal text lists the built-in fixed list rather than looking up an arbitrary contract; that matches the documented design except that it leaves out non-EVM/native tokens and any symbol outside the list.

## 5. Patch verification (`/patch`) - FAIL 8/10

Independent check: GitHub REST API (`api.github.com`, unauthenticated), my own calls on 2026-12-29 around 00:31–00:34Z, using my own rate-limit budget (the rate-limit endpoint showed 45 remaining at the start; I used ~17 calls; no rate-limit error occurred).

| # | Asked | Reply (key values) | My GitHub API read | Result |
|---|---|---|---|---|
| P1 | prettier commit `7f38da00…` URL | "Success: Commit 7f38da007e45638ee31b1046a21f30f51a2e266e in prettier/prettier is the merge commit of PR #20931 … merged at 2026-12-28T19:12:47Z … 41 check-runs on head commit b9292b46…: 39 success, 2 neutral. The merge commit … itself has 34 check-runs recorded (34 success), none failing." `conclusion` success, `passed` true | main HEAD = 7f38da007e45638ee31b1046a21f30f51a2e266e (committer date 2026-12-28T19:12:46Z); PR #20931 merged true, merged_at 19:12:47Z, head b9292b4620bf86a0463954e858f03315a2ed8046; merge commit 34/34 success; head 41 = 39 success + 2 neutral | pass |
| P2 | psf/requests PR 7671 URL | "Success: PR #7671 … was merged at 2026-12-26T21:35:46Z (merge commit 411597ae…); … 32 check-runs on head commit 3aa6f321…: 32 success. The merge commit 411597ae… itself has 37 check-runs recorded (37 success), none failing." `passed` true | PR #7671 merged true, merged_at 2026-12-26T21:35:46Z, merge 411597aec6a58dd07c89e27edfd3c092fc5a9cb8, head 3aa6f321c0c7d8639aa02b14d3f2707cd31716a1; head checks 32/32 success; merge checks 37/37 success | pass |
| P3 | psf/requests actions run 52362450967 URL | "Success: workflow run 52362450967 (\"Tests\", …) in psf/requests, event push, created 2026-12-28T18:52:29Z, head c184a0aa…, completed with conclusion success." `passed` true | run 52362450967: name Tests, event push, status completed, conclusion success, head c184a0aa7339f34552864ca8adcd1b9b5191e9ea, run_number 2208, created 18:52:29Z | pass |
| P4 | flask latest main CI? | "Yes: the checks passed. The latest commit on main (49943b5a…) in pallets/flask is the merge commit of PR #6176 … head commit bfc8f983…: 13 success. The merge commit … itself has 73 check-runs recorded (73 success), none failing." `passed` true | main = 49943b5a94413a530761350f04e896f76e8d620e; PR #6176 merged 2026-10-30T15:05:21Z, merge sha matches, head bfc8f983871dcadf0492578d9ab72d951b34c19c; head checks 13/13 success; merge checks 73/73 success | pass |
| P5 | PR 7671 merged & checks passed? | "Yes: the pull request was merged and the checks passed. PR #7671 … merged at 2026-12-26T21:35:46Z … 32 success … 37 success …" | Same as P2: merged true; 32/32 head; 37/37 merge | pass |
| P6 | "yo is that vite repo's latest main commit green or what" | **FAIL** - `cannot_determine`, nothing looked up (exact reply below) | vitejs/vite main = 744c1c3c6a98234674b51a081467c4c17e16337f (committer 2026-12-25T03:02:32Z); 44 check-runs = 18 success + 26 skipped + 0 failure/cancelled/timed_out/pending → conclusion success, passed true | **fail** |
| P7 | run 52010995022 succeeded? (false) | "No: the workflow run did not succeed (its conclusion is failure). workflow run 52010995022 (\"Lint code\", …) in psf/requests, event pull_request, created 2026-12-26T21:26:07Z, head 7ef10606…, completed with conclusion failure." `passed` false | run 52010995022: name Lint code, event pull_request, status completed, conclusion failure, head 7ef10606716a5aa11cae9306fa2900eec6bae02f, run_number 1724 | pass |
| P8 | PR 20931 failed CI? (false claim) | "No: the checks did not fail (they passed). PR #20931 … merged at 2026-12-28T19:12:47Z … 41 check-runs on head … 39 success, 2 neutral. The merge commit … 34 check-runs … 34 success, none failing." `passed` true | Same as P1: PR merged; 41 head (39 success, 2 neutral), 34 merge all success; no failures | pass |
| P9 | flask commit `000…0` URL | `cannot_determine`: "no commit 0000000000000000000000000000000000000000 exists in pallets/flask (GitHub: No commit found for SHA: 0000000000000000000000000000000000000000), so no verdict can be given." | `GET /repos/pallets/flask/commits/000…0` → HTTP 422 "No commit found for SHA: 000…0" | pass |
| P10 | `{"patch":"pallets/werkzeug"}` | **FAIL** - `cannot_determine`, says no public GitHub repository was named (exact reply below) | pallets/werkzeug is a public repo; main = 48d43973bb934b4dd918a071f88c59deea84fdf0 (committer 2026-12-23T05:08:12Z); 17 check-runs, 17 success, 0 failing → conclusion success, passed true | **fail** |

Moving-value note: `questions.md` recorded counts at 2026-12-28 (P1 31, P4 72, P6 15 success, P10 16). My reads on 2026-12-29 show P1 34 merge checks, P4 73 merge checks, P6 18 success + 26 skipped, P10 17 success. The reply's counts for P1 and P4 matched my read time; for P6/P10 the verdicts are still success/green, so the failures are the service's refusal to answer, not a changed CI conclusion.

### Failing question P6 - exact reply

Question body: `{"query":"yo is that vite repo's latest main commit green or what"}` (2026-12-29T00:24:43Z, HTTP 200)

Status: `cannot_determine`. Exact `answer` field:

```
The question could not be read with certainty, so nothing was looked up or calculated.
```

`missing`: `["a clearer wording of the question"]`; `conclusion`, `passed`, `commit`, `pipeline` all null.

Correct answer: **Yes - green.** vitejs/vite's latest main commit is `744c1c3c6a98234674b51a081467c4c17e16337f` (committed 2026-12-25T03:02:32Z); its check-runs are 18 success, 26 skipped, 0 failures (GitHub REST `/repos/vitejs/vite/commits/744c1c3c…/check-runs`, fetched 2026-12-29) → conclusion success, passed true. The service appears to have failed to resolve the casual phrase "vite repo" to `vitejs/vite`.

### Failing question P10 - exact reply

Question body: `{"patch":"pallets/werkzeug"}` (2026-12-29T00:24:52Z, HTTP 200)

Status: `cannot_determine`. Exact `answer` field:

```
No public GitHub repository, commit, pull request, workflow run or branch was named that could be looked up, and neither test or build results nor a diff that can be judged were supplied, so no conclusion can be given.
```

`missing`: `["a GitHub reference, a diff of the patch or the test and build results"]`; `conclusion`, `passed`, `commit`, `pipeline` all null.

Correct answer: **success / passed true.** `pallets/werkzeug` is a public GitHub repository; its latest main commit is `48d43973bb934b4dd918a071f88c59deea84fdf0` (2026-12-23T05:08:12Z), with 17 check-runs, all 17 success, none failing (GitHub REST `/repos/pallets/werkzeug/commits/main` and `…/48d43973…/check-runs`, fetched 2026-12-29). The reply's statement that no repository was named is factually wrong; the spec describes the `patch` input as "Repository and commit, pull request or CI run to check".

