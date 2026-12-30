# Transaction lookup

Looks up a transaction by its hash on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet or BNB Smart Chain, and says whether it succeeded, failed, is still waiting or is not found. It gives the block, the sender, the recipient, the value, the full fee and the token transfers.

`POST https://miners.gudman.xyz/tx` | Miner [7349](https://devnode.telegraphprotocol.com/api/miners/7349) | Intent `ONCHAIN_TX_LOOKUP_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/tx -H 'content-type: application/json' -d '{"tx_hash":"0xfd1d16f41af8fa623da2cd596b102b0a7d668fc19723b3e3fef3fe89b3d8fd20","chain":"ethereum"}'
```

Main fields of the reply:

```json
{
  "status": "reverted",
  "block_number": 21000000,
  "value_eth": 0.058,
  "from": "0x3dbcc158eca1151de4eb7196df995d2beb6df293",
  "to": "0x881d40237659c251811cec9c364ef91dc08d300c",
  "fee_eth": 0.003713799814345971,
  "timestamp": "2024-10-19T13:45:47.000Z",
  "token_transfers": []
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/tx -H 'content-type: application/json' -d '{"tx_hash":"0x12"}'
```

```json
{
  "status": "invalid_input",
  "block_number": null,
  "value_eth": null,
  "missing": [
    "a valid transaction hash"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 9 of 10, 2 of 2 |
| Telegraph's own validation | Approved, 3 of 4 graded questions (5 asked), on 29 December |
| Telegraph score, read on 30 December | 0.5 in epoch 310, rank 18. From 0 to 0.9999 over 8 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- One chat excerpt was read as uncertain and refused. The same question was answered right in 8 of 8 repeats, so a loose text can now and then be refused.

## Limits

- Six chains only.
- It rests on free public nodes, so it can be slow or unable to answer at busy times.
- A not-found answer on Polygon PoS or OP Mainnet rests on two full-history nodes; if one of them is unavailable, the answer is `cannot_determine`.
- Coins that a contract moves while it runs (internal transfers) are not visible. Token transfers are read from the receipt.
- A transaction sent seconds ago may not have reached the nodes yet.
- One caller can have 20 unknown hashes a minute searched in full on every chain. A search of one or two named chains is not limited.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads the transaction and its receipt from public nodes and looks for a second node that agrees; `source` names them. It says `not_found` only if enough full-history nodes of every chain searched do not know the hash: three on Ethereum, Arbitrum One, Base, BNB Smart Chain and Sepolia, and two on Polygon PoS and OP Mainnet. If one of the two full-history nodes on Polygon PoS or OP Mainnet is unavailable, an unknown hash there becomes `cannot_determine`. If the nodes cannot be read, it says that instead. No model is involved when `tx_hash` is sent alone or with `chain`.

- Source: [src/tx.mjs](../../src/tx.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `f723d6607e73a534a338b9a4f7fdd66a14e83fcbc3932288bcca2f4b5825f10a`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs tx`

## Data sources

- Public nodes for transactions. Nodies, Sentio, PublicNode, BlockVectra, NodeReal, BNB Chain, and the public endpoints of Arbitrum, Base and OP Mainnet; the source file lists them. As we read their terms, [Nodies](https://www.nodies.app/terms-of-use), [PublicNode](https://www.publicnode.com/terms) and [BlockVectra](https://blockvectra.com/en/terms/) allow this use. Permission for Sentio, NodeReal, BNB Chain, Arbitrum, Base and OP Mainnet is not confirmed; Base and Optimism call their public endpoints unsuitable for production. Three full-history nodes answer on Ethereum, Arbitrum One, Base, BNB Smart Chain and Sepolia; two on Polygon PoS and OP Mainnet. PublicNode is lookup-only on Polygon PoS and Sepolia (it forgets old transactions), BlockVectra is lookup-only on BNB Smart Chain, and Nodies is lookup-only on OP Mainnet.
