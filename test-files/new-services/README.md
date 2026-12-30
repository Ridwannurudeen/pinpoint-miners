# Blind tests of the five newest services

Patch, temperature, macro, registry and supply were tested in four rounds on 28 and 29 December 2026. Each round used new questions, written before the service was asked, in the mix of plain fields, plain words, awkward wording, a yes/no claim, a false claim and an impossible or ambiguous case. The service ran as a private test copy on our server, reached over an SSH tunnel, not at the public address. Every reply was then checked by us against a public source fetched after the reply. The faults each round found were fixed afterwards, so each round is a first try on the code of that day, and the next round is on newer code.

| Round | Date | Patch | Temperature | Macro | Registry | Supply |
|---|---|---|---|---|---|---|
| 1 | 28 December | 1 of 10 | 9 of 10 | 9 of 10 | 10 of 10 | 6 of 10 |
| 2 | 29 December | 8 of 10 | 10 of 10 | 10 of 10 | 10 of 10 | 8 of 10 |
| 3 | 29 December | 10 of 10 | not asked | not asked | not asked | 6 of 10 |
| 4 | 29 December | not asked | not asked | not asked | not asked | 11 of 12 |

Every round also asked the transfer checker, a service that Telegraph rejected and that is not part of this repository; its questions, replies and findings are left out of these files.

## Files

For each round `round-N`: `-questions.md` (the questions and what we expected), `-replies.jsonl` (one line per request: id, kind, body, the time, the reply as text) and `-findings.md` (our check of every reply against a public source, with the exact text of each wrong reply).

## Read this before relying on them

- We wrote the questions and judged the replies ourselves.
- The files mention `docs/`, `specs/` and `OLD-QUESTIONS.md`: those are our own design notes and earlier question sets, which are not in this repository. Sections of the findings about provider terms and about the transfer checker were left out.
- Values that move (temperatures, supplies, the latest commit) were re-read at the time of the reply, so the figures in the findings are those of 28 and 29 December.
- After the last round the code changed again: temperature leads with a model estimate for cities, macro and registry got more wordings and series, patch also reads commit statuses, and supply asks for the contract address when two tokens share a ticker. Those changes have unit tests in `test/` and our own live checks, but no blind round.