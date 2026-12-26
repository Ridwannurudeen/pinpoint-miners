# CVE score lookup

Gives the CVSS score, severity, vector and affected versions of a CVE, with who scored it. It compares up to five CVEs.

`POST https://miners.gudman.xyz/cve` | Miner [7126](https://devnode.telegraphprotocol.com/api/miners/7126) | Intent `CVE_LOOKUP_CVSS` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/cve -H 'content-type: application/json' -d '{"cve_id":"CVE-2021-44228"}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "cvss_score": 10,
  "severity": "CRITICAL",
  "cvss_version": "3.1",
  "vector": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
  "source": "https://nvd.nist.gov/vuln/detail/CVE-2021-44228"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/cve -H 'content-type: application/json' -d '{"cve_id":"CVE-2021-ABC"}'
```

```json
{
  "status": "invalid_input",
  "cvss_score": null,
  "missing": [
    "a valid CVE identifier"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Unseen questions, first try, 26 December 2026 | **7 of 9 right (with hashprice and onchain: 25 of 30, previous version 13 of 30)** |
| Previous version, an earlier test the same day | 14 right, 2 partly right, 2 wrong of 18 other questions |
| Telegraph's own validation | Approved, 4 of 4, on 24 December |
| Telegraph score, read on 26 December | 1 in epoch 283, rank 17. From 1 to 1 over 14 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. Faults corrected after the new test were checked on the same questions, so only the first try is given here.

Used in [two worked cases](../../mission18/README.md): 6 requests through Telegraph on 25 and 26 December, all with the expected score. We sent all of them, to the previous version.

### What this version changed

- Free text and `cve_id` now give the same version 3 score.
- It compares up to five CVEs, highest first.
- It gives the affected versions and the scores of other sources.
- It answers yes or no when the question states a score.

## Limits

- At most five new lookups in 31 seconds, so a burst of new CVEs waits up to about 30 seconds.
- Affected versions are as good as the record: some records are vague.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads the US National Vulnerability Database and the CVE Program record. It gives the CVSS version 3 score unless another version is asked for. No model is involved when `cve_id` is sent.

- Source: [src/cve.mjs](../../src/cve.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `4dc59e2328257e0a9c7591352dc33cdbb0365233ac5e8733b0daf5a20b9f8e0a`.
- Check hash, activation, a known answer and a refusal, from the top folder: `node check.mjs cve`

## Data sources

- [National Vulnerability Database API](https://nvd.nist.gov/developers/terms-of-use). This product uses the NVD API but is not endorsed or certified by the NVD.
- [CVE Program records](https://www.cve.org/Legal/TermsOfUse). Copyright © 1999-2026, The MITRE Corporation. CVE is a registered trademark of The MITRE Corporation. Used under the licence in the CVE terms of use.
