# On-chain balance at a block

Gives the native-coin balance and the transaction count of an address at a stated block on Ethereum, Polygon PoS or Arbitrum One, and whether the address is a contract.

`POST https://miners.gudman.xyz/onchain` | Miner [7125](https://devnode.telegraphprotocol.com/api/miners/7125) | Intent `ONCHAIN_METRIC_VERIFY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/onchain -H 'content-type: application/json' -d '{"address":"0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe","block":15000000}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "chain": "ethereum",
  "balance": "344270.355903185816963191",
  "tx_count": 0,
  "is_contract": true,
  "as_of": "block 15000000 (2022-06-21T02:28:20.000Z)"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/onchain -H 'content-type: application/json' -d '{"address":"0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe","block":999999999}'
```

```json
{
  "status": "cannot_determine",
  "balance": null,
  "missing": [
    "ethereum reaching block 999999999"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026 | **9 of 9 right (with hashprice and cve: 25 of 30, previous version 13 of 30)** |
| Previous version, an earlier test the same day | 16 right, 1 partly right, 1 wrong of 18 other questions |
| Telegraph's own validation | Inconclusive on 25 December: Telegraph asked 0 questions. This is not a pass |
| Telegraph score, read on 30 December | 0.572 in epoch 310, rank 10. From 0 to 0.9996 over 30 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. Faults corrected after the new test were checked on the same questions, so only the first try is given here.

Through Telegraph: [one paid request with its receipt](../../evidence/paid-2026-12-26.json), sent by us on 26 December with a staged example.

### What this version changed

- It answers yes or no when the question states a balance or a transaction count.
- It says whether the address is a contract.

## Limits

- Native coin only, no tokens.
- If only one node answers in time, the figure rests on that node; `confirmed_by` is then 1. Old-block Ethereum answers can be confirmed by one source: when only one archive node replies in time, the answer rests on it. In tests on 30 December 2026 some Ethereum answers had one confirming source, with the same value.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code asks public nodes and compares their answers. A second node has 4 seconds to confirm or contradict the first. If two that answer disagree, the service says so and gives no figure. If no second node answers in time, the figure rests on the first and `confirmed_by` is 1. `confirmed_by` says how many agreed. No model is involved when the fields are sent.

- Source: [src/onchain.mjs](../../src/onchain.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `ca1379870c5fe97893aa047ad23f505d3089e7ec59dd3bbc5b4208fc251fef76`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs onchain`

## Data sources

- Public nodes for balances and transaction counts. On Ethereum: dRPC, MEV Blocker (`rpc.mevblocker.io`), BlastAPI, PublicNode and BlockVectra. On Polygon PoS: dRPC, QuickNode (`rpc-mainnet.matic.quiknode.pro`), PublicNode and BlockVectra. On Arbitrum One: BlastAPI, Arbitrum (`arb1.arbitrum.io/rpc`), Nodies, PublicNode and BlockVectra. The source file lists them.
- As we read their terms, PublicNode, BlockVectra and Nodies allow automated use. PublicNode and BlockVectra serve recent state only: PublicNode asks for a personal token for archive requests and BlockVectra keeps the most recent 1000 blocks. Old-block state is served by archive nodes: dRPC, MEV Blocker and BlastAPI on Ethereum; dRPC and QuickNode on Polygon PoS; BlastAPI and Nodies on Arbitrum One.
- dRPC's terms limit use to personal use unless one represents an entity; it is kept for old-block state because no keyless provider with confirmed terms serves archive state there. Permission for MEV Blocker, BlastAPI, QuickNode and the Arbitrum public endpoint is not confirmed. BlastAPI's site says it is deprecated and its products are no longer available; its endpoints still answered on 30 December 2026.
