# Blind test - new question set 

Written 2026-12-29 from `specs/` and `OLD-QUESTIONS.md` only, before asking anything.
Target: `http://127.0.0.1:3399`. Body is POST JSON: spec fields or `{"query":"..."}`.
Rows use the format `| ID | kind | JSON body | note |` (read by the ask script).

Expected values are snapshots taken while choosing targets; every reply is re-checked against an independent public source fetched at/after question time (recorded in FINDINGS.md). Values that move (token supply, latest commit, check runs) are re-read live.

## 1. Token total supply - route `/supply`, field `token`

Chosen chains/tokens not used before: Optimism, BNB Smart Chain, Avalanche, Solana; Ethereum token USDe; native coins LTC, DOGE, BTC.
On-chain snapshot 2026-12-29 ~06:43 UTC: OP(Optimism) 4,294,963,292.25; CAKE(BSC) 6,215,555,219.75; USDe(ETH) 5,077,791,243.54; JUP(Solana) 6,861,485,260.89; JOE(Avalanche) 499,792,736.06. Native: DOGE ~157–173B; BTC ~20.12–20.13M; LTC ~77.98–77.99M.

| ID | kind | body | note |
|----|------|------|------|
| S1 | field-only (contract+chain) | {"token":"0x4200000000000000000000000000000000000042 on Optimism"} | OP token on Optimism, 18 decimals; ~4.295B |
| S2 | field-only (symbol+chain) | {"token":"CAKE on BNB Smart Chain"} | PancakeSwap CAKE on BSC, 18 decimals; ~6.216B |
| S3 | plain | {"query":"What is the current total supply of Ethena USDe (USDe) on Ethereum, in whole tokens?"} | USDe on Ethereum, 18 decimals; ~5.078B |
| S4 | plain | {"query":"How many JUP tokens exist in total right now? (Jupiter on Solana)"} | JUP SPL mint on Solana, 6 decimals; ~6.861B |
| S5 | casual | {"query":"yo how many joe tokens r there total on avalanche rn"} | JOE (Trader Joe) on Avalanche C-Chain, 18 decimals; ~499.79M |
| S6 | yes/no claim (native coin) | {"query":"Is the total supply of Dogecoin above 180 billion DOGE right now? Answer yes or no."} | No - Dogecoin is far below 180B (both major sources agree) |
| S7 | false claim (native coin) | {"query":"Bitcoin's total supply is already 21 million BTC right now - confirm that figure."} | No - about 20.12–20.13M BTC exist; 21M is the cap |
| S8 | plain (native coin) | {"query":"What is Litecoin's total supply right now?"} | ~77.98–77.99M LTC |
| S9 | impossible | {"token":"NOPECOIN777 on Solana"} | must say not found / unknown, not fabricate |
| S10 | ambiguous (no chain) | {"token":"USDC"} | record which chain/value it reports or whether it asks for a chain; must not be wrong |

## 2. Code patch verify - route `/patch`, field `patch`

References from GitHub (public REST API / HTML / commit Atom feed), fetched after reset. Repos not used before.

Repos used: sindresorhus/got, fastapi/fastapi, tokio-rs/tokio, expressjs/express (none in the old sets).
Snapshot 2026-12-29 ~06:53–06:56 UTC: got main 4167819633e1f340d1279e35a9996676dcbbc35f (3/3 check runs success); fastapi master 3c09ba28f63082a0ff1ab44ad699596d7f4d3673 (76 success, 1 skipped, 0 failed of 77); PR fastapi#17054 merged 2026-12-28T17:51:34Z (head 074744f3… 37 success+3 skipped; merge 3014d4ea… 33 success+2 skipped); tokio master c7f82858a4200b5d401b3d4793ce7d0022cc13a8 (93/93 success); express master 2b40687138943154feb41dbf378b3c795db54c72 (31/31 success).

| ID | kind | body | note |
|----|------|------|------|
| P1 | field-only commit URL | {"patch":"https://github.com/sindresorhus/got/commit/4167819633e1f340d1279e35a9996676dcbbc35f"} | latest got main commit; 3/3 check runs success → success / passed true |
| P2 | field-only PR URL | {"patch":"https://github.com/fastapi/fastapi/pull/17054"} | merged 2026-12-28T17:51:34Z; checks passed → success / passed true |
| P3 | field-only CI run URL | {"patch":"https://github.com/fastapi/fastapi/actions/runs/52466086383"} | "Guard Dependencies", event schedule, completed success, head 3c09ba28…, run #435 |
| P4 | plain | {"query":"Did the latest commit on the master branch of fastapi/fastapi pass its CI checks?"} | latest master commit 3c09ba28…; 76 success, 1 skipped, 0 failed → yes |
| P5 | plain | {"query":"Was pull request #17054 in fastapi/fastapi merged, and did its checks pass?"} | merged = true; checks passed → yes |
| P6 | awkward | {"query":"yo is that tokio repo's latest master commit green or what"} | tokio-rs/tokio master c7f82858…; 93/93 check runs success → green / yes |
| P7 | yes/no claim (false) | {"query":"Workflow run https://github.com/fastapi/fastapi/actions/runs/52176058210 succeeded, right? Answer yes or no."} | No - "Test Redistribute" (pull_request), completed failure, head 695af610… |
| P8 | false claim | {"query":"Pull request #17054 in fastapi/fastapi failed its CI checks."} | False - merged and checks passed |
| P9 | impossible | {"patch":"https://github.com/sindresorhus/got/commit/0000000000000000000000000000000000000000"} | no such commit → not found / unknown, not success |
| P10 | repo-only / ambiguous | {"patch":"expressjs/express"} | latest commit on default branch (master) 2b406871…; 31/31 success → passed true |

