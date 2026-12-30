# Bitcoin hashprice

Works out what a unit of Bitcoin mining power earned per day, from a block's own subsidy, fees and difficulty. It takes a block height, a block hash, a date or "now".

`POST https://miners.gudman.xyz/hashprice` | Miner [7127](https://devnode.telegraphprotocol.com/api/miners/7127) | Intent `MINING_HASHPRICE_VERIFY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/hashprice -H 'content-type: application/json' -d '{"block_height":840000}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "hashprice_sats_per_ph_day": 948924.848225,
  "subsidy_sats": 312500000,
  "fees_sats": 3762561499,
  "difficulty": 86388558925171.02
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/hashprice -H 'content-type: application/json' -d '{"block_height":99999999}'
```

```json
{
  "status": "cannot_determine",
  "hashprice_sats_per_ph_day": null,
  "missing": [
    "Bitcoin reaching block 99999999"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026 | **9 of 12 right (with cve and onchain: 25 of 30, previous version 13 of 30)** |
| Previous version, an earlier test the same day | 25 right, 9 partly right, 4 wrong of 38 other questions |
| Telegraph's own validation | Inconclusive on 25 December: Telegraph asked 0 questions. This is not a pass |
| Telegraph score, read on 30 December | 0.5607 in epoch 308, rank 4. From 0 to 1 over 30 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. Faults corrected after the new test were checked on the same questions, so only the first try is given here.

### What this version changed

- It takes dates and block hashes, and compares up to five blocks.
- It answers in the unit asked for, for a fleet of a given size, and with or without fees.
- It sets earnings against a stated power cost and uses a stated bitcoin price.
- It answers yes or no when the question states a figure.
- A second server is asked if the first one fails.

## Limits

- Bitcoin only.
- Asked for the first block of a day, it uses that day's last block, and says so.
- Both servers run the same mempool software.
- The registered miner file is older than this version: through Telegraph the service still gets only a block height. Direct calls can use everything above.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads the block and calculates (subsidy + fees) x 86400 x 10^15 / (difficulty x 2^32). The reply gives every input, so you can repeat the sum. No model is involved when `block_height` is sent alone.

- Source: [src/hashprice.mjs](../../src/hashprice.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `4787c5e6124c3afa23d7b1f9c6d954130e011f73515871caa662842df913a3a4`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs hashprice`

## Data sources

- [mempool.space API](https://mempool.space/docs/api). Block, difficulty and price data, with mempool.emzy.de as the second server. It limits request rates; its terms for this use are not confirmed.
