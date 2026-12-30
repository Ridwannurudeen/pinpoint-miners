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

- [GitHub REST API](https://docs.github.com/en/rest). Read without a key, for public repositories (patch). Whether its terms cover this use, we have not confirmed.
- [MET Norway locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation). Model data from MET Norway, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (temperature). The service names itself in the User-Agent, rounds coordinates to four decimals and keeps replies for at least three hours, as the terms ask.
- [GeoNames](https://www.geonames.org/). City-centre coordinates from the cities500 dump, CC BY 4.0, built into `src/temperature.mjs`.
- [NOAA/NWS Aviation Weather Center](https://aviationweather.gov/). Airport weather reports (METAR), a US government publication, public domain.
- [OurAirports](https://ourairports.com/data/). The airport list, public domain, built into `src/temperature.mjs` with the Aviation Weather Center station list.
- [World Bank Open Data API](https://data.worldbank.org/). Datasets are [CC BY 4.0](https://datacatalog.worldbank.org/public-licenses#cc-by) (macro).
- [GLEIF LEI records API](https://www.gleif.org/en/lei-data/gleif-api). LEI data is published under [CC0](https://www.gleif.org/en/about/open-data) (registry).
- [PublicNode](https://www.publicnode.com/terms) and [BlockVectra](https://blockvectra.com/en/terms/). Keyless JSON-RPC for supply. As we read their terms on 29 December 2026, both allow automated use, scripts and agents included.
- [CoinGecko](https://www.coingecko.com/en/api_terms). Public coin list and market data for some native coins (supply). As we read its API terms, use in a product is allowed with the attribution "Powered by CoinGecko". The JSON replies carry the name in the answer text, not that line.
- [Dogechain](https://dogechain.com/terms). Dogecoin supply. As we read its terms (effective 1 October 2026), any lawful use is allowed, crawlers and agents included.
- Other sources of supply: Koios (Cardano; no terms page found), the Solana public RPC (its terms page could not be opened), two XRP Ledger servers of one operator (no terms page), litecoinspace.org and Blockchair (Litecoin height; no terms page, or not readable), and Sentio, Nodies and drpc as fallback nodes (terms not confirmed). Their terms for this use are not confirmed.
"Not confirmed" means that we have not been able to establish the provider's terms for this use.

**Terms we read later and did not act on in the older services.** On 29 December 2026 we read the terms of several node providers for the five newest services and took those that restrict automated or third-party use out of them. Tenderly and Sequence (personal-use licences) and Blockmachine (internal or personal use) are still used by older services, and so is drpc, whose terms we could not confirm (price, fx, onchain, tx; the source files name the hosts). Of Blockmachine we said above that it allows light use; our later reading of its terms found a licence for internal business or personal use and a ban on offering the service to third parties. We have not changed those services since.

`test/data/sanctions.json` is a test copy of the OFAC and EU lists of 2026-12-18 and 2026-12-16, with 3 UN entries. It goes out of date and must not be used for screening. The same holds for `test/data/removals.json`, which has only the few of OFAC's removals that the tests use. `npm run refresh:sanctions` fetches them all.

## Components

- Node.js and `@anthropic-ai/sdk` 1.25.0 (Apache-2.0). It is the only direct package.
- Free text is read by `claude-haiku-5-5`, `gpt-6-luna` or `deepseek-flash`, whichever the server has keys for.
- The worked cases use numpy, pandas, scikit-learn and pytest.
