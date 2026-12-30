# US dollar to Swedish krona

Gives the mid-market rate between the US dollar and the Swedish krona, both ways round, and says when the rate is from and whether it is live.

`POST https://miners.gudman.xyz/fx` | Miner [7346](https://devnode.telegraphprotocol.com/api/miners/7346) | Intent `FX_NOW_SEK` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/fx -H 'content-type: application/json' -d '{"currency":"SEK"}'
```

Main fields of the reply, read on 26 December 2026. The figures move:

```json
{
  "status": "answered",
  "rate": 10.4905,
  "currency": "SEK",
  "inverse_rate": 0.0953241,
  "rate_type": "latest mid-market rate, not live",
  "answer": "1 US dollar buys 10.4905 Swedish kronor, and 1 Swedish krona buys 0.0953241 US dollars. This is the latest mid-market rate, set 2026-12-26 14:59 UTC, not a live quote: the currency market is closed."
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/fx -H 'content-type: application/json' -d '{"currency":"crowns"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "\"crowns\" can mean several currencies (SEK, NOK, DKK, ISK), so no rate was looked up.",
  "rate": null,
  "missing": [
    "which currency \"crowns\" means"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 10 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 8 of 10 and 1 of 2 on the second set. A third set was unseen when the service first met it: 10 of 10 and 3 of 3 |
| Telegraph's own validation | Approved, 1 of 1, on 27 December |
| Telegraph score, read on 30 December | 0.97 in epoch 308, rank 19. From 0.81 to 1 over 11 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- No miss in this run. The sets are small, so rare faults can remain.
- One exam covered the shared engine, not one per currency.

## Limits

- The krona feed gets a new figure only after a move of 0.3%, or once a day. The rate can be that far behind the market, and is often marked "not live" even while the market is open.
- The rate is the middle of the market, without the fee or margin of a bank or card.
- It is called live only while the market is open and the figure is less than an hour old.
- If the sources are more than 3% apart it gives no figure. A smaller error in one source would not be noticed.
- It makes no forecasts.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads a Chainlink market feed on Polygon, for which two of three public nodes must report the same figure, and compares it with daily rates. If the sources are more than 3% apart, it gives no figure. No model is involved when `currency` is sent. The [euro](../fx-eur/README.md), [krona](../fx-sek/README.md) and [Canadian dollar](../fx-cad/README.md) rates and [currency conversion](../convert/README.md) share one engine.

- Source: [src/fx.mjs](../../src/fx.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `296248b04aa8c02ebf3e809d68f94488187f225e3be65f8411355438d98407c8`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs fx-sek`

## Data sources

- [Chainlink data feeds](https://data.chain.link/). Read from public chains. Whether Chainlink's terms allow this use is not confirmed.
- Public blockchain nodes on Polygon: PublicNode, BlockVectra and `rpc-mainnet.matic.quiknode.pro` (QuickNode). Two of the three must report the same Chainlink round before it is used. As we read their terms, PublicNode and BlockVectra allow this use; QuickNode's terms require an account for its products and do not state permission for the public endpoint.
- [currency-api](https://github.com/fawazahmed0/exchange-api). Daily rates, used as a cross-check and for currencies without a market feed. CC0 1.0.
- [Frankfurter](https://frankfurter.dev). Central-bank rates, used as a cross-check and for past dates. Its site allows commercial use, paid products included.
- [European Central Bank euro reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Source: ECB, for past dates only, read through Frankfurter. The rates can be had free of charge from the ECB's website.
