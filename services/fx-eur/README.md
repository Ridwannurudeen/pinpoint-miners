# US dollar to euro

Gives the mid-market rate between the US dollar and the euro, both ways round, and says when the rate is from and whether it is live.

`POST https://miners.gudman.xyz/fx` | Miner [7345](https://devnode.telegraphprotocol.com/api/miners/7345) | Intent `FX_NOW_EUR` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/fx -H 'content-type: application/json' -d '{"currency":"EUR"}'
```

Main fields of the reply, read on 26 December 2026. The figures move:

```json
{
  "status": "answered",
  "rate": 0.93423,
  "currency": "EUR",
  "inverse_rate": 1.0704,
  "rate_type": "latest mid-market rate, not live",
  "answer": "1 US dollar buys 0.93423 euros, and 1 euro buys 1.0704 US dollars. This is the latest mid-market rate, set 2026-12-26 17:25 UTC, not a live quote: the currency market is closed."
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/fx -H 'content-type: application/json' -d '{"currency":"HRK"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "Croatian kunas (HRK) no longer exist: euros (EUR) replaced them on 2023-01-01 at 7.5345 HRK for 1 EUR, so there is no current rate.",
  "rate": null,
  "missing": [
    "a currency in use; ask for EUR instead"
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
| Telegraph score, read on 30 December | 0.71 in epoch 307, rank 36. From 0.71 to 0.99 over 15 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- No miss in this run. The sets are small, so rare faults can remain.
- One exam covered the shared engine, not one per currency.

## Limits

- The euro feed gets a new figure after a move of 0.01%, or once a day.
- The rate is the middle of the market, without the fee or margin of a bank or card.
- It is called live only while the market is open and the figure is less than an hour old.
- If the sources are more than 3% apart it gives no figure. A smaller error in one source would not be noticed.
- It makes no forecasts.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads a Chainlink market feed on Polygon, for which two of three public nodes must report the same figure, and compares it with daily rates. If the sources are more than 3% apart, it gives no figure. No model is involved when `currency` is sent. The [euro](../fx-eur/README.md), [krona](../fx-sek/README.md) and [Canadian dollar](../fx-cad/README.md) rates and [currency conversion](../convert/README.md) share one engine.

- Source: [src/fx.mjs](../../src/fx.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `69420033d0c525db6571c8935b2e5525d0798f02ce40fda1774782fff29f2cf7`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs fx-eur`

## Data sources

- [Chainlink data feeds](https://data.chain.link/). Read from public chains. Whether Chainlink's terms allow this use is not confirmed.
- Public blockchain nodes on Polygon: PublicNode, BlockVectra and `rpc-mainnet.matic.quiknode.pro` (QuickNode). Two of the three must report the same Chainlink round before it is used. As we read their terms, PublicNode and BlockVectra allow this use; QuickNode's terms require an account for its products and do not state permission for the public endpoint.
- [currency-api](https://github.com/fawazahmed0/exchange-api). Daily rates, used as a cross-check and for currencies without a market feed. CC0 1.0.
- [Frankfurter](https://frankfurter.dev). Central-bank rates, used as a cross-check and for past dates. Its site allows commercial use, paid products included.
- [European Central Bank euro reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Source: ECB, for past dates only, read through Frankfurter. The rates can be had free of charge from the ECB's website.
