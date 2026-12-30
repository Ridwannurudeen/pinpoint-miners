# Email security

Reads the MX, SPF and DMARC records of a domain, and DKIM if a selector is given, and says whether its protection against forged mail is strong, partial or none, and why. It can also judge the headers of a message supplied as text.

`POST https://miners.gudman.xyz/email` | Miner [7341](https://devnode.telegraphprotocol.com/api/miners/7341) | Intent `EMAIL_SECURITY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/email -H 'content-type: application/json' -d '{"domain":"example.com","record_type":"TXT"}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "lookup_ok": true,
  "spf": "v=spf1 -all",
  "spf_valid": true,
  "spf_lookups": 0,
  "dmarc_policy": "reject",
  "protection": "strong"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/email -H 'content-type: application/json' -d '{"domain":"localhost","record_type":"MX"}'
```

```json
{
  "status": "invalid_input",
  "answer": "\"localhost\" is a private name that public DNS does not hold.",
  "lookup_ok": null,
  "protection": null,
  "missing": [
    "a valid domain name"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 10 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 2 of 10 and 2 of 2 on the second set, because lookups timed out. That cause is fixed |
| Telegraph's own validation | Approved, 4 of 4, on 28 December |
| Telegraph score, read on 30 December | 0.8848 in epoch 310, rank 5. From 0 to 0.9189 over 14 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- No miss in this run. The sets are small, so rare faults can remain.

## Limits

- **A strong result does not prove that a given message is genuine.** Confirm a new bank account by telephone.
- DKIM keys cannot be listed without a selector; the reply says so.
- Headers are judged only from the text supplied, which is not verified. It does not scan attachments or links.
- It can decline a question about a mail provider that it cannot read with certainty.
- The code was reviewed by reading it; it has not had a full security test.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code reads the records with the same lookups as the DNS service, counts every lookup that an SPF record causes and finds the DMARC policy that a subdomain inherits. No model is involved when `domain` and `record_type` are sent; a model copies the headers out of free text, and code judges them.

- Source: [src/email.mjs](../../src/email.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `ebb8d87a398a91cc5549115c633dfc33265c499454a0258ee3c7cf4fc1bb6a5d`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs email`

## Data sources

- [Cloudflare public DNS resolver (1.1.1.1)](https://developers.cloudflare.com/1.1.1.1/terms-of-use/). Open to the public without an account. In its terms we found no ban on commercial use, and no express permission either. The DNS root servers and the name servers of each domain are asked as well.
