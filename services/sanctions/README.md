# Sanctions screening

Screens a person, organisation, vessel or crypto wallet against the OFAC, UN Security Council and EU sanctions lists. The reply names the entry, the list, the programme and the date of each list.

`POST https://miners.gudman.xyz/sanctions` | Miner [7120](https://devnode.telegraphprotocol.com/api/miners/7120) | Intent `SANCTIONS_SCREENING_MATCH_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/sanctions -H 'content-type: application/json' -d '{"name":"SUEX OTC, S.R.O."}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "verdict": "match",
  "matched": true,
  "lists": [
    "OFAC SDN",
    "OFAC Consolidated",
    "UN Security Council",
    "EU Consolidated"
  ],
  "answer": "Match: \"SUEX OTC, S.R.O.\" is SUEX OTC, S.R.O. on the OFAC SDN list (programme CYBER2, listed 2021-09-21, entry 33151). This rests on the name alone; confirm it with an address or registration number."
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/sanctions -H 'content-type: application/json' -d '{"name":"0x12"}'
```

```json
{
  "status": "invalid_input",
  "verdict": null,
  "matched": null,
  "missing": [
    "a valid wallet address"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026, version of 14:27 UTC | **22 of 32 right, together with invoice (previous version: 11 of 32)** |
| Present version, live since 18:13 UTC that day | 20 of 20 questions and 5 of 5 failure cases, all seen before; 21 of 21 questions about removals; 30 of 30 on ten new questions, asked three times each. All are our own questions, so this is not a blind test |
| Previous version, an earlier test the same day | 15 right, 6 partly right, 3 wrong of 24 other questions |
| Telegraph's own validation | Inconclusive on 27 December: Telegraph asked 0 questions. This is not a pass. An earlier miner file was approved, 4 of 5, on 24 December |
| Telegraph score, read on 30 December | 0.5 in epoch 310, rank 27. From 0 to 0.9732 over 41 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves.

Through Telegraph: [one paid request with its receipt](../../evidence/paid-2026-12-26.json), sent by us on 26 December with a staged example.

### What this version changed

- It checks the EU list, and shows one party on every list that names it.
- A different company form, such as Pte Ltd against LLC, gives `possible_match` instead of a confirmed match.
- Each party named in one question gets its own answer.
- Two conflicting birth dates are pointed out.
- A document number that is listed under another name gives `possible_match`, not a match.

### Entries that OFAC has removed

If a name is not on the lists now, the service also says whether OFAC took it off the SDN list and when. It knows 5,956 removals from 2005 through 18 December 2026. Asked about a past date, it says:

- **Match**, only if OFAC's own listing and removal dates cover that date.
- **Possible match, needs review**, at most, if only OFAC's yearly files of 2005 to 2022 show it. They do not link a listing to its removal, except by name.
- **Cannot determine**, if the date of listing is not known.

Removed entries are found by exact name or number only. Nothing before 2005 is known, and removals by the UN and the EU are not covered.

## Limits

- A match on a name is a lead to review, not a legal finding.
- No UK list. The reply says that it was not checked, and a question about the UK list alone gets no verdict.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code compares names against the downloaded lists, allowing for word order, accents and common spelling differences, and uses a birth date to rule people out. No model is involved when `name` is sent.

- Source: [src/sanctions.mjs](../../src/sanctions.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `7a1c13579a6e3dc0d174f480f7bab2ab307136374c21d92b176309e618dcf4c3`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs sanctions`

## Data sources

- [OFAC Sanctions List Service](https://sanctionslist.ofac.treas.gov/). SDN and Consolidated lists, and removals from the SDN list since 2005, US Department of the Treasury. A US government publication; we have not found separate reuse terms.
- [United Nations Security Council Consolidated List](https://scsanctions.un.org/consolidated). The [terms of use](https://www.un.org/en/about-us/terms-of-use) of the UN website allow personal, non-commercial use and no redistribution. We have not confirmed whether they cover this list. It is therefore not included here, apart from three entries that the tests need; the refresh script downloads it from the UN.
- [EU consolidated financial sanctions list](https://data.europa.eu/data/datasets/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions). Source: European Commission, © European Union. The Commission publishes this file under its [reuse notice](https://eur-lex.europa.eu/eli/dec/2011/833/oj) (Decision 2011/833/EU): reuse is allowed with credit. Changed by us: reduced to names, birth dates, identifiers, programmes and dates.
