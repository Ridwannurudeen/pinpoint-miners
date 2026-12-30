# Regression check

Compares two test runs and tells new failures from old ones. It also reviews a described code change, or the evaluation of a statistical regression model.

`POST https://miners.gudman.xyz/regression` | Miner [7124](https://devnode.telegraphprotocol.com/api/miners/7124) | Intent `REGRESSION_VERIFY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/regression -H 'content-type: application/json' -d '{"query":"Compare the two runs. Baseline: test_login passed, test_cart passed, test_export failed. Current: test_login passed, test_cart failed, test_export failed. Did anything regress?"}'
```

The public uptime check asks this question too. It expects:

```json
{
  "status": "answered",
  "regression_found": true,
  "failing_tests": [
    "test_cart"
  ]
}
```

Leave out the baseline run, and the service returns `cannot_determine`, no verdict on a regression, and the baseline results in `missing`.

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026, version of 14:27 UTC | **This service was not part of the new test** |
| Present version, live since 17:59 UTC that day | 30 of 30 questions seen before; 28 of 28 on seven new questions, asked four times each |
| Previous version, an earlier test the same day | 7 right, 1 partly right, 0 wrong of 8 other questions |
| Telegraph's own validation | Approved, 4 of 5, on 25 December |
| Telegraph score, read on 30 December | 0.996 in epoch 310, rank 1. From 0 to 0.9999 over 39 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves.

Used in [two worked cases](../../mission18/README.md): 9 requests through Telegraph on 25 and 26 December, all with the expected verdict. Telegraph chose this service itself for one of them. We sent all of them, to an earlier version.

### What this version changed

- Exit codes, and what a program does with each input, are judged against the baseline. If the same input is treated otherwise than before, and the question does not call that wanted, it is a regression.

## Limits

- It does not run test suites or open repositories.
- In the earlier test it did not mention that a supplied summary line ("3 passed, 0 failed") contradicted the test results. The verdict was right. It now adds a note in such a case; that change came after the test.
- Every question is read by a model, so the daily limits below always apply.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Two full test runs are compared by code, test by test. Without two runs, a language model judges the change or the evaluation and must reach the same verdict twice; the `source` field of the reply says so.

- Source: [src/regression.mjs](../../src/regression.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `9891ac52eef6665552c69e7e3d702fbe8dab27140dc51427b2e6d5ea57bf44cc`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs regression`
