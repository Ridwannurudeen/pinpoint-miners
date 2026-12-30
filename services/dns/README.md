# DNS records

Looks up a DNS record at a public resolver and at the domain's own name servers, and says whether they agree. It tells a name that does not exist from a name without that record and from a lookup that failed.

`POST https://miners.gudman.xyz/dns` | Miner [7340](https://devnode.telegraphprotocol.com/api/miners/7340) | Intent `DNS_RECORD_LOOKUP_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/dns -H 'content-type: application/json' -d '{"name":"iana.org","record_type":"MX"}'
```

Main fields of the reply:

```json
{
  "status": "answered",
  "has_record": true,
  "records": [
    "10 pechora1.icann.org.",
    "10 pechora6.icann.org.",
    "10 pechora7.icann.org.",
    "10 pechora8.icann.org."
  ],
  "dns_status": "NOERROR",
  "confirmed_by": 2
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/dns -H 'content-type: application/json' -d '{"name":"dnssec-failed.org","record_type":"A"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "The A lookup of dnssec-failed.org failed (SERVFAIL): its DNSSEC signatures do not verify, so checking resolvers refuse the answer. Whether a record exists cannot be said.",
  "has_record": null,
  "records": null,
  "missing": [
    "a working DNS answer for this name"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Our exam, 26 December 2026, on the server, after fixes | 20 of 20 questions, 5 of 5 failure cases |
| Second set, the same day, after fixes | 10 of 10, 2 of 2 |
| First try, with two stand-in models as readers | 9 of 10 and 2 of 2 on the second set |
| Telegraph's own validation | Approved, 4 of 4, on 28 December |
| Telegraph score, read on 30 December | 0 in epoch 310, rank 32. From 0 to 1 over 13 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime) |

We wrote the questions and the expected answers ourselves, and judged the replies ourselves. **Faults found on these questions were fixed before the two runs on the server, so those are not first-try figures.**

### Wrong or incomplete

- No miss in this run. The sets are small, so rare faults can remain.

## Limits

- Ten record types: A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV and PTR. Public DNS only.
- One public resolver and the domain's own name servers, so `confirmed_by` is at most 2. If only one of them answers, the reply rests on that one and names it.
- It asks from one place, so a name that gives other addresses in other regions can look different to you.
- The domain's own name servers are asked over IPv4 only. If your network blocks outgoing port 53, a copy that you run yourself has only the public resolver.
- The code was reviewed by reading it; it has not had a full security test.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code asks Cloudflare's public resolver and, starting at the DNS root, the domain's own name servers, and compares the replies. `confirmed_by` says how many of the two agree. No model is involved when `name` and `record_type` are sent.

- Source: [src/dns.mjs](../../src/dns.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `17c3e3343f39d1f98e939f4dbb789f6239cf9e50614fe60c39a93498e1dded4f`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs dns`

## Data sources

- [Cloudflare public DNS resolver (1.1.1.1)](https://developers.cloudflare.com/1.1.1.1/terms-of-use/). Open to the public without an account. In its terms we found no ban on commercial use, and no express permission either. The DNS root servers and the name servers of each domain are asked as well.
