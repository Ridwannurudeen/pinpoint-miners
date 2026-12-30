# Pinpoint: nineteen Telegraph services that show where each answer comes from

A team wants to forecast CO2. Tested on randomly shuffled weeks, its random forest looks twice as accurate as a linear model. Tested on later weeks, which is what a forecast has to face, it is almost five times worse. Asked through Telegraph, our regression service rejected the first test and accepted the second. [The case, with receipts](mission18/README.md)

Pinpoint is nineteen live services for questions where a confident wrong answer costs money. Each answer names its source and date. When a fact is missing, they are built to say so and give no verdict. All nineteen are registered as Miners on the Telegraph testnet, under 21 ids: the dollar rate has one for each of three currencies. Telegraph's record of each is public; `node check.mjs` reads all 21.

[Demo video](https://miners.gudman.xyz/demo.mp4)

**How good are they?** On 62 unseen questions, five of the first six services got **47 right at the first try**. The version before got 24. The eight services of 26 December did better in our exam, but only after we had fixed faults found on the same questions. The five newest were tested in blind rounds of 10 to 12 new questions; their first tries ranged from 1 of 10 to 11 of 12 (see their pages). We wrote and judged all questions ourselves. Of the 21 Miners, 17 are approved by Telegraph and 4 are inconclusive, which is not a pass: sanctions, invoice, onchain and hashprice. One approval, for the Canadian dollar, rests on liveness only: Telegraph checked that the service replied. Telegraph's scores are not a measure of quality; several of ours are 0 in the latest epoch.

**Try one now. No key, no install:**

```sh
curl -s https://miners.gudman.xyz/sanctions -H 'content-type: application/json' -d '{"name":"SUEX OTC, S.R.O."}'
```

> Match: "SUEX OTC, S.R.O." is SUEX OTC, S.R.O. on the OFAC SDN list (programme CYBER2, listed 2021-09-21, entry 33151). This rests on the name alone; confirm it with an address or registration number.

## The services

Open a page to see an example, its test results, its known faults and its limits. Validation is Telegraph's own, read on 30 December 2026.

### The first six, since 24 December

| Service | What it does | Unseen questions right, first try | Telegraph's validation | Miner |
|---|---|---|---|---|
| [**Sanctions screening**](services/sanctions/README.md) | Screens a person, organisation, vessel or crypto wallet against the OFAC, UN Security Council and EU sanctions lists | 22 of 32, with invoice (before the changes of 17:59 and 18:13 UTC) | Inconclusive, 0 asked, 27 December | [7120](https://devnode.telegraphprotocol.com/api/miners/7120) |
| [**Invoice reconciliation**](services/invoice/README.md) | Compares an invoice with a purchase order, a goods receipt or a ledger, and names each figure that is off | 22 of 32, with sanctions | Inconclusive, 0 asked, 25 December | [7121](https://devnode.telegraphprotocol.com/api/miners/7121) |
| [**Regression check**](services/regression/README.md) | Compares two test runs and tells new failures from old ones | not in this test | Approved, 4 of 5, 25 December | [7124](https://devnode.telegraphprotocol.com/api/miners/7124) |
| [**On-chain balance at a block**](services/onchain/README.md) | Gives the native-coin balance and the transaction count of an address at a stated block on Ethereum, Polygon PoS or Arbitrum One, and whether the address is a contract | 9 of 9 | Inconclusive, 0 asked, 25 December | [7125](https://devnode.telegraphprotocol.com/api/miners/7125) |
| [**CVE score lookup**](services/cve/README.md) | Gives the CVSS score, severity, vector and affected versions of a CVE, with who scored it | 7 of 9 | Approved, 4 of 4, 24 December | [7126](https://devnode.telegraphprotocol.com/api/miners/7126) |
| [**Bitcoin hashprice**](services/hashprice/README.md) | Works out what a unit of Bitcoin mining power earned per day, from a block's own subsidy, fees and difficulty | 9 of 12 | Inconclusive, 0 asked, 25 December | [7127](https://devnode.telegraphprotocol.com/api/miners/7127) |

"Inconclusive, 0 asked" means that Telegraph asked no question before it activated the service. **It is not a pass.** For sanctions, an earlier miner file was approved, 4 of 5, on 24 December; the file now registered has not been asked. The first-try figures are from 26 December.

### Eight more, since 26 December

| Service | What it does | Our exam, after fixes: questions and failure cases; second set | Telegraph's validation | Miner |
|---|---|---|---|---|
| [**DNS records**](services/dns/README.md) | Looks up a DNS record at a public resolver and at the domain's own name servers, and says whether they agree | 20 of 20, 5 of 5; 10 of 10, 2 of 2 | Approved, 4 of 4, 28 December | [7340](https://devnode.telegraphprotocol.com/api/miners/7340) |
| [**Email security**](services/email/README.md) | Reads the MX, SPF and DMARC records of a domain, and DKIM if a selector is given, and says whether its protection against forged mail is strong, partial or none, and why | 20 of 20, 5 of 5; 10 of 10, 2 of 2 | Approved, 4 of 4, 28 December | [7341](https://devnode.telegraphprotocol.com/api/miners/7341) |
| [**Vulnerability triage**](services/triage/README.md) | Ranks up to 100 CVEs by what to fix first, from three public facts: known exploitation, the chance of exploitation and the severity score | 20 of 20, 5 of 5; 9 of 10, 2 of 2 | Approved, 4 of 4, 27 December | [7342](https://devnode.telegraphprotocol.com/api/miners/7342) |
| [**TLS certificate check**](services/cert/README.md) | Connects to a host and says whether its certificate is valid now, and if not, exactly why: expired, wrong name, self-signed, untrusted, revoked, or an intermediate certificate missing | 20 of 20, 5 of 5; 10 of 10, 2 of 2 | Approved, 1 of 1, 27 December | [7343](https://devnode.telegraphprotocol.com/api/miners/7343) |
| [**Crypto price**](services/price/README.md) | Gives the current US dollar price of a cryptocurrency from at least two venues that agree to within 2%, each with its price and time | 19 of 20, 5 of 5; 10 of 10, 2 of 2 | Approved, 2 of 2, 28 December | [7348](https://devnode.telegraphprotocol.com/api/miners/7348) |
| **US dollar rate:** [euro](services/fx-eur/README.md), [Swedish krona](services/fx-sek/README.md), [Canadian dollar](services/fx-cad/README.md) | Gives the mid-market rate both ways round, and says when it is from and whether it is live | 20 of 20, 5 of 5; 10 of 10, 2 of 2 | EUR: Approved, 1 of 1, 27 December; SEK: Approved, 1 of 1, 27 December; CAD: Approved on 27 December, on liveness only: 1 question, checked only that the service replied | [7345](https://devnode.telegraphprotocol.com/api/miners/7345), [7346](https://devnode.telegraphprotocol.com/api/miners/7346), [7347](https://devnode.telegraphprotocol.com/api/miners/7347) |
| [**Currency conversion**](services/convert/README.md) | Converts an amount between two national currencies at the mid-market rate, with the rate, its date, and whether it is live | 20 of 20, 5 of 5; 9 of 10, 2 of 2 | Approved, 2 of 2, 27 December | [7344](https://devnode.telegraphprotocol.com/api/miners/7344) |
| [**Transaction lookup**](services/tx/README.md) | Looks up a transaction by its hash on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet or BNB Smart Chain, and says whether it succeeded, failed, is still waiting or is not found | 20 of 20, 5 of 5; 9 of 10, 2 of 2 | Approved, 3 of 4 graded (5 asked), 29 December | [7349](https://devnode.telegraphprotocol.com/api/miners/7349) |

These are **not** first-try figures. The first tries that we have are on each page; the lowest was 2 of 10, for email. They were registered on 27 December.

### Five more, since 29 December

| Service | What it does | First tries in our blind rounds | Telegraph's validation | Miner |
|---|---|---|---|---|
| [**Code patch check**](services/patch/README.md) | Checks a claim about a commit, pull request, workflow run or repository head against the check-runs and statuses that GitHub shows in public. It never runs code | 1, 8 and 10 of 10 | Approved, 4 of 5, 29 December | [7685](https://devnode.telegraphprotocol.com/api/miners/7685) |
| [**Current temperature**](services/temperature/README.md) | Gives the current air temperature at a city, airport or coordinates: a model estimate for a city centre, with the nearest airport's report beside it | 9 and 10 of 10 | Approved, 1 of 1, 29 December | [7687](https://devnode.telegraphprotocol.com/api/miners/7687) |
| [**Macro indicators**](services/macro/README.md) | Gives a country's annual unemployment rate, inflation, GDP growth and similar World Bank series, with the year and the series code | 9 and 10 of 10 | Approved, 3 of 4, 29 December | [7689](https://devnode.telegraphprotocol.com/api/miners/7689) |
| [**Company registry lookup**](services/registry/README.md) | Looks up a company in the GLEIF LEI records: legal name, LEI, status, jurisdiction, address, incorporation date. A name that fits several companies gets the candidates | 10 and 10 of 10 | Approved, 4 of 4, 29 December | [7690](https://devnode.telegraphprotocol.com/api/miners/7690) |
| [**Token supply**](services/supply/README.md) | Gives the total supply of an ERC-20 token at a stated block on 17 EVM chains, of Solana tokens and of native coins such as Bitcoin, with the burn-address balances | 6, 8, 6 and 11 of 12 | Approved, 5 of 5, 29 December | [7691](https://devnode.telegraphprotocol.com/api/miners/7691) |

The blind rounds were run on a private test copy on our server, not at the public address, on 28 and 29 December; each fault they found was fixed afterwards. The latest changes to each service were not tested blind. [Questions, replies and findings](test-files/new-services/README.md).

## Evidence

- **First six, unseen questions, 26 December 2026, first try:** 47 of 62 right, against 24 for the previous version. Sanctions and invoice: 22 of 32 (before: 11). Hashprice, cve and onchain: 25 of 30 (before: 13). Regression was not part of it. The version tested went live at 14:27 UTC. **Sanctions and regression changed again at 17:59 UTC, and sanctions once more at 18:13 UTC.** Their pages give the later tests, which used questions seen before or written by us for the change. Small changes followed at 15:27 UTC: a limit on the size of source replies, a stricter reading of numbers and version ranges, and a note from the regression service when a stated total contradicts the tests listed.
- **First six, version before that:** an earlier test of 126 other questions gave 84 right, 23 partly right and 19 wrong. 60 of 60 further requests to onchain, cve and hashprice were answered, up to four at a time.
- **Eight services of 26 December:** an exam of 20 questions and 5 failure cases each, and a second set of 10 and 2, on the server with the live language models.
- **Five newest:** four blind rounds on 28 and 29 December, 10 to 12 new questions per service and round, each reply checked against a public source. Patch 1, 8 and 10 of 10; temperature 9 and 10 of 10; macro 9 and 10 of 10; registry 10 and 10 of 10; supply 6, 8, 6 of 10 and 11 of 12.
- **Our questions and expected answers** are in [test-files](test-files/), with the saved results. Replies are included only where they were saved. You can test any service yourself; direct calls are free.
- **Telegraph's scores**, read on 30 December: sanctions 0.5 (epoch 310, rank 27), invoice 0.0067 (epoch 309, rank 1), regression 0.996 (epoch 310, rank 1), onchain 0.572 (epoch 310, rank 10), cve 1 (epoch 310, rank 17), hashprice 0.5607 (epoch 308, rank 4), dns 0 (epoch 310, rank 32), email 0.8848 (epoch 310, rank 5), triage 0.0345 (epoch 310, rank 10), cert 1 (epoch 310, rank 23), convert 0.64 (epoch 309, rank 28), fx-eur 0.71 (epoch 307, rank 36), fx-sek 0.97 (epoch 308, rank 19), fx-cad none yet, price 0.98 (epoch 308, rank 26), tx 0.5 (epoch 310, rank 18), patch 0.0013 (epoch 310, rank 9), temperature 0.775 (epoch 310, rank 11), macro 0 (epoch 310, rank 24), registry 0 (epoch 310, rank 24), supply 0 (epoch 310, rank 8). They change a lot from epoch to epoch; each page gives the range.
- **Uptime:** a [public check](https://github.com/Ridwannurudeen/pinpoint-uptime) on GitHub's servers asks all 19 services, under their 21 ids, a question with a known answer. The five newest (patch, temperature, macro, registry, supply) were added on 30 December 2026 and have few checks so far. GitHub skips many of its scheduled runs; the summary counts the gaps.
- **Real use:** [two worked cases](mission18/README.md). All 18 requests, with receipts, gave the expected answer; 15 were answered by our regression and cve services. We sent all of them, all to the version before 26 December, 14:27 UTC, so this is not independent demand.
- **More paid requests**, with receipts: four to [sanctions, onchain and invoice](evidence/paid-2026-12-26.json) on 26 December at 17:59 UTC, with staged examples, and to [hashprice](evidence/paid-2026-12-27.json) on 27 December; and [further paid requests](evidence/paid-2026-12-29.json) on 29 December to newer services. We sent them ourselves.
- **Check it yourself:** `node check.mjs` tests every service against the live network: file hash, activation, a known answer and a refusal. Node 22 or later, nothing to install. On 30 December all 21 passed.

## Limits

- **Do not approve a payment on the invoice service's answer alone.** The previous version sometimes said "reconciles" when it should not. This one checks for the cases we found, but 10 of 32 unseen invoice and sanctions questions were not right at the first try.
- **Your data:** questions received are saved privately on the server until 1 January 2027, then deleted.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429. The services run in more than one process, each with its own limit. Direct fields have no daily limit; only invoice and regression always need a model.
- One server, one operator. Testnet only, $0.01 in test USDC per request through Telegraph.
- The dns, email, triage and cert services were reviewed by reading the code; they have not had a full security test.
- Known faults are on each page. The ones to know first: temperature for a city is a model estimate, not a thermometer reading; macro gives annual figures that are a year old or more; registry knows only entities that have an LEI; supply has one provider, not two, on nine of its 17 chains, and reads some native coins from a market-data aggregator; patch relies on GitHub's limit of 60 unauthenticated requests an hour; the fx page for the Canadian dollar rests on a liveness check.
- Some data providers' terms are not confirmed, and some restrict this use. dRPC, kept only for old-block state in onchain and supply, limits use to personal use unless one represents an entity. BlastAPI's site says it is deprecated. See [SOURCES.md](SOURCES.md).

## How it works

1. **Read.** Named fields such as `cve_id` need no model. Free text is read by a language model at least twice, and every value it copies must appear in the question. If the readings disagree, the service says that it could not read the question.
2. **Work.** Code does the lookups, comparisons and sums. There are two exceptions, and the reply names them: a regression question without two test runs, and an invoice with special terms. A model judges those, and must reach the same result twice. Patch reviews a bare diff with a model in the same way.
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
| [services/](services/) | Twenty-one pages, each with its miner file, for nineteen services: the dollar rate has one for each of three currencies |
| [src/](src/), [test/](test/) | The code that runs on the server, and its tests. `server.mjs` and `direct.mjs` are the server's, without the route of a service that Telegraph rejected. `sanctions.mjs` and `regression.mjs` are the versions released on 26 December; see below |
| [CONTRACT.md](CONTRACT.md) | Every field and status |
| [mission18/](mission18/) | The two worked cases, with code, data and receipts |
| [evidence/](evidence/) | Paid requests with receipts: four on 26 and 27 December, and further requests on 29 December |
| [test-files/](test-files/) | Questions, expected answers and saved results |
| [inventory.json](inventory.json) | Ids, Intents, file hashes and validation records of all 21 Miners |
| [SOURCES.md](SOURCES.md) | Data sources and notices |

The code of sanctions and regression in `src/` is the one that was released on 26 December at 18:13 and 17:58 UTC. We could not compare it with the server again on 30 December. The code of the other services was copied on 30 December from our working copy of the server's source, which is kept equal to what runs there; we could not read the server itself.

Code: [MIT](LICENSE). Data keeps its providers' terms.
