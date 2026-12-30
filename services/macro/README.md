# Macro indicators

Gives a country's unemployment rate for a year, or the latest year with a value, in percent. It also gives other annual World Bank indicators: inflation, GDP growth, population growth, interest rates, and the female, male and youth unemployment rates. Each reply names the country, the World Bank indicator code, the year and the date the World Bank last updated the series.

`POST https://miners.gudman.xyz/macro` | Miner [7689](https://devnode.telegraphprotocol.com/api/miners/7689) | Intent `MACRO_ECONOMIC_INDICATOR_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/macro -H 'content-type: application/json' -d '{"country":"Germany","indicator":"unemployment rate","year":2023}'
```

Main fields of the reply, read on 30 December 2026:

```json
{
  "status": "answered",
  "rate_pct": 3.071,
  "country": "Germany",
  "country_code": "DEU",
  "indicator": "Unemployment, total (% of total labor force) (modeled ILO estimate)",
  "indicator_code": "SL.UEM.TOTL.ZS",
  "year": 2023,
  "updated": "2026-12-16"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/macro -H 'content-type: application/json' -d '{"country":"Atlantis","indicator":"unemployment rate"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "\"Atlantis\" is not a country or territory in the World Bank's country list.",
  "rate_pct": null,
  "country": null,
  "indicator_code": null,
  "year": null,
  "missing": [
    "a World Bank country name or its ISO code"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Telegraph's own validation | Approved, 3 of 4, on 29 December. The record on the node does not show which question failed |
| Telegraph score, read on 30 December | 0 in epoch 310, rank 24. From 0 to 0.9683 over 6 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime), since 30 December 2026 |

Our own blind tests, on a private test copy on our server, not at the public address, with ten or twelve new questions each, written before the service was asked. We wrote the questions and judged every reply against a public source fetched after the reply. These are first tries: the faults they found were fixed afterwards.

| Test | Right | What was wrong |
|---|---|---|
| 28 December | 9 of 10 | "aussie jobless rate 2021 pls" was not read as Australia |
| 29 December, after fixes | 10 of 10 | None |

The questions, the replies and our findings are in [test-files/new-services](../../test-files/new-services/README.md).

### Known faults and what was not tested

- In both tests the reference was the World Bank API itself, so they check that the service finds and copies the right figure. They do not check the World Bank's own data. We found no second keyless source: the IMF's data service refused our request.
- After the second test the service was extended to the female, male and youth series, GDP per capita growth and more wordings of the country name. These changes have unit tests and no blind test.
- Telegraph asked four questions and passed three. We do not know which one it did not pass.

## Limits

- Annual figures. The latest year with a value is usually the last or the one before it: on 30 December 2026 it was 2025 for the United States, Japan and India.
- The unemployment figures are modeled estimates of the International Labour Organization, as the World Bank publishes them.
- Central-bank policy rates, and figures for a gender or a group the World Bank has no series for, get `cannot_determine`. The service never gives a different series instead.
- Countries and territories of the World Bank list only; no regions or companies.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code resolves the country (names, ISO codes and common nicknames), maps the wording to one World Bank series and reads it from api.worldbank.org. A year inside the wording ("2015 unemployment rate") stays the total unemployment rate. A stated figure or a yes/no question is judged in code, with Yes or No first. No model is involved when `country` and `indicator` are sent.

- Source: [src/macro.mjs](../../src/macro.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `bd0d8f90882d514837d43a37fb13ca5ce9e7420ac1cc031c2ee50bed1d26d45b`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs macro`

## Data sources

- [World Bank Open Data API](https://data.worldbank.org/). Datasets are [CC BY 4.0](https://datacatalog.worldbank.org/public-licenses#cc-by). The unemployment series is SL.UEM.TOTL.ZS.
