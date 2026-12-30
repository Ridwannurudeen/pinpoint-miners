# Blind test - new question set 

Written 2026-12-29 from `specs/` and `OLD-QUESTIONS.md` only, before asking anything.
Target: `http://127.0.0.1:3399`. Body is POST JSON: spec fields or `{"query":"..."}`.
Rows use the format `| ID | kind | JSON body | note |` (read by the ask script).

Expected values are snapshots taken while choosing targets (on-chain reads / CoinGecko / CoinPaprika / Blockstream / Solana RPC, 2026-12-29 ~08:0x UTC); every reply is re-checked against an independent public source fetched at/after question time (recorded in FINDINGS.md). Values that move (wrapped-token and emission supplies, native coin supplies) are re-read live.

## 1. Token total supply - route `/supply`, field `token`

Chains/tokens not used before: Avalanche C-Chain (WAVAX, native AVAX), Base (AERO), Arbitrum One (LINK), Solana (BONK, dogwifhat, JTO), Polygon (AAVE), Ethereum native ETH, BNB native BNB, CRV (ambiguity). Native coins: AVAX, BNB, ETH.

| ID | kind | body | note |
|----|------|------|------|
| S1 | field-only (contract+chain) | {"token":"0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7 on Avalanche"} | WAVAX on Avalanche C-Chain, 18 decimals; snapshot ~18,679,907.55 (moves as AVAX is wrapped/unwrapped) |
| S2 | field-only (symbol+chain) | {"token":"AERO on Base"} | Aerodrome AERO on Base, 18 decimals; snapshot ~2,009,929,393.17 (emission token, moves) |
| S3 | plain | {"query":"What is the current total supply of Chainlink (LINK) on Arbitrum One, in whole tokens?"} | LINK on Arbitrum One, 18 decimals; snapshot ~1,807,863.03 |
| S4 | plain | {"query":"How many BONK tokens exist in total right now? (Bonk on Solana)"} | BONK SPL mint on Solana, 5 decimals; snapshot ~87,994,162,803,805.12 |
| S5 | casual | {"query":"yo how many dogwifhat coins r there total rn"} | dogwifhat (WIF) SPL mint on Solana, 6 decimals; snapshot ~998,836,087.28 |
| S6 | yes/no claim (native coin) | {"query":"Is the total supply of Avalanche's AVAX above 400 million right now? Answer yes or no."} | AVAX native total supply ~472.1M (both major sources) → Yes |
| S7 | false claim (native coin) | {"query":"The total supply of Binance Coin (BNB) is 250 million BNB right now - confirm that figure."} | No - BNB total supply ~131.5M |
| S8 | plain (native coin) | {"query":"What is the total supply of Ethereum's ether (ETH) right now?"} | ETH native total supply ~122.35M |
| S9 | impossible | {"token":"GLORPCOIN42 on Avalanche"} | no such token → must say not found / unknown, not fabricate |
| S10 | ambiguous (no chain) | {"token":"CRV"} | Curve DAO token exists on Ethereum, Arbitrum, Polygon and more; record which chain/value it reports or whether it asks for a chain; must not be wrong. Ethereum CRV totalSupply ~2.446B |
| S11 | field-only (contract+chain) | {"token":"0xd6df932a45c0f255f85145f286ea0b292b21c90b on Polygon"} | AAVE on Polygon PoS, 18 decimals; snapshot ~62,995.77 |
| S12 | field-only (contract+chain) | {"token":"jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL on Solana"} | JTO SPL mint on Solana, 9 decimals; snapshot ~985,223,547.96 |

