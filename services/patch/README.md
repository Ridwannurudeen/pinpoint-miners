# Code patch check

Checks a claim about a code change against what GitHub shows in public. For a named public commit, pull request, workflow run or repository, it reads the check-runs and commit statuses through the GitHub REST API and says whether they succeeded. It can also judge a diff, or test and build results, that come with the question. It never runs code and never fetches a repository to run it.

`POST https://miners.gudman.xyz/patch` | Miner [7685](https://devnode.telegraphprotocol.com/api/miners/7685) | Intent `CODE_PATCH_VERIFY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/patch -H 'content-type: application/json' -d '{"query":"https://github.com/psf/requests/pull/7671"}'
```

Main fields of the reply, read on 30 December 2026. The answer text also gives the merge time and the number of check-runs, which GitHub can still change:

```json
{
  "status": "answered",
  "conclusion": "success",
  "passed": true,
  "commit": "3aa6f321c0c7d8639aa02b14d3f2707cd31716a1",
  "pipeline": "https://github.com/psf/requests/pull/7671"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/patch -H 'content-type: application/json' -d '{"query":"acme/widgets@3f2a9c1d"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "repository acme/widgets was not found publicly on GitHub, so no verdict can be given.",
  "conclusion": null,
  "passed": null,
  "commit": null,
  "pipeline": null,
  "missing": [
    "a public repository acme/widgets"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Telegraph's own validation | Approved, 4 of 5, on 29 December. The record on the node does not show which question failed |
| Telegraph score, read on 30 December | 0.0013 in epoch 310, rank 9. From 0 to 0.9901 over 6 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime), since 30 December 2026 |

Our own blind tests, on a private test copy on our server, not at the public address, with ten or twelve new questions each, written before the service was asked. We wrote the questions and judged every reply against a public source fetched after the reply. These are first tries: the faults they found were fixed afterwards.

| Test | Right | What was wrong |
|---|---|---|
| 28 December, first version | 1 of 10 | It read nothing from GitHub then: nine questions that named a commit, a pull request or a run got no answer, or repeated the question's own wrong claim |
| 29 December, after a rewrite and the fixes | 8 of 10 | A casual repository name ("that vite repo") and a bare owner/repo were not read |
| 29 December, new questions | 10 of 10 | None |

The questions, the replies and our findings are in [test-files/new-services](../../test-files/new-services/README.md).

### Known faults and what was not tested

- The casual name and bare owner/repo faults of the second test were fixed afterwards and checked on the same questions. The third test used new questions and found nothing; it is the latest blind test.
- Later changes were not tested blind: commit statuses are read as well as check-runs (so a failing status is not called a success), the cache is bounded, and a request over 50,000 characters is refused. They have unit tests only.
- Telegraph asked five questions and passed four. We do not know which one it did not pass.

## Limits

- Public GitHub repositories only. GitHub allows 60 requests an hour per address without a key; the server shares that between all callers. When GitHub refuses, the service says so and gives no verdict.
- A pull request is judged by the checks of its head commit. Checks on the merge commit, recorded after the merge, are named but do not decide.
- Check-run counts change while a run is going and after it; the figures in an answer are those of the moment it names.
- A casual repository name is resolved from a built-in list of well-known repositories, or by one GitHub search with a clear top match, and the answer says so. Otherwise it asks for owner/repo.
- A diff alone is reviewed by a language model against itself, which is not a test. Nothing is executed.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads the run, the pull request or the commit and its check-runs and statuses from api.github.com, and counts them: the worst result decides. A claim in the question ("this run succeeded, right?") is never taken as a result; a yes/no question is answered Yes or No first. No model is involved when patch or query is just one GitHub address or owner/repo. Other free text is read by a language model, which must read it twice with the same result.

- Source: [src/patch.mjs](../../src/patch.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `41a5754b6ba2955a589159569f856c5703fd265374845ad88b64fcf648beb00d`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs patch`

## Data sources

- [GitHub REST API](https://docs.github.com/en/rest). Read without a key, for public repositories. Whether its terms cover this use, we have not confirmed.
