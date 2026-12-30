# Vulnerability triage

Ranks up to 100 CVEs by what to fix first, from three public facts: known exploitation, the chance of exploitation and the severity score. It gives the figures and a reason for each place.

`POST https://miners.gudman.xyz/triage` | Miner [7342](https://devnode.telegraphprotocol.com/api/miners/7342) | Intent `VULNERABILITY_TRIAGE_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/triage -H 'content-type: application/json' -d '{"cve_id":"CVE-2022-21797, CVE-2023-4863"}'
```

Main fields of the reply, read on 26 December 2026. The figures move:

```json
{
  "status": "answered",
  "cve_id": "CVE-2023-4863",
  "priority": 1,
  "cvss_base_score": 8.8,
  "answer": "Fix CVE-2023-4863 first: tier 1, act now (known exploited, CVSS 8.8, EPSS 0.99982). Then CVE-2022-21797 (tier 3, CVSS 9.8, EPSS 0.02965). Rule: known exploited first, then EPSS of at least 0.10 with CVSS of at least 7.0, then either one, then the rest; within a tier, exposed or critical assets first, then EPSS, then CVSS."
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/triage -H 'content-type: application/json' -d '{"cve_id":"CVE-2021-12"}'
```

```json
{
  "status": "invalid_input",
  "ranking": null,
  "priority": null,
  "missing": [
    "a valid CVE identifier"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 9 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 10 of 10 and 2 of 2 on the second set |
| Telegraph's own validation | Approved, 4 of 4, on 27 December |
| Telegraph score, read on 30 December | 0.0345 in epoch 310, rank 10. From 0 to 0.9998 over 14 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- A chat about two CVEs was declined. The same question was answered right in the runs before and after it, so a long or loose text can now and then be refused.

## Limits

- The ranking rule is our own, not a standard of CISA or FIRST.
- Only findings with a CVE number are ranked. The others are listed in `unranked`, with the reason.
- It does not know which systems you run, unless the question says so.
- The code was reviewed by reading it; it has not had a full security test.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads CISA's catalogue, the EPSS file and the NVD records from local copies, and asks NVD directly if there is no fresh copy. The rule, stated in every reply: known exploited first, then EPSS of at least 0.10 with CVSS of at least 7.0, then either one, then the rest. No model is involved when `cve_id` is sent.

- Source: [src/triage.mjs](../../src/triage.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `a3783d8843a9332d81bb3bfa33835fd36cf3458e390610dc48cdba9e860ce4e8`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs triage`

## Data sources

- [CISA Known Exploited Vulnerabilities catalogue](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). [CC0 1.0](https://www.cisa.gov/sites/default/files/licenses/kev/license.txt). Not endorsed by CISA.
- [EPSS by FIRST](https://www.first.org/epss/). Exploit Prediction Scoring System, free to use; FIRST asks to be named.
- [National Vulnerability Database API](https://nvd.nist.gov/developers/terms-of-use). This product uses the NVD API but is not endorsed or certified by the NVD.
- [CVE Program records](https://www.cve.org/Legal/TermsOfUse). Copyright © 1999-2026, The MITRE Corporation. CVE is a registered trademark of The MITRE Corporation. Used under the licence in the CVE terms of use.
