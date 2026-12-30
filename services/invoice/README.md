# Invoice reconciliation

Compares an invoice with a purchase order, a goods receipt or a ledger, and names each figure that is off.

**Do not approve a payment on its answer alone.** The previous version sometimes said "reconciles" when it should not. This version checks for the cases we found, but 10 of 32 unseen invoice and sanctions questions were still not right at the first try.

`POST https://miners.gudman.xyz/invoice` | Miner [7121](https://devnode.telegraphprotocol.com/api/miners/7121) | Intent `INVOICE_LEDGER_RECONCILE_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/invoice -H 'content-type: application/json' -d '{"query":"Check invoice INV-303 against purchase order PO-79. Invoice: 20 Filter K2 at 4.00 = 80.00; total 80.00. Purchase order: 15 Filter K2 at 4.00."}'
```

The public uptime check asks this question too. It expects:

```json
{
  "status": "answered",
  "reconciled": false
}
```

Leave out the order, and the service returns `cannot_determine`, no verdict, and the missing document in `missing`.

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026 | **22 of 32 right, together with sanctions (previous version: 11 of 32)** |
| Previous version, an earlier test the same day | 7 right, 4 partly right, 9 wrong of 20 other questions |
| Telegraph's own validation | Inconclusive on 25 December: Telegraph asked 0 questions. This is not a pass |
| Telegraph score, read on 30 December | 0.0067 in epoch 309, rank 1. From 0 to 0.9975 over 10 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. Faults corrected after the new test were checked on the same questions, so only the first try is given here.

Through Telegraph: [one paid request with its receipt](../../evidence/paid-2026-12-26.json), sent by us on 26 December with a staged example.

### What this version changed

- It compares currencies and payment terms, and notices an invoice posted twice.
- It accepts a correct part delivery and names what is still open, converts packs to pieces, and applies a stated tolerance.
- It subtracts credit notes and uses the latest revision of an order.
- If two versions of a document contradict each other, it asks which one is right.
- `discrepancy` gives the net amount of money where it can be worked out.

## Limits

- It sees only the documents in the question, not an accounting system.
- Every question is read by a model, so the daily limits below always apply.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

A language model copies the figures from the text, at least twice, and every figure must appear in the question. Code then does the comparisons and sums. If the amount due depends on special terms, such as tiered prices or a deposit, a language model works it out and must reach the same figures twice; the `source` field of the reply says so.

- Source: [src/invoice.mjs](../../src/invoice.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `3b3ca7e187affe7c6aca7226f9a66d5e4ee3e7c325c437d305c9f4f67507dd87`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs invoice`
