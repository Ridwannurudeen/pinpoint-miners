# Company registry lookup

Looks up a company in the GLEIF register of Legal Entity Identifiers: legal name, LEI, registry number, whether the entity is active, jurisdiction, registered address and incorporation date. A name that fits several companies returns each candidate with its LEI and status. It does not guess from a near match.

`POST https://miners.gudman.xyz/registry` | Miner [7690](https://devnode.telegraphprotocol.com/api/miners/7690) | Intent `CORPORATE_REGISTRY_LOOKUP_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/registry -H 'content-type: application/json' -d '{"company":"Tesco PLC","jurisdiction":"United Kingdom"}'
```

Main fields of the reply, read on 30 December 2026. The answer text also gives the registered address:

```json
{
  "status": "answered",
  "legal_name": "TESCO PLC",
  "lei": "2138002P5RNKC5W2JZ46",
  "active": true,
  "entity_status": "ACTIVE",
  "registration_status": "ISSUED",
  "jurisdiction": "GB",
  "registered_as": "00445790",
  "registry_authority": "Companies House",
  "incorporated": "1947-11-27"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/registry -H 'content-type: application/json' -d '{"company":"Zzyzx Quuxberg Holdings","jurisdiction":"United Kingdom"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "No GLEIF record was found for \"Zzyzx Quuxberg Holdings\" in United Kingdom (GB). GLEIF does not record directors or owners.",
  "legal_name": null,
  "lei": null,
  "active": null,
  "missing": [
    "a GLEIF record for \"Zzyzx Quuxberg Holdings\" registered in United Kingdom (GB)"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Telegraph's own validation | Approved, 4 of 4, on 29 December |
| Telegraph score, read on 30 December | 0 in epoch 310, rank 24. From 0 to 0.9885 over 5 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime), since 30 December 2026 |

Our own blind tests, on a private test copy on our server, not at the public address, with ten or twelve new questions each, written before the service was asked. We wrote the questions and judged every reply against a public source fetched after the reply. These are first tries: the faults they found were fixed afterwards.

| Test | Right | What was wrong |
|---|---|---|
| 28 December | 10 of 10 | None |
| 29 December | 10 of 10 | None |

The questions, the replies and our findings are in [test-files/new-services](../../test-files/new-services/README.md).

### Known faults and what was not tested

- After the second test, we changed how a name is matched: AG, GmbH, PLC, Ltd, SA, NV, S.p.A. and other legal forms, in short or long spelling, count as one name; `active` is true only if GLEIF's entity status is ACTIVE (the LEI's own registration status is given apart); and one near match is no longer returned as the company. On 29 December we asked 15 companies of eleven countries through the code; all 15 were answered with an active entity. That was our own check and not a blind test, and it only shows that these companies were found.
- Telegraph asked four questions and passed all four.

## Limits

- Only entities that have an LEI. Many companies have none, and for them the answer is `cannot_determine`, not "does not exist".
- GLEIF holds no directors, owners or accounts, and the answer says so.
- Only an exact legal-name match (after the legal-form rule) is answered.
- The data is as current as the entity's last update of its record at the LEI issuer.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code asks the GLEIF API by LEI or registry number first, then by legal name within the jurisdiction, and compares names exactly. No model is involved when `company` is sent.

- Source: [src/registry.mjs](../../src/registry.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `aa331265679a270c6376fe7b3d5d8073415da85343313a9bdc5dc73b80810cc1`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs registry`

## Data sources

- [GLEIF LEI records API](https://www.gleif.org/en/lei-data/gleif-api). LEI data is published by GLEIF under [CC0](https://www.gleif.org/en/about/open-data).
