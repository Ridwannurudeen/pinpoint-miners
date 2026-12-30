# TLS certificate check

Connects to a host and says whether its certificate is valid now, and if not, exactly why: expired, wrong name, self-signed, untrusted, revoked, or an intermediate certificate missing.

`POST https://miners.gudman.xyz/cert` | Miner [7343](https://devnode.telegraphprotocol.com/api/miners/7343) | Intent `SSL_VERIFICATION_CERT` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/cert -H 'content-type: application/json' -d '{"host":"incomplete-chain.badssl.com"}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "certificate_valid": false,
  "reason": "incomplete_chain",
  "hostname_matches": true,
  "chain_trusted": false,
  "revocation": "not_checked"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/cert -H 'content-type: application/json' -d '{"host":"no-such-host-pinpoint.example"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "no-such-host-pinpoint.example does not exist in DNS, so there is no certificate to check.",
  "certificate_valid": null,
  "reason": null,
  "missing": [
    "a host name that exists"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 10 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 8 of 10 and 2 of 2 on the second set |
| Telegraph's own validation | Approved, 1 of 1, on 27 December |
| Telegraph score, read on 30 December | 1 in epoch 310, rank 23. From 1 to 1 over 14 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- No miss in this run. The sets are small, so rare faults can remain.

## Limits

- It checks the certificate, not whether the site is honest.
- Public host names only: no IP addresses and no private networks. Up to five hosts per question.
- Mail servers that start encryption later (STARTTLS) are not covered.
- If the issuer cannot be asked about revocation, the reply says that it was not checked.
- The code was reviewed by reading it; it has not had a full security test.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code connects to the host, checks dates, name and chain against the Mozilla root list built into Node.js, and asks the issuer about revocation. No model is involved when `host` is sent.

- Source: [src/cert.mjs](../../src/cert.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `fe1634d65c9f07c34646f8d7584ffeb5c2c9d13c3026eea4052d93804109f2fa`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs cert`

## Data sources

- The certificate itself and its issuer. The certificate that the host presents, the revocation service or list that its issuer publishes for this purpose, and the Mozilla root list as built into Node.js. The examples use the public test site badssl.com.
