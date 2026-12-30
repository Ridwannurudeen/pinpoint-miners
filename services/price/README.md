# Crypto price

Gives the current US dollar price of a cryptocurrency from at least two venues that agree to within 2%, each with its price and time. It gives no price for a ticker that stands for two coins.

`POST https://miners.gudman.xyz/price` | Miner [7348](https://devnode.telegraphprotocol.com/api/miners/7348) | Intent `CRYPTO_PRICE_USD` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/price -H 'content-type: application/json' -d '{"symbol":"MATIC"}'
```

Main fields of the reply, read on 30 December 2026. The figures move:

```json
{
  "status": "answered",
  "price_usd": 0.05593492,
  "symbol": "POL",
  "name": "Polygon",
  "answer": "0.05593492 US dollars is the current price of Polygon (POL), from 2 venues that agree to within 0.05%. MATIC was renamed POL, one for one."
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/price -H 'content-type: application/json' -d '{"symbol":"LUNA"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "LUNA stands for more than one asset: the new Terra (LUNA, from May 2022) or Terra Classic (LUNC). Say which one is meant.",
  "price_usd": null,
  "venues": null,
  "missing": [
    "the full name of the asset"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 19 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 10 of 10, 2 of 2 |
| Telegraph's own validation | Approved, 2 of 2, on 28 December |
| Telegraph score, read on 30 December | 0.98 in epoch 308, rank 26. From 0.834 to 0.995 over 13 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- One question was refused, in which the word "one" stands in capitals for emphasis. An earlier version took it for a coin with the ticker ONE and gave a wrong price. That is fixed, but the question can still end in a refusal.

## Limits

- Current prices only: no past prices, forecasts, market values or advice. A question about a past price is declined, but a `date` sent beside `symbol` is ignored and you get the current price.
- Exchange prices can be up to 30 minutes old; every venue is shown with its time.
- The venues are not fully independent: Hyperliquid computes its price from several of the same exchanges.
- An ordinary word in lower case, such as "near" or "one", counts as a ticker only in a short question about its price.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code finds out which asset is meant, follows renamed tickers, and takes the median of fresh prices from exchanges, an oracle and Chainlink feeds. One clear outlier is left out and named. No model is involved when `symbol` is sent.

- Source: [src/price.mjs](../../src/price.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `43aed9838237164f81d0f3804813616c9382e58a636c01781124ec94b0f2a249`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs price`

## Data sources

- [CoinLore](https://www.coinlore.com). Exchange prices provided by CoinLore. Its API page allows personal and commercial use and asks for this link. Its general terms forbid commercial use of site content without consent; we rely on the API page (both read on 26 December 2026).
- Hyperliquid oracle price. From its public API. Its terms for this use are not confirmed.
- [Chainlink data feeds](https://data.chain.link/). Read from public chains. Whether Chainlink's terms allow this use is not confirmed.
- Public blockchain nodes for Chainlink feeds. On Polygon: PublicNode and BlockVectra. On BNB Chain: `bsc-dataseed.bnbchain.org`, PublicNode and BlockVectra. On Arbitrum: `arb1.arbitrum.io/rpc`, PublicNode and BlockVectra. The source file lists them. One node per chain that answers is enough for the feed. As we read their terms, PublicNode and BlockVectra allow this use; permission for `bsc-dataseed.bnbchain.org` and `arb1.arbitrum.io/rpc` is not confirmed.
