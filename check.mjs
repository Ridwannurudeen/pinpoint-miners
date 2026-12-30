// Checks every service in inventory.json against the live node and the live endpoint.
//   node check.mjs            all services
//   node check.mjs cve fx-eur      only these folders of services/
// Node 22 or later, no packages, no key. A full run sends four questions that a language model has to read. A service that is not registered yet is checked without activation.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'

// Node gives each address a quarter of a second to connect, too short on a slow line.
net.setDefaultAutoSelectFamilyAttemptTimeout(8000)
const inventory = JSON.parse(fs.readFileSync(new URL('inventory.json', import.meta.url), 'utf8'))
const only = process.argv.slice(2), CALL_MS = 50000 // a question that has to be read twice can take over 25 seconds
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// A refusal must carry the right status and reason, and no result.
const refusal = (status, reason, empty) => r => r.status === status && reason.test(r.missing.join(' ')) && empty.every(k => r[k] === null)

const supplyNow = async () => {
  const res = await fetch('https://ethereum-rpc.publicnode.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', data: '0x18160ddd' }, 'latest'] }), signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`no figure to compare with: HTTP ${res.status} from ethereum-rpc.publicnode.com`)
  return Number(BigInt((await res.json()).result))
}
const outside = async (url, value, text) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(`no figure to compare with: HTTP ${res.status} from ${new URL(url).host}`)
  const found = value(await res.json())
  return text ? found : Number(found)
}
const near = (a, b, within) => typeof a === 'number' && Math.abs(a / b - 1) <= within
const rate = (currency, reason, wrong) => ({
  normal: [`USD to ${currency}, within 3% of the last central-bank rate`, { currency }, async r => r.status === 'answered' && r.currency === currency && near(r.rate, await outside(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=${currency}`, x => x.rates[currency]), 0.03)],
  failure: [`no single currency: ${wrong}`, { currency: wrong }, refusal('cannot_determine', reason, ['rate', 'inverse_rate'])]
})

// Expected values come from outside our services: the OFAC list entry, NVD, CISA's catalogue, two other Ethereum nodes, the block's published fees, the owners' own DNS records, central banks, an exchange, GitHub, an airport's own weather report, the World Bank, GLEIF, a second read of a token contract, or plain arithmetic on the question.
const CASES = {
  sanctions: {
    normal: ['SUEX wallet is OFAC entry 33151', { name: '0x2f389cE8bD8ff92De3402FFCe4691d17fC4f6535' }, r => r.status === 'answered' && r.verdict === 'match' && r.matches.some(m => m.uid === '33151' && m.list === 'OFAC SDN')],
    failure: ['impossible wallet address', { name: '0x12' }, refusal('invalid_input', /valid wallet address/, ['verdict', 'matched', 'matches'])]
  },
  onchain: {
    normal: ['ETH balance at block 15000000', { address: '0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe', block: 15000000, chain: 'ethereum' }, r => r.status === 'answered' && r.balance_wei === '344270355903185816963191'],
    failure: ['block that does not exist yet', { address: '0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe', block: 999999999 }, refusal('cannot_determine', /reaching block 999999999/, ['balance_wei', 'tx_count'])]
  },
  cve: {
    normal: ['CVE-2021-44228 scores 10.0', { cve_id: 'CVE-2021-44228' }, r => r.status === 'answered' && r.cvss_score === 10 && r.severity === 'CRITICAL'],
    failure: ['malformed identifier', { cve_id: 'CVE-2021-12' }, refusal('invalid_input', /valid CVE identifier/, ['cvss_score', 'severity'])]
  },
  hashprice: {
    normal: ['block 840000, recomputed here', { block_height: 840000 }, r => {
      const want = (312500000 + 3762561499) * 86400 * 1e15 / (86388558925171.02 * 2 ** 32)
      return r.status === 'answered' && r.fees_sats === 3762561499 && r.subsidy_sats === 312500000 && Math.abs(r.hashprice_sats_per_ph_day / want - 1) < 1e-6
    }],
    failure: ['block that is not mined yet', { block_height: 99999999 }, refusal('cannot_determine', /reaching block 99999999/, ['hashprice_sats_per_ph_day'])]
  },
  invoice: {
    normal: ['one wrong unit price is found', { query: 'Does this invoice match the order? Invoice INV-301: 10 Bolt M8 at 2.50 = 25.00; 4 Hinge at 6.00 = 24.00; subtotal 49.00; tax 10% 4.90; total 53.90. Purchase order PO-77: 10 Bolt M8 at 2.50; 4 Hinge at 5.50.' }, r => r.status === 'answered' && r.reconciled === false && r.discrepancies.length === 1 && r.discrepancies[0].type === 'unit_price' && r.discrepancies[0].expected === 5.5 && r.discrepancies[0].actual === 6],
    failure: ['order not supplied', { query: 'Does this invoice match our purchase order PO-77? Invoice INV-301: 10 Bolt M8 at 2.50 = 25.00; total 25.00. I do not have the order at hand.' }, refusal('cannot_determine', /purchase order/, ['reconciled', 'discrepancies'])]
  },
  regression: {
    normal: ['one new failure, one old one', { query: 'Compare the two runs. Baseline: test_login passed, test_cart passed, test_export failed. Current: test_login passed, test_cart failed, test_export failed. Did anything regress?' }, r => r.status === 'answered' && r.verdict === 'fail' && same(r.failing_tests, ['test_cart']) && same(r.still_failing, ['test_export'])],
    failure: ['no baseline supplied', { query: 'Current run: test_login passed, test_cart failed. Which of these are regressions against the last green run? I do not have the results of that run.' }, refusal('cannot_determine', /baseline/i, ['regression_found', 'failing_tests'])]
  },
  dns: {
    normal: ['addresses of one.one.one.one', { name: 'one.one.one.one', record_type: 'A' }, r => r.status === 'answered' && r.has_record === true && same([...r.records].sort(), ['1.0.0.1', '1.1.1.1'])],
    failure: ['test domain with broken signatures', { name: 'dnssec-failed.org', record_type: 'A' }, refusal('cannot_determine', /working DNS answer/, ['has_record', 'records'])]
  },
  email: {
    normal: ['SPF and DMARC of example.com', { domain: 'example.com', record_type: 'TXT' }, r => r.status === 'answered' && r.spf === 'v=spf1 -all' && r.dmarc_policy === 'reject' && r.protection === 'strong'],
    failure: ['private name', { domain: 'localhost', record_type: 'MX' }, refusal('invalid_input', /valid domain name/, ['lookup_ok', 'protection'])]
  },
  tx: {
    normal: ['a payment that failed in block 21000000', { tx_hash: '0xfd1d16f41af8fa623da2cd596b102b0a7d668fc19723b3e3fef3fe89b3d8fd20', chain: 'ethereum' }, r => r.status === 'reverted' && r.block_number === 21000000 && r.value_wei === '58000000000000000' && r.gas_used === 178227],
    failure: ['malformed hash', { tx_hash: '0x12' }, refusal('invalid_input', /valid transaction hash/, ['block_number', 'value_eth'])]
  },
  triage: {
    normal: ['the exploited flaw before the higher score', { cve_id: 'CVE-2022-21797, CVE-2023-4863' }, r => r.status === 'answered' && same(r.ranking.map(x => [x.cve_id, x.known_exploited, x.cvss_base_score]), [['CVE-2023-4863', true, 8.8], ['CVE-2022-21797', false, 9.8]])],
    failure: ['malformed identifier', { cve_id: 'CVE-2021-12' }, refusal('invalid_input', /valid CVE identifier/, ['ranking', 'priority'])]
  },
  cert: {
    normal: ['certificate that expired in 2015', { host: 'expired.badssl.com' }, r => r.status === 'answered' && r.certificate_valid === false && r.reason === 'expired' && r.valid_to.startsWith('2015-04-12')],
    failure: ['host that does not exist', { host: 'no-such-host-pinpoint.example' }, refusal('cannot_determine', /host name that exists/, ['certificate_valid', 'reason'])]
  },
  price: {
    normal: ['BTC, within 3% of Coinbase', { symbol: 'BTC' }, async r => r.status === 'answered' && r.symbol === 'BTC' && r.venues.length > 1 && near(r.price_usd, await outside('https://api.coinbase.com/v2/prices/BTC-USD/spot', x => x.data.amount), 0.03)],
    failure: ['ticker of two coins', { symbol: 'LUNA' }, refusal('cannot_determine', /full name/, ['price_usd', 'venues'])]
  },
  convert: {
    normal: ['100 euros at the fixed rate of the CFA franc', { from_currency: 'EUR', to_currency: 'XOF', amount: 100 }, r => r.status === 'answered' && r.rate === 655.957 && r.converted_amount === 65596],
    failure: ['pesos of eight countries', { from_currency: 'pesos', to_currency: 'EUR', amount: 1000 }, refusal('cannot_determine', /pesos/, ['converted_amount', 'rate'])]
  },
  'fx-eur': rate('EUR', /ask for EUR/, 'HRK'),
  'fx-sek': rate('SEK', /crowns/, 'crowns'),
  'fx-cad': rate('CAD', /other currency/, 'dollar'),
  patch: {
    normal: ['a merged pull request of psf/requests whose checks passed', { query: 'https://github.com/psf/requests/pull/7671' }, async r => r.status === 'answered' && r.conclusion === 'success' && r.passed === true && r.commit.startsWith('3aa6f321') && (await outside('https://api.github.com/repos/psf/requests/pulls/7671', x => x.merged ? 1 : 0)) === 1],
    failure: ['repository that does not exist', { query: 'acme/widgets@3f2a9c1d' }, refusal('cannot_determine', /acme\/widgets/, ['conclusion', 'passed', 'commit'])]
  },
  temperature: {
    normal: ['London Heathrow, within 3 degrees of its own latest report', { location: 'EGLL' }, async r => r.status === 'answered' && r.station === 'EGLL' && Math.abs(r.temperature_c - await outside('https://aviationweather.gov/api/data/metar?ids=EGLL&format=json', x => x[0].temp)) <= 3],
    failure: ['place that does not exist', { location: 'Atlantis' }, refusal('cannot_determine', /METAR station/, ['temperature_c', 'station'])]
  },
  macro: {
    normal: ['German unemployment in 2023, as the World Bank has it', { country: 'Germany', indicator: 'unemployment rate', year: 2023 }, async r => r.status === 'answered' && r.indicator_code === 'SL.UEM.TOTL.ZS' && r.year === 2023 && r.rate_pct === await outside('https://api.worldbank.org/v2/country/DEU/indicator/SL.UEM.TOTL.ZS?date=2023&format=json', x => x[1][0].value)],
    failure: ['country that does not exist', { country: 'Atlantis', indicator: 'unemployment rate' }, refusal('cannot_determine', /country/, ['rate_pct', 'year'])]
  },
  registry: {
    normal: ['Tesco PLC, as GLEIF has it', { company: 'Tesco PLC', jurisdiction: 'United Kingdom' }, async r => r.status === 'answered' && r.lei === '2138002P5RNKC5W2JZ46' && r.legal_name === await outside('https://api.gleif.org/api/v1/lei-records/2138002P5RNKC5W2JZ46', x => x.data.attributes.entity.legalName.name, true)],
    failure: ['company that GLEIF does not know', { company: 'Zzyzx Quuxberg Holdings', jurisdiction: 'United Kingdom' }, refusal('cannot_determine', /GLEIF record/, ['legal_name', 'lei', 'active'])]
  },
  supply: {
    normal: ['USDC on Ethereum, within 1% of a second read of the contract', { token: 'USDC', chain: 'ethereum' }, async r => r.status === 'answered' && r.symbol === 'USDC' && r.decimals === 6 && near(r.total_supply, (await supplyNow()) / 1e6, 0.01)],
    failure: ['token that does not exist', { token: 'Narnia Coin', chain: 'ethereum' }, refusal('cannot_determine', /contract address/, ['total_supply', 'contract'])]
  }
}

async function ask(endpoint, [what, body, right]) {
  const start = performance.now(), ms = () => Math.round(performance.now() - start)
  try {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(CALL_MS) })
    if (res.status === 429) return { what, ok: false, note: 'HTTP 429, daily limit reached', ms: ms() }
    if (!res.ok) return { what, ok: false, note: `HTTP ${res.status}`, ms: ms() }
    const reply = await res.json(), ok = await right(reply)
    return { what, ok, note: ok ? '' : `got ${reply.status}: ${reply.answer}`, ms: ms() }
  } catch (e) { return { what, ok: false, note: e.message, ms: ms() } }
}

async function record(s) {
  try {
    if (!s.id) {
      const yaml = await fetch(s.yaml_url, { signal: AbortSignal.timeout(25000) })
      return { hash: yaml.ok && createHash('sha256').update(Buffer.from(await yaml.arrayBuffer())).digest('hex') === s.yaml_sha256, active: null, validation: 'not registered' }
    }
    const { miner } = await (await fetch(s.record_url, { signal: AbortSignal.timeout(25000) })).json()
    const yaml = await fetch(miner.yaml_url, { signal: AbortSignal.timeout(25000) })
    const sha = createHash('sha256').update(Buffer.from(await yaml.arrayBuffer())).digest('hex')
    const v = miner.validation.find(x => x.intent_id === s.intent_id)
    return {
      hash: yaml.ok && miner.yaml_url === s.yaml_url && [miner.yaml_hash, s.yaml_sha256].every(h => h === sha),
      active: miner.activation_status === 'active' && miner.slug === s.slug && miner.supported_intents.includes(s.intent_id),
      validation: !v ? 'none' : v.asked === undefined ? v.state : `${v.state} ${v.passed}/${v.asked}`
    }
  } catch (e) { return { hash: false, active: false, validation: `not read: ${e.message}` } }
}

const began = performance.now(), path = s => s.name
const chosen = inventory.services.filter(s => !only.length || only.includes(path(s)))
// Three services at a time, so that a slow line is not flooded.
const rows = []
while (rows.length < chosen.length) rows.push(...await Promise.all(chosen.slice(rows.length, rows.length + 3).map(async s => {
  const c = CASES[path(s)], [node, normal, failure] = await Promise.all([record(s), ask(s.endpoint, c.normal), ask(s.endpoint, c.failure)])
  return { s, ...node, normal, failure }
})))

const mark = ok => ok ? 'pass' : 'FAIL', took = r => `${mark(r.ok)} ${(r.ms / 1000).toFixed(1)} s`
const table = [['id', 'service', 'YAML hash', 'active', 'normal case', 'failure case', "node's validation"], ...rows.map(r => [String(r.s.id ?? '-'), path(r.s), mark(r.hash), r.active === null ? '-' : mark(r.active), took(r.normal), took(r.failure), r.validation])]
const width = table[0].map((_, i) => Math.max(...table.map(r => r[i].length)))
console.log(`Checked ${new Date().toISOString()} with Node ${process.version}, node ${inventory.node}\n`)
for (const r of table) console.log(r.map((x, i) => x.padEnd(width[i])).join('  ').trimEnd())
console.log('\nCases')
for (const r of rows) for (const [kind, x] of [['normal', r.normal], ['failure', r.failure]]) console.log(`  ${path(r.s)} ${kind}: ${x.what}${x.note ? ` -> ${x.note}` : ''}`)
console.log("\nThe last column is copied from the node (passed/asked) and is not part of the result. \"inconclusive 0/0\" means the node asked nothing: not a pass.")
const good = rows.length > 0 && rows.every(r => r.hash && r.active !== false && r.normal.ok && r.failure.ok)
console.log(`\n${good ? 'PASS' : 'FAIL'}: ${rows.filter(r => r.hash && r.active !== false && r.normal.ok && r.failure.ok).length} of ${rows.length} services, ${((performance.now() - began) / 1000).toFixed(1)} s`)
process.exitCode = good ? 0 : 1
