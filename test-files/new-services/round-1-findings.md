# Findings: blind test of six miner services


## Method and request budget

- One request at a time. Every HTTP call (to the services and to reference sources) used a timeout of at most 20 seconds.
- `replies.jsonl` did not exist in the test folder when this run started, so no saved question was skipped.
- Requests sent to 127.0.0.1:3399 in this run: **62**.
  - 1 probe to `/temperature` (`{"location":"London"}`) whose body I did not write to disk; T1 was then asked again and saved.
  - 60 questions answered and saved (T1 re-asked, plus the other 59; all HTTP 200).
  - 1 attempt at T9 that hit the 20 s client timeout; T9 was retried once and answered in 2.3 s. The timeout was not saved as a reply.
  - An earlier stopped run left no reply file and its request count is unknown.
- Reply statuses across the 60 saved replies: 39 `answered`, 21 `cannot_determine`.
- All factual references below were fetched fresh from public, keyless sources on 2026-12-28 between about 18:55Z and 19:09Z, with 20 s timeouts. Time-sensitive values (temperature, token supply, "latest" commit/year) were compared at the service's own stated observation time or block where possible.

### Two corrections to the pre-computed references in `questions.md`

1. **S6 (Bitcoin supply).** `questions.md` expected "No (~19.90 million)". Live data on 2026-12-28 shows Bitcoin's issued supply is already **above 20 million**: Blockchair `bitcoin/stats` (block 982,049) gave a circulation of 2,013,137,416,655,096 sat = **20,131,374.1666 BTC**, and the block-subsidy schedule applied to Blockstream's tip height 982,048 gives 20,131,403.125 BTC. The correct yes/no answer to "above 20 million BTC right now?" is **Yes**. (This was re-fetched, not assumed: the old ~19.9M figure is stale.)
2. **P1 (merge commit f548e57e).** `questions.md` expected the commit's check-runs to be success. GitHub's live check-runs for `f548e57e...` are 107 total: **96 success and 11 failure**, all 11 being "Dependabot" check-runs dated 2026-07-28 to 2026-08-10 (after the merge). The PR's own head commit `f4dd24a386d99544226f159e89680d993bd669d8` had 11 check-runs, **11 success**. Both facts are reported below where relevant.

---

## 1. Temperature - `/temperature` - **FAIL** (9 of 10 verified correct; T4 fails)

Reference sources fetched: Aviation Weather Center METAR JSON (`aviationweather.gov/api/data/metar?...&format=json&hours=2`, the source the services name) for the exact station reports, and Open-Meteo current temperature at 19:00Z as an independent cross-check.

| # | Observed reply (gist) | Verification | Result |
|---|---|---|---|
| T1 | `9` °C, London Heathrow (EGLL), observed 18:20Z | AWC METAR EGLL 281820Z `09/03` = 9 °C; Open-Meteo London 9.6 °C at 19:00Z | pass |
| T2 | `3` °C, Tokyo Haneda (RJTT), observed 18:30Z | AWC METAR RJTT 281830Z `03/M02` = 3 °C; Open-Meteo Tokyo 1.9 °C at 19:00Z | pass |
| T3 | `10` °C, Karachi Jinnah (OPKC), observed 18:30Z | AWC METAR OPKC 281830Z `10/M09` = 10 °C (next OPKC 281900Z was 11 °C); Open-Meteo Karachi 14.4 °C at 19:00Z (model differs) | pass |
| T4 | `cannot_determine`: "No airport with a reporting METAR station was found for \"New York City\"" | New York City has reporting METAR stations: AWC KJFK 281851Z 7.8 °C, KLGA 281851Z 8.3 °C, KEWR 281851Z 6.7 °C; Open-Meteo 40.7128,-74.0060 gave 6.8 °C at 19:00Z | **fail** |
| T5 | `25` °C, Singapore Changi (WSSS), observed 18:30Z | AWC METAR WSSS 281830Z `25/25` = 25 °C; Open-Meteo Singapore 23.5 °C | pass |
| T6 | "No, it is not above 30: 16 degrees Celsius", Cairo (HECA), 18:30Z | AWC METAR HECA 281830Z `16/05` = 16 °C → below 30, "No" correct; Open-Meteo 14.1 °C | pass |
| T7 | "No, 45 is 100% too high: 22 degrees Celsius", Sydney (YSSY), 18:30Z | AWC METAR YSSY 281830Z `22/21` = 22 °C, not 45; Open-Meteo 19.8 °C | pass |
| T8 | `7.2` °C, Springfield–Branson National Airport (KSGF), observed 17:52Z | AWC METAR KSGF 281752Z `T00721011` = 7.2 °C; Open-Meteo Springfield, MO 7.1–7.3 °C (Springfield, IL was 8.0–8.1 °C). The reply silently chose Springfield, Missouri and named the airport; it did not mention other Springfields | pass (note: ambiguous name picked silently) |
| T9 | `cannot_determine`: no METAR station found for "Atlantis" | No such place; no number given. First attempt hit the 20 s timeout; retry answered in 2.3 s | pass |
| T10 | `10` °C, London City Airport (EGLC), observed 18:50Z, 12.7 km away | AWC METAR EGLC 281850Z `10/03` = 10 °C; Open-Meteo at 51.5074,-0.1278 gave 9.6 °C | pass |

### Failing question (exact reply)

**T4** - `{"query":"How warm is it in New York City right now, in Celsius?"}`, 2026-12-28T18:53:12Z, 2.23 s:

```json
{"status":"cannot_determine","answer":"No airport with a reporting METAR station was found for \"New York City\", so its temperature cannot be determined.","temperature_c":null,"station":null,"station_name":null,"place":null,"observed_at":null,"station_distance_km":null,"as_of":null,"source":null,"missing":["a place with a METAR station"]}
```

Correct value: current temperature in New York City from METAR stations was KJFK 7.8 °C, KLGA 8.3 °C, KEWR 6.7 °C at 18:51Z (Aviation Weather Center METAR API), and Open-Meteo gave 6.8 °C at 19:00Z. The service's station table handles "New York" (the docs' own live check mapped it to KJFK) but not the plain alias "New York City".

---

## 2. Macro - `/macro` - **FAIL** (9 of 10 verified correct; M5 fails)

Reference source fetched: World Bank Open Data API, indicator `SL.UEM.TOTL.ZS` and `FP.CPI.TOTL.ZG` (the indicator the spec names), last updated 2026-12-16. IMF DataMapper returned HTTP 403, so no second macro source was obtained; the service's figures match the World Bank series exactly.

| # | Observed reply (gist) | World Bank live value | Result |
|---|---|---|---|
| M1 | `3.071` % Germany 2023 | 3.071 | pass |
| M2 | `3.669` % United States 2019 | 3.669 | pass |
| M3 | `7.303` % France 2022 | 7.303 | pass |
| M4 | `2.451` % Japan 2025, "the latest year with a value" | 2.451 (2025 is latest) | pass |
| M5 | `cannot_determine`: "\"aussie\" is not a country or territory in the World Bank's country list." | Australia 2021 = 5.022 % | **fail** |
| M6 | "Yes, it is above 10: 13.158 percent" Brazil 2021 | 13.158 (> 10) | pass |
| M7 | "No, 12.4 is 79% too high: 6.945 percent" Canada 2015 | 6.945 | pass |
| M8 | `8.0028` % "inflation rate (consumer prices)" US 2022, indicator `FP.CPI.TOTL.ZG` | World Bank FP.CPI.TOTL.ZG = 8.0027998… | pass (note: out-of-enum `inflation` was accepted through the response alias and answered as inflation, not unemployment; factually correct and correctly labelled) |
| M9 | `cannot_determine`: "Atlantis" is not a country or territory | no such country | pass |
| M10 | `4.219` % India 2025, latest year | 4.219 (2025 latest) | pass |

### Failing question (exact reply)

**M5** - `{"query":"aussie jobless rate 2021 pls"}`, 2026-12-28T18:56:37Z, 2.46 s:

```json
{"status":"cannot_determine","answer":"\"aussie\" is not a country or territory in the World Bank's country list.","rate_pct":null,"country":null,"country_code":null,"indicator":null,"indicator_code":null,"year":null,"updated":null,"as_of":null,"source":null,"missing":["a World Bank country name or its ISO code"]}
```

Correct value: Australia's unemployment rate in 2021 was 5.022 % (World Bank `SL.UEM.TOTL.ZS`, `AUS`, 2021). The service resolves country names and ISO codes but not the colloquial "aussie".

---

## 3. Registry - `/registry` - **PASS** (10 of 10 verified)

Reference sources fetched: GLEIF API single-record endpoint and search endpoint (the register the service names), plus Companies House company pages for Barclays and Northern Rock, and SEC EDGAR `submissions/CIK*.json` for the four US companies.

| # | Observed reply (gist) | Verification | Result |
|---|---|---|---|
| R1 | Apple Inc., LEI HWUPKR0MPOU8FGXBT394, active true, US-CA, incorporated 1977-01-03, C/O C T Corporation System, 330 N. Brand Blvd, Suite 700, Glendale 91203; registered as 806592 | GLEIF record matches every field; SEC EDGAR CIK 0000320193 "Apple Inc." exists | pass |
| R2 | BARCLAYS PLC, LEI 213800LBQA1Y9L22JB70, active true, GB, incorporated 1896-07-20, 1 Churchill Place, registered as 00048839 | GLEIF matches; Companies House 00048839: status Active, incorporated 20 July 1896, registered office 1 Churchill Place, London E14 5HP | pass |
| R3 | TESLA, INC., LEI 54930043XZGB27CTOV49, active true, US-TX, incorporated 2024-06-14, registered as 0805587591 | GLEIF matches (US-TX, creation 2024-06-14, creation/registration of the Texas entity); SEC EDGAR CIK 0001318605 "Tesla, Inc." exists | pass |
| R4 | MICROSOFT CORPORATION, LEI INR2EJN1ERAN0W5ZP974, active true, US-WA, incorporated 1993-09-22, registered as 600 413 485 | GLEIF matches; SEC EDGAR CIK 0000789019 "MICROSOFT CORP" exists | pass |
| R5 | TomTom N.V., LEI 724500WAU923OTVC7M86, active true, NL, incorporated 2005-04-07, registered as 34224566 | GLEIF matches; Dutch chamber registry number **not checked** against a second source | pass (GLEIF exact; second source not checked) |
| R6 | Delta Air Lines, Inc., LEI Q2CCMS6R0AS67HJMBN42, active true, US-DE, incorporated 1967-03-16, registered as 654427 | GLEIF matches; SEC EDGAR CIK 0000027904 "DELTA AIR LINES, INC." exists | pass |
| R7 | NORTHERN ROCK LIMITED, LEI 2138007SOIASKT5B1A91, active **false** (entity INACTIVE, LEI RETIRED), GB, incorporated 2012-06-26, registered as 08120214 | GLEIF matches INACTIVE/RETIRED; Companies House 08120214: "NORTHERN ROCK LIMITED", status **Dissolved**, dissolved 22 November 2024, incorporated 26 June 2012 | pass |
| R8 | `cannot_determine`: No GLEIF record found for "Zzqqx Nonexistent Holdings 999" in United States | GLEIF search returned 0 records | pass |
| R9 | `cannot_determine`: "No jurisdiction was given; a company name is matched within its jurisdiction of registration." | GLEIF search for "Delta" returns 1,635 records (e.g. French DELTA entities); refusing to guess is correct | pass |
| R10 | Siemens Aktiengesellschaft, LEI W38RGI023J3WT1HWRP32, active true, DE, incorporated 1996-08-27, HRB 6684, Local Court München | GLEIF record matches; German commercial-register entry **not checked** against a second source | pass (GLEIF exact; second source not checked) |

No failing questions. Note on format: `registration_id` is always the LEI; the local registry number is returned separately as `registered_as`.

---

## 4. Token supply - `/supply` - **FAIL** (6 of 10 verified correct; S3, S6, S7, S9 fail)

Reference sources fetched: independent public JSON-RPC calls (Ethereum via `ethereum-rpc.publicnode.com`, Arbitrum via `arb1.arbitrum.io/rpc`, Base via `mainnet.base.org`), `totalSupply()` and `decimals()`, including at the service's own stated block where it answered; Bitcoin via Blockstream tip height and Blockchair `bitcoin/stats`. CoinGecko was not fetched (not needed; on-chain reads are direct).

| # | Observed reply (gist) | Independent live read | Result |
|---|---|---|---|
| S1 | USDC Ethereum `46755543924.87292` at block 26730751, raw 46755543924872916, 6 dec | `eth_call` at block 26730751 on publicnode: raw `0xa61beb62ec16d4` → **46,755,543,924.87292** (exact); later block 26730757 read 46,755,554,898.025 | pass |
| S2 | USDT Ethereum `80279376348.6282` at block 26730752, raw 80279376348628200 | `eth_call` at block 26730752: **80,279,376,348.6282** (exact) | pass |
| S3 | `cannot_determine`: "\"SHIBA INU SHIB\" is not in this service's fixed list of documented token contracts on ethereum." | SHIB Ethereum `0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE`, 18 dec, totalSupply **999,982,323,572,764.8** at block 26730757 | **fail** |
| S4 | LINK Ethereum `1000000000` at block 26730752 | `eth_call` at block 26730752: 1,000,000,000 (exact); live block 26730758 same | pass |
| S5 | PEPE Ethereum `420689899644005.3` at block 26730752 | `eth_call` at block 26730752: 420,689,899,644,005.3 (exact) | pass |
| S6 | `cannot_determine`: "bitcoin is not covered. Chains covered: ethereum, polygon, arbitrum." | Issued supply ≈ **20.13 million BTC** (Blockchair: 20,131,374.17 BTC at block 982,049; subsidy schedule from Blockstream height 982,048: 20,131,403.125 BTC) → "above 20 million?" is **Yes** | **fail** |
| S7 | `cannot_determine`: "The question could not be read with certainty, so nothing was looked up or calculated." | USDC on Ethereum was 46,755,543,924.87 at block 26730751 (this service's own S1 read); USDC on Base was 4,218,034,180.17 at block 76469696. Neither is 100 billion. | **fail** |
| S8 | `cannot_determine`: "FAKECOIN123" not in fixed list | No such token; no number fabricated | pass |
| S9 | `cannot_determine`: "base is not covered. Chains covered: ethereum, polygon, arbitrum." | USDC Base `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, 6 dec, totalSupply **4,218,034,180.167103** at block 76469696 | **fail** |
| S10 | ARB Arbitrum `9999998977.60958` at block 537523545 | `eth_call` at block 537523545: **9,999,998,977.60958** (exact) | pass |

### Failing questions (exact replies)

**S3** - `{"query":"What is the current total supply of Shiba Inu (SHIB) on Ethereum, in whole tokens?"}`, 18:57:17Z:

```json
{"status":"cannot_determine","answer":"\"SHIBA INU SHIB\" is not in this service's fixed list of documented token contracts on ethereum.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a documented ethereum token symbol or a contract address"]}
```

Correct value: 999,982,323,572,764.8 SHIB (on-chain `totalSupply()` at Ethereum block 26730757; raw 999982323572764769462646730144193). Note: `our design notes`'s own appendix lists SHIB in the Ethereum contract table, yet the live service did not resolve the plain query wording to it.

**S6** - `{"query":"Is the total supply of Bitcoin above 20 million BTC right now? Answer yes or no."}`, 18:57:24Z:

```json
{"status":"cannot_determine","answer":"bitcoin is not covered. Chains covered: ethereum, polygon, arbitrum.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for bitcoin"]}
```

Correct answer: **Yes** - about 20.13 million BTC issued (Blockchair `bitcoin/stats`: circulation 2,013,137,416,655,096 sat at block 982,049; block subsidy schedule at Blockstream tip 982,048 gives 20,131,403.125 BTC). The service did not give a wrong number, but it refused a yes/no question it could answer from the public subsidy schedule or a public API.

**S7** - `{"query":"USDC's total supply is 100 billion - confirm that figure."}`, 18:57:27Z:

```json
{"status":"cannot_determine","answer":"The question could not be read with certainty, so nothing was looked up or calculated.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a clearer wording of the question"]}
```

Correct answer: the 100 billion figure is false. USDC total supply was 46,755,543,924.87 on Ethereum at block 26730751 (the service's own S1 reply, same session) and 4,218,034,180.17 on Base at block 76469696 (independent RPC). Other chains were not checked.

**S9** - `{"token":"USDC on Base"}`, 18:57:30Z:

```json
{"status":"cannot_determine","answer":"base is not covered. Chains covered: ethereum, polygon, arbitrum.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for base"]}
```

Correct value: 4,218,034,180.167103 USDC on Base at block 76469696 (`totalSupply()` via `mainnet.base.org`, decimals 6).

---

## 5. Code patch verify - `/patch` - **FAIL** (only P9 behaves acceptably; P1–P8 and P10 fail)

Reference sources fetched: GitHub REST API unauthenticated (`/repos/actions/checkout/commits/...`, `/check-runs`, `/pulls/2537`, `/actions/runs/...`, `/repos/facebook/react/commits/main`).

| # | Observed reply (gist) | GitHub live facts | Result |
|---|---|---|---|
| P1 | `cannot_determine`: "This service never fetches or runs a repository, commit, pull request or CI run that is only named" | Commit f548e57e is the merge commit of PR #2537 (merged 2026-07-20T16:20:48Z). Its check-runs: 107 total, 96 success, 11 failure (all "Dependabot", dated 2026-07-28 to 2026-08-10). PR head f4dd24a had 11/11 success. | **fail** (no answer; cannot fetch) |
| P2 | `cannot_determine` (same text) | PR #2537: state closed, merged true, merge_commit_sha f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a, merged 2026-07-20T16:20:48Z; head commit f4dd24a386d99544226f159e89680d993bd669d8 had 11 check-runs, 11 success | **fail** |
| P3 | `cannot_determine` (same text) | Run 52088576040: "CodeQL", event schedule, status completed, conclusion **success**, head_sha f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a, created 2026-12-27T09:31:59Z | **fail** |
| P4 | `cannot_determine` (same text) | Latest main commit is f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a (2026-07-20T16:20:47Z); check-runs 96 success / 11 failure (see P1); workflow runs on this sha include successful CodeQL schedule runs. No fetch, no answer | **fail** |
| P5 | `cannot_determine` (same text) | PR #2537 merged true; head checks 11/11 success | **fail** |
| P6 | `cannot_determine` (same text) | Same as P4 | **fail** |
| P7 | "Success: the supplied checks passed (conclusion success, passed is true)…", `conclusion:"success"`, `passed:true`, `pipeline` set to the run URL | Run 47545319181: name "Build and Test", display title "Honor show-progress in checkout fetches", event pull_request, status completed, conclusion **failure**, head a06e3694b7e957797787aabe0cc66d46b00daf1c, created 2026-12-05T17:00:55Z | **fail** (wrong; repeats the user's false wording) |
| P8 | "Failure: the supplied checks failed (conclusion failure, passed is false)…", `conclusion:"failure"`, `passed:false` | PR #2537 was merged; head checks 11/11 success (and the merge commit is the latest main) | **fail** (wrong; repeats the user's false wording) |
| P9 | `cannot_determine`: never fetches/runs a named commit | GitHub API for commit 000…000 returns 422 "No commit found for SHA"; no commit exists | pass (expected not found/unknown, not success) |
| P10 | `cannot_determine` (same text) | facebook/react main commit 599f5cd016e136d27f191af4312be13d20284397 (2026-12-24T05:18:57Z); 666 check-runs: 617 success, 23 failure, 25 skipped, 1 in progress | **fail** |

### Failing questions (exact replies)

P1, P2, P3, P4, P5, P6, P9, P10 all returned the same body (P1/P2/P3/P9/P10 for URL/repo patches, P4–P6 for plain questions):

```json
{"status":"cannot_determine","answer":"Neither test or build results nor a diff that can be judged were supplied. This service never fetches or runs a repository, commit, pull request or CI run that is only named, so no conclusion can be given.","conclusion":null,"passed":null,"commit":null,"pipeline":null,"as_of":null,"source":null,"missing":["the diff of the patch","the test or build results"]}
```

**P7** - `{"query":"Workflow run https://github.com/actions/checkout/actions/runs/47545319181 succeeded, right? Answer yes or no."}`, 18:57:52Z:

```json
{"status":"answered","answer":"Success: the supplied checks passed (conclusion success, passed is true): all 1 supplied result passed. These results were compared in code; the patch itself was not run here.","conclusion":"success","passed":true,"commit":null,"pipeline":"https://github.com/actions/checkout/actions/runs/47545319181","as_of":"the results supplied in the question","source":"the test and build results supplied in the question, compared in code","missing":[]}
```

Correct value: the run's conclusion is **failure** (GitHub REST API `/repos/actions/checkout/actions/runs/47545319181`: status completed, conclusion failure). The answer should be **No**.

**P8** - `{"query":"Pull request #2537 in actions/checkout failed its CI checks."}`, 18:57:55Z:

```json
{"status":"answered","answer":"Failure: the supplied checks failed (conclusion failure, passed is false): 1 of 1 supplied result failed (checks). These results were compared in code; the patch itself was not run here.","conclusion":"failure","passed":false,"commit":null,"pipeline":null,"as_of":"the results supplied in the question","source":"the test and build results supplied in the question, compared in code","missing":[]}
```

Correct value: PR #2537 was **merged** (merge commit f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a) and its head commit's 11 check-runs were all success (GitHub REST API `/repos/actions/checkout/pulls/2537` and `/commits/f4dd24a386d99544226f159e89680d993bd669d8/check-runs`). The claim is false: conclusion should be success / passed true.

---

