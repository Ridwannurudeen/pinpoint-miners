# Pinpoint test files

The questions, expected answers and saved results behind the test figures in our submissions. We wrote and judged every question ourselves. Figures on main sets came after faults found on the same questions had been fixed, so they are not first-try results.

## What is here
- `new-services/`: four rounds of blind tests of patch, temperature, macro, registry and supply: questions, replies and our findings. See its README.
- `exams/`: questions and expected answers for dns, email, triage, cert, currency (fx), convert, price and transaction lookup. A file ending in -2 or -3 is a later set.
- `runs/`: saved results of runs on the server with the live language models. Some show only right or wrong per question; the currency and transaction runs also show the replies.
- `earlier-services/`: questions, expected answers, full replies and verdicts for sanctions, invoice, regression, on-chain balance, CVE score and hashprice. These include wrong and partly right answers. The first blind tests were run on the versions live on 24 to 26 December, and faults they found were fixed afterwards.

## Not here
- Price: no saved run with the replies. The only saved run could not be graded, because the reference source refused the request.
- Replies are not saved for the dns, email, triage and certificate runs.
- Expected answers marked "live" are checked against a public source at the time of the run, so figures there change.
