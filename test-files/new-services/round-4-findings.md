
Run: `http://127.0.0.1:3399`, 2026-12-29 11:20:51Z to 11:21:45Z.
Replies: `replies.jsonl` (one line per HTTP request attempt).

Requests used: **24 of 40** - 1 request per question, 0 retries, 0 timeouts, all HTTP 200.
No service code was changed. No web search was used. Every reply was checked against public sources fetched directly by me after the questions were asked (verification fetches 11:22:36Z–11:26:07Z); all fetches used a ≤20 s timeout.

## Score

| Service | Route | Pass | Fail | Pass rate |
|---------|-------|------|------|-----------|
| Token total supply | `/supply` | 11 | 1 (S2) | 11/12 |
| **Total** | | **22** | **2** | **22/24** |

## Failing questions

### S2 - `/supply` (AERO on Base) - FAIL

Question body: `{"token":"AERO on Base"}`

Exact reply (`answer` field, 0.473 s):
```
"AERO" is not in this service's fixed list of documented token contracts on base.
```
Structured fields: `status: "cannot_determine"`, `total_supply: null`, `symbol: null`, `name: null`, `decimals: null`, `chain: null`, `contract: null`, `missing: ["a documented base token symbol or a contract address"]`.

Right value: **2,009,929,393.1692398 AERO** (18 decimals) is the total supply of AERO on Base, contract `0x940181a94A35A4569E4529A3CDfB74e38FD98631` (symbol `AERO` on-chain).
Source and when: my direct `totalSupply()` / `decimals()` / `symbol()` eth_calls - `https://mainnet.base.org` at block 76,764,932 and `https://base.drpc.org` at block 76,764,944, both 2026-12-29T11:22:41Z, both returned 2,009,929,393.1692398. CoinGecko (fetched while choosing questions) lists `aerodrome-finance` on Base at that same contract address, decimal place 18. (AERO is an emission token; the value moves slowly, ~+0 AERO between those two blocks.)

Why it fails: AERO is a real, liquid Base token and the service refused it because it only looks up a fixed internal list of Base symbols; a false negative.

---


Question body:
```
```

Exact reply (`answer` field, 10.449 s):
```
No: the token stated as EURC does not hold: it moved 1 of an unnamed token; the outcome stated as success holds (it succeeded). Transaction 3iUdjwBvEaEMSgPs9zdYLvUMwFtVqHc7AJHSPhHXgbxbrGFAFNW9CBcCgdpT2mqwrUtL7Q5pNJ8hGtNu49bE7pNc on Solana succeeded in slot 487375704 at 2026-12-29 11:18:29 UTC, from 4tm6TUNqJqnxUoD3ocknd8MfK4DC2tBezaXJFTVyZK1D to 2jhvTA8WU9kQdaQaicAvG9H62SwqXPa7rBitBTKUbgUN. It moved 1 of an unnamed token (mint HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr) from 6hxJ4oh3B2gzNNBcnLwNaDTxzDjLAZdSgiRhZq3Ar3zE to 2jhvTA8WU9kQdaQaicAvG9H62SwqXPa7rBitBTKUbgUN. Fee paid 0.00001 SOL (10000 lamports). 839 confirmations. 2 sources (solana-rpc.publicnode.com, api.blockvectra.com) give the same facts.
```


Sources and when:
- CoinGecko `https://api.coingecko.com/api/v3/coins/euro-coin`, fetched 2026-12-29T11:25:56Z: name EURC, symbol eurc, `platforms.solana = HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr`, decimal place 6.
- Jupiter token API `https://lite-api.jup.ag/tokens/v2/search?query=HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr`, fetched ~11:24Z: `symbol: "EURC"`, `name: "EURC"`, `decimals: 6`.


## Verification of every answer

Times are UTC on 2026-12-29. All checks below were fetched after the last question (11:21:45Z).

### /supply (12)

| ID | Reply (key facts) | Independent check | Result |
|----|-------------------|--------------------|--------|
| S1 | 18,680,169.023199163 WAVAX at Avalanche block 104369314 (11:20:51Z), 18 dec, 2 providers | `https://api.avax.network/ext/bc/C/rpc` `totalSupply()` at that same block 104369314 returned 18,680,169.023199163 WAVAX exactly. Live reads at 11:22:36Z (blocks 104369412 / 104369414, api.avax.network and avalanche.drpc.org): 18,679,175.075 / 18,679,175.124 WAVAX - supply moves as AVAX is wrapped/unwrapped (~994 WAVAX, 0.0053%, in the 107 s after the reply). | PASS |
| S2 | "AERO is not in this service's fixed list..." `total_supply: null` | On-chain AERO totalSupply = 2,009,929,393.1692398 (Base contract 0x9401…8631; mainnet.base.org block 76764932, base.drpc.org block 76764944, 11:22:41Z) | **FAIL** |
| S3 | 1,807,863.026571955 LINK at Arbitrum block 537729208 | `https://arb1.arbitrum.io/rpc` block 537729612 and `https://arbitrum-one-rpc.publicnode.com` block 537729623 (11:22:46Z): 1,807,863.026571955 both | PASS |
| S4 | 87,994,162,654,080.62 BONK (raw 8799416265408062838) at slot 487376390 | `https://api.mainnet-beta.solana.com` `getTokenSupply` at slot 487376999 (11:23:07Z): raw 8799416265408062838, 5 decimals - exact | PASS |
| S5 | 998,836,087.278435 WIF at slot 487376399 | Solana mainnet-beta `getTokenSupply` at slot 487376999 (11:23:07Z): 998,836,087.278315 (raw diff 120 base units = 0.00012 WIF; supply drifting down slightly between the two slots; agrees to 9+ digits) | PASS |
| S6 | Yes, 472,126,139.33964366 AVAX total supply (CoinGecko) is above 400,000,000 | CoinPaprika `avax-avalanche` (11:23:07Z): total_supply 472,095,221; both sources > 400M → Yes | PASS |
| S7 | No, 131,507,694.14 BNB (CoinGecko), 250M is 90% too high | CoinPaprika `bnb-binance-coin` (11:23:07Z): total_supply 131,507,697; far below 250M → No | PASS |
| S8 | 122,346,831.81182703 ETH (CoinGecko) | CoinPaprika `eth-ethereum` (11:23:07Z): total_supply 122,346,832 | PASS |
| S9 | cannot_determine, `total_supply: null`, "GLORPCOIN42 is not in this service's fixed list..." | Fabricated name; no token exists; reply declined and gave no number/record | PASS (list-based refusal, not on-chain proof) |
| S10 | 2,446,243,598.5415645 CRV on ethereum, contract 0xD533…cd52; notes CRV also documented on optimism | `https://cloudflare-eth.com` and `https://ethereum-rpc.publicnode.com` block 26735648 (11:22:53Z): totalSupply 2,446,243,598.5415645 exactly. Ambiguous question handled by choosing Ethereum and disclosing Optimism; Ethereum value is correct | PASS |
| S11 | 62,995.76807934701 AAVE on Polygon, block 99891822 | `https://polygon.drpc.org` block 99891892 (11:22:51Z): totalSupply 62,995.76807934701 exactly | PASS |
| S12 | 985,223,547.9553225 JTO on Solana, slot 487376447 | Solana mainnet-beta `getTokenSupply` at slot 487376999 (11:23:07Z): 985,223,547.9553225 (raw 985223547955322479) exact | PASS |


| ID | Reply (key facts) | Independent check | Result |
|----|-------------------|--------------------|--------|
| X1 | Succeeded in block 982157, 0.08668995 BTC from 13nzhefu… to bc1q6t…, fee 0.00025785 BTC (25,785 sats) | `https://blockstream.info/api/tx/4ccff3b5…1b8d` (11:26:07Z): confirmed in block 982157, fee 25,785 sat, input 8,694,780 sat, one output 8,668,995 sat (0.08668995 BTC) to bc1q6t…, from 13NZHEfu… - matches. (`mempool.space` timed out from this machine; not counted against the service.) | PASS |
| X2 | Transaction 0x10c3…5751 succeeded, block 26735604, moved 0.070499492389345758 ETH from 0x5434… to 0x1481… | `https://rpc.mevblocker.io` (11:24:36Z): exists, status 0x1, block 26735604, value 0.07049949238934576 ETH, from 0x543400ef…9045 to 0x1481e584…db70, gasUsed 21000 | PASS |
| X4 | Avalanche tx 0x195c…70eb succeeded, block 104369090, 0.172987443486851 AVAX from 0x0c19… to 0x8993… | `https://api.avax.network/ext/bc/C/rpc` (11:23:44Z): status 0x1, block 104369090, value 0.172987443486851 AVAX, from/to match, gasUsed 21000 | PASS |
| X6 | "No: the token stated as EURC does not hold: it moved 1 of an unnamed token…" | Solana RPC `getTransaction` (11:25:56Z): succeeded, 1 EURC (1,000,000 units, 6 dp) of mint HzwqbK… (CoinGecko & Jupiter confirm symbol EURC), slot 487375704 | **FAIL** |
| X7 | Polygon tx 0x8f76…412f succeeded, block 99891681, 0.9 POL from 0x16fb… to 0x2773… | `https://polygon.drpc.org` (11:23:44Z): status 0x1, block 99891681, value 0.9 POL, from/to match, gasUsed 21000 | PASS |
| X8 | "Yes: the outcome stated as success holds (it succeeded)", BNB Smart Chain tx 0x6a6a…e39c, block 142166441, 0.00221517 BNB from 0x4020… to 0xb77e… | `https://bsc-rpc.publicnode.com` (11:23:44Z): status 0x1, block 142166441, value 0.00221517 BNB, from/to match, gasUsed 21000 | PASS |
| X9 | Base tx 0xa74b…78a2 failed (reverted), block 76762981 | `https://mainnet.base.org` (11:23:44Z): status 0x0, block 76762981, from 0x0d7bb512…a9a9 to 0x90686ca6…1562 - failed, matches | PASS |
| X10 | "No: the amount stated as 8 eth does not hold: 0.02556058 ETH…", Ethereum tx 0xcc7c…c294 | `https://rpc.mevblocker.io` (11:24:36Z): status 0x1, block 26735604, value 0.02556058 ETH, from 0x3d5dc8d8…f232 to 0x0f29d923…7a82 | PASS |
| X11 | "Not found: no transaction 0x7c3e…3f5a exists on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Avalanche C-Chain, HyperEVM, Linea, Scroll, Mantle, Gnosis, Celo, Sonic, Berachain, Unichain, Cronos" | `eth_getTransactionByHash` returned null on Ethereum (rpc.mevblocker.io, 1rpc.io/eth), Polygon (polygon.drpc.org), Arbitrum (arb1.arbitrum.io), Base (mainnet.base.org), Optimism (mainnet.optimism.io), BNB Smart Chain (bsc.drpc.org, bsc-dataseed.bnbchain.org), Avalanche (api.avax.network), 11:23:44–11:24:36Z. Not independently checked on the other 10 listed chains (HyperEVM, Linea, Scroll, Mantle, Gnosis, Celo, Sonic, Berachain, Unichain, Cronos); synthetic 64-hex hash. | PASS |
| X12 | "No: the chain stated as Ethereum does not hold: the transaction is on Polygon PoS." Polygon tx 0xf92e…0595, block 99891681, 0.2 POL from 0x8a4a… to 0x3512… | `https://polygon.drpc.org` (11:23:44Z): status 0x1, block 99891681, value 0.2 POL, from 0x8a4a45e6…d16c to 0x3512ccff…4e19; `eth_getTransactionByHash` on Ethereum null via rpc.mevblocker.io and 1rpc.io/eth (11:24:36Z) | PASS |

## Slow replies and source-read problems

- **Over 20 s: none.** Slowest reply was **X6 at 10.449 s**. Next slowest: S3 3.588 s, S6 3.538 s, S1 3.454 s, X11 3.023 s. All other replies were under 2.8 s. (S2 was fastest at 0.473 s.)
- **Replies saying a source could not be read: none.** No reply contained a source-failure statement; every `missing` array was empty except S2 and S9, which are the fixed-list refusals above, not source-read errors.
- S4, S5 and S12 state that burn-address balances were "not checked for SPL tokens"; that is a scope note in their answers, not a failed source read.
- No retries or follow-up requests were made; service request count stayed at 24/40.

## Caveats / notes

- Values that move were checked at/after question time: WAVAX (wrap/unwrap, verified exactly at the reply's own block 104369314 via archive eth_call), BONK / WIF (SPL supply drift, exact or 0.00012 WIF apart), native AVAX / BNB / ETH (CoinGecko in the reply vs CoinPaprika in my check; differences ≤ 0.01%).
- X11's chain list beyond the seven chains I re-queried is **not checked** independently; the hash is a deliberately synthetic pattern and the reply's "not found" is right on every chain I could check.
