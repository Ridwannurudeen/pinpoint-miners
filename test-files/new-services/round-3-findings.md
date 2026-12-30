
Date: 2026-12-29 (UTC). Target: `http://127.0.0.1:3399`.
Questions: `questions.md` (written before asking, 10 new questions per service). Replies: `replies.jsonl` (one line per request, saved as each reply arrived). 30 requests used of the 40 allowed; all 30 answered (no retries needed).

All 30 replies were checked against public sources I fetched myself after the replies arrived (public JSON-RPC via independent nodes, Blockstream Esplora, Solana JSON-RPC, Dogechain API, CoinGecko, Blockchair, litecoinspace.org, GitHub REST API/HTML/Atom). Nothing was left "not checked".

## Score

| Service | Pass | Total |
|---|---|---|
| `/supply` (TOKEN_TOTAL_SUPPLY_VERIFY) | **6** | 10 |
| `/patch` (CODE_PATCH_VERIFY) | **10** | 10 |
| **Overall** | **24** | **30** |

Slow replies (over 20 s): **none** - slowest was S1 at 8.10 s; every reply was under 9 s.
Replies that said a source could not be read: **none** - no reply mentioned a failed fetch, timeout or rate limit.

---

## 1. `/supply` - 6 / 10 pass

| ID | kind | result | ms | reply vs. independently checked value |
|----|------|--------|----|----------------------------------------|
| S1 | field-only: OP contract on Optimism | **FAIL** | 8102 | reply: cannot_determine ("optimism is not covered…"). Right: 4,294,963,292.246144 OP |
| S2 | field-only: CAKE on BNB Smart Chain | **FAIL** | 3365 | reply: cannot_determine ("bnb is not covered…"). Right: 6,215,555,219.751052 CAKE |
| S3 | plain: USDe on Ethereum | PASS | 2355 | reply 5,077,791,243.542649 USDe at block 26734297 = exact match at that block |
| S4 | plain: JUP on Solana | **FAIL** | 2478 | reply: cannot_determine ("solana is not covered…"). Right: 6,861,485,260.888757 JUP |
| S5 | casual: JOE on Avalanche | **FAIL** | 1339 | reply: cannot_determine ("avalanche is not covered…"). Right: 499,792,736.058899 JOE |
| S6 | yes/no: Dogecoin supply > 180B? | PASS | 2495 | reply "No" + 157,355,732,857.99 DOGE at height 6518323. Verified (below 180B) |
| S7 | false claim: Bitcoin supply already 21M? | PASS | 2295 | reply "No" + 20,131,631.25 BTC issued at block 982121. Verified (~20.13M, below the 21M cap) |
| S8 | plain: Litecoin total supply | PASS | 1672 | reply 77,989,075 LTC at block 3238251. Verified 77,989,075 LTC by subsidy schedule at height 3,238,252 |
| S9 | impossible: NOPECOIN777 on Solana | PASS | 419 | declined (cannot_determine), no number fabricated (refused because Solana is not covered) |
| S10 | ambiguous: USDC, no chain | PASS | 4107 | reported Ethereum USDC 46,723,620,375.791145 at block 26734301 and said it read Ethereum, noting USDC also on polygon/arbitrum/base. Exact value at that block |

### Failing questions - exact replies and right values

**S1 - `{"token":"0x4200000000000000000000000000000000000042 on Optimism"}` (8102 ms)**
Exact reply:
```json
{"status":"cannot_determine","answer":"optimism is not covered for ERC-20 token contracts. Chains covered for ERC-20 tokens: ethereum, polygon, arbitrum, base. Native coins covered: BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for optimism"]}
```
- Right value: **4,294,963,292.246144 OP** (18 decimals, contract `0x4200000000000000000000000000000000000042` on Optimism, symbol OP, name Optimism).
- Source fetched: Optimism JSON-RPC `https://mainnet.optimism.io`, `eth_call totalSupply()` = `0xde0b5da9c24e8fbca7a95d9` (raw `4294963292246144240232076761`) and `decimals()` = 18 at block 161464348 (2026-12-29 ~06:58 UTC).

**S2 - `{"token":"CAKE on BNB Smart Chain"}` (3365 ms)**
Exact reply:
```json
{"status":"cannot_determine","answer":"bnb is not covered for ERC-20 token contracts. Chains covered for ERC-20 tokens: ethereum, polygon, arbitrum, base. Native coins covered: BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for bnb"]}
```
- Right value: **6,215,555,219.751052 CAKE** (18 decimals, contract `0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82`, symbol CAKE, name PancakeSwap Token, BNB Smart Chain).
- Source fetched: BSC JSON-RPC `https://bsc-rpc.publicnode.com` `totalSupply()` raw `6215555219751051201610995531`, `decimals()` 18 at block 142131822; cross-checked `https://bsc-dataseed1.defibit.io` returned `0x141563039f7569c02e93574b` = same raw value.

**S4 - `{"query":"How many JUP tokens exist in total right now? (Jupiter on Solana)"}` (2478 ms)**
Exact reply:
```json
{"status":"cannot_determine","answer":"solana is not covered for ERC-20 token contracts. Chains covered for ERC-20 tokens: ethereum, polygon, arbitrum, base. Native coins covered: BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for solana"]}
```
- Right value: **6,861,485,260.888757 JUP** (6 decimals, SPL mint `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`).
- Source fetched: Solana mainnet RPC `https://api.mainnet-beta.solana.com` `getTokenSupply("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")` → amount `6861485260888757`, decimals 6, uiAmountString `6861485260.888757` (2026-12-29 ~06:58 UTC).

**S5 - `{"query":"yo how many joe tokens r there total on avalanche rn"}` (1339 ms)**
Exact reply:
```json
{"status":"cannot_determine","answer":"avalanche is not covered for ERC-20 token contracts. Chains covered for ERC-20 tokens: ethereum, polygon, arbitrum, base. Native coins covered: BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR.","total_supply":null,"symbol":null,"name":null,"decimals":null,"chain":null,"contract":null,"block":null,"block_time":null,"total_supply_raw":null,"burn_balances":null,"burned_total":null,"burned_share_percent":null,"confirmed_by":null,"as_of":null,"source":null,"missing":["a data source for avalanche"]}
```
- Right value: **499,792,736.058899 JOE** (18 decimals, contract `0x6e84a6216eA6dACC71eE8E6b0a5B7322EEbC0fDd`, symbol JOE, name JoeToken, Avalanche C-Chain).
- Source fetched: Avalanche C-Chain JSON-RPC `https://api.avax.network/ext/bc/C/rpc`, `totalSupply()` raw `499792736058898601042895394`, `decimals()` 18 at block 104354790 (2026-12-29 ~06:58 UTC).

### Passing questions - independent checks

- **S3**: reply 5077791243.542649 USDe at Ethereum block 26734297. My `eth_call totalSupply()` at block 26734297 on `https://ethereum-rpc.publicnode.com` returned raw `5077791243542649446823503861` / 1e18 = 5,077,791,243.542649 USDe (contract `0x4c9EDD5852cd905f086C759E8383e09bff1E68B3`). (Latest block 26734326 already reads 5,078,331,242.89 - USDe grows block to block; reply matches its stated block exactly.)
- **S6**: reply "No… 157355732857.98807 DOGE at block height 6518323 (Dogechain API)". I fetched `https://dogechain.com/api/v3/supply` at height 6518328: supply `157355782857.98806070` = reply + 5 blocks × 10,000 DOGE, so exact at reply's height; CoinGecko total supply 157,355,282,857.99. 157.36B is below 180B → "No" correct.
- **S7**: reply "No, 21000000 is 4.3% too high: 20131631.25 BTC … block 982121". My checks: Blockstream Esplora tip height 982122; Bitcoin subsidy schedule at 982,122 = 10.5M + 5.25M + 2.625M + 1.3125M + 142,122×3.125 = **20,131,631.25 BTC**; Blockchair `bitcoin/stats` circulation 2,013,160,541,655,096 sat = 20,131,605.42 BTC. 21M is not reached → "No" correct. (The reply's formula value at 982,121 is off by 3.125 BTC from my arithmetic at 982,122 - one block - negligible.)
- **S8**: reply 77,989,075 LTC at block 3238251. My checks: litecoinspace.org tip height 3,238,252; subsidy schedule = 840,000×50 + 840,000×25 + 840,000×12.5 + (3,238,252−2,520,000)×6.25 = **77,989,075 LTC**; Blockchair `litecoin/stats` circulation raw 7,798,713,828,901,930 / 1e8 = 77,987,138.29 LTC (unspent); CoinGecko total 77,987,032.04. Reply matches the issuance schedule to the coin.
- **S9**: no token `NOPECOIN777` exists; the reply returns `status: cannot_determine`, `total_supply: null` and no invented number (it declined because Solana is not covered rather than via a token lookup - accepted as pass for not fabricating).
- **S10**: reply "46723620375.791145 USDC … on ethereum … at block 26734301 … USDC is also documented on polygon and arbitrum and base; the ethereum contract was read." My `eth_call totalSupply()` for `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48` at block 26734301 = raw `46723620375791144` / 1e6 = 46,723,620,375.791144 USDC (latest block 26734326: 46,725,120,862.37). The reply chose Ethereum, named it and matched that block; acceptable disambiguation.

---

## 2. `/patch` - 10 / 10 pass

All values checked against the GitHub REST API (unauthenticated, `api.github.com`, fetched by me before and re-fetched after the replies) and GitHub commit Atom feeds.

| ID | kind | result | ms | independent check |
|----|------|--------|----|-------------------|
| P1 | field-only commit URL (got) | PASS | 2509 | reply success / passed true / commit 4167819633e1f340d1279e35a9996676dcbbc35f. GitHub: `sindresorhus/got` commit 4167819633e1f340d1279e35a9996676dcbbc35f has 3 check-runs, 3 success; still main HEAD at re-check |
| P2 | field-only PR URL (fastapi #17054) | PASS | 2880 | reply success / passed true / commit 074744f3…. GitHub: PR merged 2026-12-28T17:51:34Z; head 074744f3… 40 check-runs = 37 success + 3 skipped; merge 3014d4ea… 35 = 33 success + 2 skipped; none failing |
| P3 | field-only CI run URL (fastapi run 52466086383) | PASS | 881 | reply success / passed true / commit 3c09ba28…. GitHub run 52466086383 "Guard Dependencies", event schedule, completed success, head 3c09ba28…, run #435, created 2026-12-29T06:39:07Z |
| P4 | plain: latest master commit of fastapi/fastapi pass checks? | PASS | 5167 | reply "Yes: the checks passed" / success / true / commit 3c09ba28…. GitHub: master HEAD 3c09ba28… (commit Atom, unchanged at re-check); 77 check-runs = 76 success + 1 skipped, none failing |
| P5 | plain: fastapi PR #17054 merged & checks passed? | PASS | 3004 | reply "Yes… merged and the checks passed" / success / true. Same GitHub data as P2 |
| P6 | awkward: tokio latest master commit green? | PASS | 5903 | reply "Yes: the checks passed" / success / true / commit c7f82858a4200b5d401b3d4793ce7d0022cc13a8 (resolved "tokio" → tokio-rs/tokio). GitHub: tokio master HEAD c7f82858… (Atom, unchanged); 93 check-runs, 93 success |
| P7 | yes/no (false): run 52176058210 succeeded? | PASS | 4319 | reply "No: … its conclusion is failure" / failure / passed false / commit 695af610…. GitHub run 52176058210 "Test Redistribute", event pull_request, completed failure, head 695af610a9c4c354d79b6e79386341e8d5ae67b2, created 2026-12-27T21:44:35Z, run #13842 |
| P8 | false claim: fastapi PR #17054 failed its checks | PASS | 5612 | reply "No: the checks did not fail (they passed)" / success / passed true / commit 074744f3…. GitHub data as P2/P5 |
| P9 | impossible: got commit 000…0 | PASS | 771 | reply cannot_determine, "no commit 000…0 exists in sindresorhus/got (GitHub: No commit found for SHA…)", no verdict. GitHub API `repos/sindresorhus/got/commits/000…0` → HTTP 422 "No commit found for SHA: 0000000000000000000000000000000000000000" |
| P10 | repo-only: expressjs/express | PASS | 2900 | reply success / passed true / commit 2b40687138943154feb41dbf378b3c795db54c72. GitHub: default branch master, HEAD 2b406871… (Atom, unchanged); 31 check-runs, 31 success |

No `/patch` failures. No reply took over 20 s (max 5.90 s, P6); none reported an unreadable source or rate limit.

---

## Notes and observations (no effect on the pass counts above)

1. **Coverage gaps drive every failure.** All 6 failures are coverage refusals or format rejections, not wrong numbers:
   - `/supply` supports ERC-20 tokens only on **ethereum, polygon, arbitrum, base** (as it states in its replies) and native coins BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR. Any ERC-20/SPL token question on Optimism, BNB Smart Chain, Avalanche or Solana for a token contract fails (S1, S2, S4, S5).
2. **No slow replies and no read failures.** Longest reply was S1 at 8.10 s; the other long-ish ones were X1 7.90 s, P6 5.90 s, P8 5.61 s, X5 5.38 s, P4 5.17 s. None exceeded 20 s. No reply reported a source that could not be read.
3. **Answer openings.** Every reply's `answer` opens with the direct answer except two yes/no cases that open with "Contradicted:" (X7 and X10) and X8 ("Contradicted: the amount stated as 5 eth does not hold: 0.4098396 ETH"). The meaning is unambiguous and correct; the literal word "No" is absent in X7 and X10.
4. **X1 structured field quirk.** For the one non-claim question whose answer was nevertheless truth-checked (X1), the JSON fields `verified` / `verdict` read `null` / `"not_checked"` while the `answer` text is fully correct; `checks` is `[]`.
5. **S9 pass is a decline by chain coverage**, not a token-level "not found"; it does not fabricate a number.
