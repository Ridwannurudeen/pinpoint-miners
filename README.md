# Pinpoint: fourteen Telegraph services that show where each answer comes from

A team wants to forecast CO2. Tested on randomly shuffled weeks, its random forest looks twice as accurate as a linear model. Tested on later weeks, which is what a forecast has to face, it is almost five times worse. Asked through Telegraph, our regression service rejected the first test and accepted the second. [The case, with receipts](mission18/README.md)

Pinpoint is fourteen live services for questions where a confident wrong answer costs money. Each answer names its source and date. When a fact is missing, they are built to say so and give no verdict. Six are registered as Miners on the Telegraph testnet. The other eight went live on 26 December 2026 and are not registered yet.

**How good are they?** On 62 unseen questions, five of the first six services got **47 right at the first try**. The version before got 24. The eight new ones did better in our exam, but only after we had fixed faults found on the same questions. We wrote and judged all questions ourselves. Three of the six registered Miners passed Telegraph's validation; for three it ended inconclusive, which is not a pass.

**Try one now. No key, no install:**

```sh
curl -s https://miners.gudman.xyz/sanctions -H 'content-type: application/json' -d '{"name":"SUEX OTC, S.R.O."}'
```

> Match: "SUEX OTC, S.R.O." is SUEX OTC, S.R.O. on the OFAC SDN list (programme CYBER2, listed 2021-09-21, entry 33151). This rests on the name alone; confirm it with an address or registration number.

## The services

Open a page to see an example, its test results and its limits.

### The first six, since 24 December

| Service | What it does | Unseen questions right, first try | Telegraph's validation | Miner |
|---|---|---|---|---|
| [**Sanctions screening**](services/sanctions/README.md) | Screens a person, organisation, vessel or crypto wallet against the OFAC, UN Security Council and EU sanctions lists | 22 of 32, with invoice (before the changes of 17:59 and 18:13 UTC) | Approved, 4 of 5, with the previous miner file | [7120](https://devnode.telegraphprotocol.com/api/miners/7120) |
| [**Invoice reconciliation**](services/invoice/README.md) | Compares an invoice with a purchase order, a goods receipt or a ledger, and names each figure that is off | 22 of 32, with sanctions | Inconclusive, 0 asked | [7121](https://devnode.telegraphprotocol.com/api/miners/7121) |
| [**Regression check**](services/regression/README.md) | Compares two test runs and tells new failures from old ones | not in this test | Approved, 4 of 5 | [7124](https://devnode.telegraphprotocol.com/api/miners/7124) |
| [**On-chain balance at a block**](services/onchain/README.md) | Gives the native-coin balance and the transaction count of an address at a stated block on Ethereum, Polygon PoS or Arbitrum One, and whether the address is a contract | 9 of 9 | Inconclusive, 0 asked | [7125](https://devnode.telegraphprotocol.com/api/miners/7125) |
| [**CVE score lookup**](services/cve/README.md) | Gives the CVSS score, severity, vector and affected versions of a CVE, with who scored it | 7 of 9 | Approved, 4 of 4 | [7126](https://devnode.telegraphprotocol.com/api/miners/7126) |
| [**Bitcoin hashprice**](services/hashprice/README.md) | Works out what a unit of Bitcoin mining power earned per day, from a block's own subsidy, fees and difficulty | 9 of 12 | Inconclusive, 0 asked | [7127](https://devnode.telegraphprotocol.com/api/miners/7127) |

"Inconclusive, 0 asked" means that Telegraph asked no question before it activated the service. **It is not a pass.** The results shown are from 24 December to 25 December. For sanctions, a newer miner file is registered and waits for its own result.

### Eight more, since 26 December

| Service | What it does | Our exam, after fixes: questions, failure cases | Second set, after fixes | Miner |
|---|---|---|---|---|
| [**DNS records**](services/dns/README.md) | Looks up a DNS record at a public resolver and at the domain's own name servers, and says whether they agree | 20 of 20, 5 of 5 | 10 of 10, 2 of 2 | not yet |
| [**Email security**](services/email/README.md) | Reads the MX, SPF and DMARC records of a domain, and DKIM if a selector is given, and says whether its protection against forged mail is strong, partial or none, and why | 20 of 20, 5 of 5 | 10 of 10, 2 of 2 | not yet |
| [**Vulnerability triage**](services/triage/README.md) | Ranks up to 100 CVEs by what to fix first, from three public facts: known exploitation, the chance of exploitation and the severity score | 20 of 20, 5 of 5 | 9 of 10, 2 of 2 | not yet |
| [**TLS certificate check**](services/cert/README.md) | Connects to a host and says whether its certificate is valid now, and if not, exactly why: expired, wrong name, self-signed, untrusted, revoked, or an intermediate certificate missing | 20 of 20, 5 of 5 | 10 of 10, 2 of 2 | not yet |
| [**Crypto price**](services/price/README.md) | Gives the current US dollar price of a cryptocurrency from at least two venues that agree to within 2%, each with its price and time | 19 of 20, 5 of 5 | 10 of 10, 2 of 2 | not yet |
| **US dollar rate:** [euro](services/fx-eur/README.md), [Swedish krona](services/fx-sek/README.md), [Canadian dollar](services/fx-cad/README.md) | Gives the mid-market rate both ways round, and says when it is from and whether it is live | 20 of 20, 5 of 5 | 10 of 10, 2 of 2 | not yet |
| [**Currency conversion**](services/convert/README.md) | Converts an amount between two national currencies at the mid-market rate, with the rate, its date, and whether it is live | 20 of 20, 5 of 5 | 9 of 10, 2 of 2 | not yet |
| [**Transaction lookup**](services/tx/README.md) | Looks up a transaction by its hash on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet or BNB Smart Chain, and says whether it succeeded, failed, is still waiting or is not found | 20 of 20, 5 of 5 | 9 of 10, 2 of 2 | not yet |

These are **not** first-try figures. The first tries that we have are on each page; the lowest was 2 of 10, for email.

## Evidence

- **First six, unseen questions, 26 December 2026, first try:** 47 of 62 right, against 24 for the previous version. Sanctions and invoice: 22 of 32 (before: 11). Hashprice, cve and onchain: 25 of 30 (before: 13). Regression was not part of it. The version tested went live at 14:27 UTC. **Sanctions and regression changed again at 17:59 UTC, and sanctions once more at 18:13 UTC.** Their pages give the later tests, which used questions seen before or written by us for the change. Small changes followed at 15:27 UTC: a limit on the size of source replies, a stricter reading of numbers and version ranges, and a note from the regression service when a stated total contradicts the tests listed.
- **First six, version before that:** an earlier test of 126 other questions gave 84 right, 23 partly right and 19 wrong. 60 of 60 further requests to onchain, cve and hashprice were answered, up to four at a time.
- **Eight new services:** an exam of 20 questions and 5 failure cases each, and a second set of 10 and 2, on the server with the live language models.
- **Our questions and expected answers** are in [test-files](test-files/), with the saved results. Replies are included only where they were saved. You can test any service yourself; direct calls are free.
- **Telegraph's scores**, read on 26 December: sanctions 0.0007 (epoch 283, rank 8), invoice 0 (epoch 277, rank 15), regression 0.5 (epoch 283, rank 2), onchain 0.9375 (epoch 283, rank 1), cve 1 (epoch 283, rank 17), hashprice 0.9607 (epoch 283, rank 12). They change a lot from epoch to epoch; each page gives the range.
- **Uptime:** a [public check](https://github.com/Ridwannurudeen/pinpoint-uptime) on GitHub's servers asks each service a question with a known answer, every 15 minutes since 26 December. Until GitHub's own schedule starts we start the runs ourselves; its summary counts the gaps.
- **Real use:** [two worked cases](mission18/README.md). All 18 requests, with receipts, gave the expected answer; 15 were answered by our regression and cve services. We sent all of them, all to the version before 26 December, 14:27 UTC, so this is not independent demand.
- **Three more paid requests**, to [sanctions, onchain and invoice](evidence/paid-2026-12-26.json), on 26 December at 17:59 UTC, with receipts. We sent them ourselves, and the examples are staged.
- **Check it yourself:** `node check.mjs` tests every service against the live network: file hash, activation if it is registered, a known answer and a refusal. Node 22 or later, nothing to install.

## Limits

- **Do not approve a payment on the invoice service's answer alone.** The previous version sometimes said "reconciles" when it should not. This one checks for the cases we found, but 10 of 32 unseen invoice and sanctions questions were not right at the first try.
- **Your data:** questions received are saved privately on the server until 1 January 2027, then deleted.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429. The first six services and the eight new ones run in two processes, each with its own limit. Direct fields have no daily limit; only invoice and regression always need a model.
- One server, one operator. Testnet only, $0.01 in test USDC per request through Telegraph.
- The dns, email, triage and cert services were reviewed by reading the code; they have not had a full security test.
- Some data providers' terms are not confirmed. See [SOURCES.md](SOURCES.md).

## How it works

1. **Read.** Named fields such as `cve_id` need no model. Free text is read by a language model at least twice, and every value it copies must appear in the question. If the readings disagree, the service says that it could not read the question.
2. **Work.** Code does the lookups, comparisons and sums. There are two exceptions, and the reply names them: a regression question without two test runs, and an invoice with special terms. A model judges those, and must reach the same result twice.
3. **Answer.** `status` is `answered`, `cannot_determine` or `invalid_input`; for a transaction, `confirmed`, `reverted`, `pending` or `not_found` stands in place of `answered`. The other two carry no result. A result comes always with `source` and `as_of`.

## Run it yourself

```sh
npm ci
npm test                      # offline, no key
npm start                     # all services at http://127.0.0.1:8787, needs Node 22.9 or later
curl -s http://127.0.0.1:8787/cve -H 'content-type: application/json' -d '{"cve_id":"CVE-2021-44228"}'
```

Two services need local data first:

```sh
npm run refresh:sanctions     # about 170 MB of official lists, then OFAC's removals, about 40 minutes the first time; without the lists /sanctions gives HTTP 500
npm run refresh:triage        # about 100 MB, 14 minutes the first time; without it /triage asks NVD directly
```

Free text needs at least one model key: copy `.env.example` to `.env`. The direct fields work without one. The dns and email services ask name servers over port 53; if your network blocks that, they rest on one public resolver and say so.

| Path | What is in it |
|---|---|
| [services/](services/) | Sixteen pages, each with its miner file, for fourteen services: the dollar rate has one for each of three currencies |
| [src/](src/), [test/](test/) | The code that runs on the server, and its tests. The first six services run on an earlier copy of `server.mjs` and `direct.mjs`, without the new routes |
| [CONTRACT.md](CONTRACT.md) | Every field and status |
| [mission18/](mission18/) | The two worked cases, with code, data and receipts |
| [evidence/](evidence/) | Three paid requests with receipts |
| [inventory.json](inventory.json) | Ids, Intents, file hashes and validation records |
| [SOURCES.md](SOURCES.md) | Data sources and notices |

Code: [MIT](LICENSE). Data keeps its providers' terms.
