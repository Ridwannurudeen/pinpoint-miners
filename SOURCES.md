# Data sources and notices

- [OFAC Sanctions List Service](https://sanctionslist.ofac.treas.gov/). SDN and Consolidated lists, and removals from the SDN list since 2005, US Department of the Treasury. A US government publication; we have not found separate reuse terms.
- [United Nations Security Council Consolidated List](https://scsanctions.un.org/consolidated). The [terms of use](https://www.un.org/en/about-us/terms-of-use) of the UN website allow personal, non-commercial use and no redistribution. We have not confirmed whether they cover this list. It is therefore not included here, apart from three entries that the tests need; the refresh script downloads it from the UN.
- [EU consolidated financial sanctions list](https://data.europa.eu/data/datasets/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions). Source: European Commission, © European Union. The Commission publishes this file under its [reuse notice](https://eur-lex.europa.eu/eli/dec/2011/833/oj) (Decision 2011/833/EU): reuse is allowed with credit. Changed by us: reduced to names, birth dates, identifiers, programmes and dates.
- [National Vulnerability Database API](https://nvd.nist.gov/developers/terms-of-use). This product uses the NVD API but is not endorsed or certified by the NVD.
- [CVE Program records](https://www.cve.org/Legal/TermsOfUse). Copyright © 1999-2026, The MITRE Corporation. CVE is a registered trademark of The MITRE Corporation. Used under the licence in the CVE terms of use.
- [mempool.space API](https://mempool.space/docs/api). Block, difficulty and price data, with mempool.emzy.de as the second server. It limits request rates; its terms for this use are not confirmed.
- Public blockchain nodes. Listed in the source file. Free endpoints with no promised availability; their terms for this use are not confirmed.
- Public nodes for transactions. Nodies, BlockMachine, BlockVectra, Sentio, PublicNode, NodeReal, BNB Chain, and the public endpoints of Arbitrum, Base and OP Mainnet; the source file lists them. As we read their terms, [Nodies](https://www.nodies.app/terms-of-use), [BlockMachine](https://blockmachine.io/terms) (light use) and [BlockVectra](https://blockvectra.com/en/terms/) allow this use. For Sentio, Arbitrum, Base and OP Mainnet it is not confirmed; Base and Optimism call their public endpoints unsuitable for production.
- [Cloudflare public DNS resolver (1.1.1.1)](https://developers.cloudflare.com/1.1.1.1/terms-of-use/). Open to the public without an account. In its terms we found no ban on commercial use, and no express permission either. The DNS root servers and the name servers of each domain are asked as well.
- [CISA Known Exploited Vulnerabilities catalogue](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). [CC0 1.0](https://www.cisa.gov/sites/default/files/licenses/kev/license.txt). Not endorsed by CISA.
- [EPSS by FIRST](https://www.first.org/epss/). Exploit Prediction Scoring System, free to use; FIRST asks to be named.
- The certificate itself and its issuer. The certificate that the host presents, the revocation service or list that its issuer publishes for this purpose, and the Mozilla root list as built into Node.js. The examples use the public test site badssl.com.
- [CoinLore](https://www.coinlore.com). Exchange prices provided by CoinLore. Its API page allows personal and commercial use and asks for this link. Its general terms forbid commercial use of site content without consent; we rely on the API page (both read on 26 December 2026).
- Hyperliquid oracle price. From its public API. Its terms for this use are not confirmed.
- [Chainlink data feeds](https://data.chain.link/). Read from public chains. Whether Chainlink's terms allow this use is not confirmed.
- [currency-api](https://github.com/fawazahmed0/exchange-api). Daily rates, used as a cross-check and for currencies without a market feed. CC0 1.0.
- [Frankfurter](https://frankfurter.dev). Central-bank rates, used as a cross-check and for past dates. Its site allows commercial use, paid products included.
- [European Central Bank euro reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Source: ECB, for past dates only, read through Frankfurter. The rates can be had free of charge from the ECB's website.
- [NOAA Global Monitoring Laboratory](https://gml.noaa.gov/ccgg/trends/). Weekly CO2 at Mauna Loa and global monthly methane, Lan, X., et al. [Public domain](https://gml.noaa.gov/about/disclaimer.html). Used in the worked cases only. Contact addresses in the file headers are removed.

"Not confirmed" means that we have not been able to establish the provider's terms for this use.

`test/data/sanctions.json` is a test copy of the OFAC and EU lists of 2026-12-18 and 2026-12-16, with 3 UN entries. It goes out of date and must not be used for screening. The same holds for `test/data/removals.json`, which has only the few of OFAC's removals that the tests use. `npm run refresh:sanctions` fetches them all.

## Components

- Node.js and `@anthropic-ai/sdk` 1.25.0 (Apache-2.0). It is the only direct package.
- Free text is read by `claude-haiku-5-5`, `gpt-6-luna` or `deepseek-flash`, whichever the server has keys for.
- The worked cases use numpy, pandas, scikit-learn and pytest.
