# Currency conversion

Converts an amount between two national currencies at the mid-market rate, with the rate, its date, and whether it is live. If a currency name can mean several currencies, it asks.

`POST https://miners.gudman.xyz/convert` | Miner [7344](https://devnode.telegraphprotocol.com/api/miners/7344) | Intent `CURRENCY_EXCHANGE_CONVERT` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/convert -H 'content-type: application/json' -d '{"from_currency":"EUR","to_currency":"XOF","amount":100}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "converted_amount": 65596,
  "amount": 100,
  "from_currency": "EUR",
  "to_currency": "XOF",
  "rate": 655.957
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/convert -H 'content-type: application/json' -d '{"from_currency":"pesos","to_currency":"EUR","amount":1000}'
```

```json
{
  "status": "cannot_determine",
  "answer": "\"pesos\" can mean several currencies (MXN, ARS, CLP, COP, PHP, DOP, UYU, CUP), so no rate was looked up.",
  "converted_amount": null,
  "rate": null,
  "missing": [
    "which currency \"pesos\" means"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 9 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 9 of 10 and 2 of 2 on the second set |
| Telegraph's own validation | Approved, 2 of 2, on 27 December |
| Telegraph score, read on 30 December | 0.64 in epoch 309, rank 28. From 0 to 1 over 16 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- One amount differed by 0.63% from our reference figure, which came from another source; we allow less. Rates from different sources are never quite equal.

## Limits

- The rate is the middle of the market, without the fee or margin of a bank or card.
- National currencies only: no cryptocurrencies or metals, and no withdrawn currencies.
- Currencies without a market feed get a daily reference rate, and the reply says so.
- A smaller error than 3% in one source would not be noticed.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads Chainlink market feeds on Polygon for 19 currencies and daily rates for the others, and compares the sources. If they are more than 3% apart, it gives no figure. No model is involved when the fields are sent. It shares its engine with the exchange rates of the [euro](../fx-eur/README.md), [krona](../fx-sek/README.md) and [Canadian dollar](../fx-cad/README.md).

- Source: [src/convert.mjs](../../src/convert.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `75a5479cdf55344ee3fd19750dba7404b19cc9a78c6bdb3abc3327d0d04c8a13`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs convert`

## Data sources

- [Chainlink data feeds](https://data.chain.link/). Read from public chains. Whether Chainlink's terms allow this use is not confirmed.
- Public blockchain nodes on Polygon: PublicNode, BlockVectra and `rpc-mainnet.matic.quiknode.pro` (QuickNode). Two of the three must report the same Chainlink round before it is used. As we read their terms, PublicNode and BlockVectra allow this use; QuickNode's terms require an account for its products and do not state permission for the public endpoint.
- [currency-api](https://github.com/fawazahmed0/exchange-api). Daily rates, used as a cross-check and for currencies without a market feed. CC0 1.0.
- [Frankfurter](https://frankfurter.dev). Central-bank rates, used as a cross-check and for past dates. Its site allows commercial use, paid products included.
- [European Central Bank euro reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Source: ECB, for past dates only, read through Frankfurter. The rates can be had free of charge from the ECB's website.
