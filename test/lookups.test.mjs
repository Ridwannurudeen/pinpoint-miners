import test from 'node:test'
import assert from 'node:assert/strict'
import { judge, getJson } from '../src/lib.mjs'
import { hashpriceAt, hashprice } from '../src/hashprice.mjs'
import { cve } from '../src/cve.mjs'
import { onchain } from '../src/onchain.mjs'
import { ask } from '../src/server.mjs'

// A small made-up network behind `fetch`, so that these tests need no connection.
const TIP = 900200, DIFF = 1e14, DAY = Date.UTC(2025, 5, 1) / 1000
const hashOf = h => h.toString(16).padStart(64, '0')
const block = h => ({ id: hashOf(h), height: h, difficulty: h === 900000 ? DIFF : 2 * DIFF, timestamp: DAY + (h - 900000) * 600, extras: { totalFees: h % 10 ? 2e7 : 5e7 } })
const CVES = {
  'CVE-2024-0001': { nvd: { metrics: { cvssMetricV31: [{ source: 'nvd@nist.gov', cvssData: { version: '3.1', baseScore: 9.8, vectorString: 'V31' } }], cvssMetricV40: [{ source: 'x', cvssData: { version: '4.0', baseScore: 8.7, vectorString: 'V40' } }] }, published: '2024-01-02T00:00' }, affected: [{ vendor: 'Acme', product: 'Door', versions: [{ status: 'affected', version: '1.0', lessThan: '1.4' }, { status: 'unaffected', version: '1.4' }] }] },
  'CVE-2024-0002': { nvd: { metrics: { cvssMetricV31: [{ source: 'nvd@nist.gov', cvssData: { version: '3.1', baseScore: 5.3, vectorString: 'V' } }] }, published: '2024-02-02T00:00', configurations: [{ nodes: [{ cpeMatch: [{ vulnerable: true, criteria: 'cpe:2.3:a:acme:wide_gate:*:*:*:*:*:*:*:*', versionEndExcluding: '2.0' }] }] }] }, affected: [{ vendor: 'n/a', product: 'n/a', versions: [{ status: 'affected', version: 'n/a' }] }] }
}
let down = false, refusals = 0, blip = false
const CODE = { a: '0x', b: '0x6001', c: '0xef0100' + 'd'.repeat(40) }
test.before(() => { globalThis.realFetch = globalThis.fetch; globalThis.fetch = async (url, init) => {
  const u = new URL(url), json = (x, status = 200) => new Response(JSON.stringify(x), { status })
  if (u.host === 'huge.example') return new Response('"' + 'x'.repeat(11e6) + '"')
  if (u.host.startsWith('mempool')) {
    if (down && u.host === 'mempool.space') { refusals++; return json('down', 503) }
    if (blip) { blip = false; return json('blip', 503) }
    const p = u.pathname.replace('/api', ''), last = p.split('/').at(-1)
    if (p === '/blocks/tip/height') return json(TIP)
    if (p.startsWith('/v1/blocks/')) return json(Array.from({ length: 15 }, (_, i) => block(Number(last) - i)))
    if (p.startsWith('/v1/historical-price')) return json({ prices: [{ time: Number(u.searchParams.get('timestamp')), USD: 100000 }] })
    if (p.startsWith('/block/')) { const h = parseInt(last, 16); return h <= TIP ? json({ id: last, height: h }) : json(null, 404) }
    if (p.startsWith('/v1/mining/blocks/timestamp/')) return json({ height: 900000 + Math.floor((Number(last) - DAY) / 600) })
  }
  const id = u.searchParams.get('cveId') ?? u.pathname.split('/').at(-1)
  if (u.host.includes('nvd')) return json({ vulnerabilities: CVES[id] ? [{ cve: CVES[id].nvd }] : [] })
  if (u.host.includes('mitre')) return CVES[id] ? json({ cveMetadata: { state: 'PUBLISHED' }, containers: { cna: { affected: CVES[id].affected } } }) : json(null, 404)
  const { method, params } = JSON.parse(init.body)
  return json({ result: { eth_blockNumber: '0x100', eth_getBalance: '0x' + (100n * 10n ** 18n).toString(16), eth_getTransactionCount: '0x7', eth_getCode: CODE[params[0]?.[2]], eth_getBlockByNumber: { timestamp: '0x65000000' } }[method] })
} })
test.after(() => { globalThis.fetch = globalThis.realFetch })

const hp = f => hashpriceAt.run({ topic: 'mining_revenue', coin: null, when: 'height', heights: ['900000'], hashes: [], date: null, fees: 'block', money: 'sats', per: 'ph', claim: null, fleet: null, fleet_unit: 'ph', joules_per_th: null, usd_per_kwh: null, usd_per_btc: null, ...f })
const own = hashprice(312500000 + 5e7, DIFF), claim = (figure, compare = 'equal') => ({ figure, compare })

test('a claim is judged in words', () => {
  assert.match(judge(claim(50), 50.1, 0.005), /^Yes, 50 is right to within 0.5%/); assert.match(judge(claim(50036), 50.036), /^No, 50036 is 1000 times the real figure/)
  assert.match(judge(claim(9.6), 8.8), /^No, 9.6 is 9.1% too high/); assert.match(judge(claim(9), 9, 0), /^Yes, 9 is right: /)
  assert.match(judge(claim(9, 'above'), 9), /^No, it is not above 9/); assert.match(judge(claim(9, 'at_least'), 9), /^Yes, it is at least 9/); assert.match(judge(claim(5), 0), /^No, 5 is wrong/)
})
test('hashprice in other units, without fees, and for a fleet', async () => {
  const r = await hp({}); assert.ok(Math.abs(r.result - own) < 0.01); assert.match(r.answer, /Fees were 13.8% of the block's reward/)
  assert.ok(Math.abs((await hp({ per: 'th' })).result - own / 1000) < 1e-5); assert.ok(Math.abs((await hp({ money: 'btc', per: 'eh' })).result - own / 1e5) < 1e-6)
  assert.ok(Math.abs((await hp({ money: 'usd' })).result - own / 1000) < 1e-4)
  assert.ok(Math.abs((await hp({ fees: 'none' })).result - hashprice(312500000, DIFF)) < 0.01)
  assert.match((await hp({ fleet: 2, fleet_unit: 'eh' })).answer, new RegExp(`2 EH/s would earn ${Math.round(own * 2000)} sats`))
})
test('hashprice claims', async () => {
  assert.match((await hp({ claim: claim(Math.round(own)) })).answer, /^Yes/); assert.match((await hp({ claim: claim(Math.round(own)), per: 'th' })).answer, /^No, \d+ is 1000 times/)
  const mean = (await hp({})).hashprice_144_block_sats_per_ph_day; assert.match((await hp({ claim: claim(Math.round(mean)) })).answer, /^\d+ is the figure with fees averaged/)
})
test('hashprice by hash, by date and for several blocks', async () => {
  assert.equal((await hp({ heights: [], hashes: [hashOf(900000)] })).block_height, 900000)
  assert.equal((await hp({ heights: [], hashes: [hashOf(TIP + 5)] })).status, 'cannot_determine')
  const d = await hp({ heights: [], when: 'date', date: '2025-06-01' }); assert.equal(d.block_height, 900143); assert.equal(d.result, Math.round(d.hashprice_144_block_sats_per_ph_day * 100) / 100); assert.match(d.answer, /the last of 2025-06-01/)
  const two = await hp({ heights: ['900010', '900000'] }); assert.match(two.answer, /^Block 900000 is 100% \(.*above block 900010\. Highest first: /); assert.deepEqual(two.compared.map(x => x.block_height), [900000, 900010])
})
test('hashprice against the cost of power', async () => {
  const good = await hp({ joules_per_th: 17.5, usd_per_kwh: 0.05 }), bad = await hp({ joules_per_th: 100, usd_per_kwh: 0.2 })
  assert.match(good.answer, /^Yes, it covers the power: .*costs \$21\.00 per PH\/s per day/); assert.match(bad.answer, /^No, it does not cover the power/)
  assert.match((await hp({ joules_per_th: 20 })).answer, /paid for up to \$0\.\d{4} per kWh/)
})
test('hashprice asks the second server when the first is down, and stays with it', async () => {
  down = true
  try {
    assert.equal((await hp({ heights: ['900020'] })).status, 'answered'); assert.equal(refusals, 1)
    assert.equal((await hp({ heights: ['900040'] })).status, 'answered'); assert.equal(refusals, 1)
    blip = true; assert.equal((await hp({ heights: ['900060'] })).status, 'answered'); assert.equal(refusals, 2)
  } finally { down = false }
})
test('hashprice accepts bitcoin as the coin when the question only says block', () => {
  const f = { topic: 'mining_revenue', coin: 'bitcoin', when: 'height', heights: ['419999'], hashes: [], date: null, claim: null, fleet: null, joules_per_th: null, usd_per_kwh: null, usd_per_btc: null }
  assert.equal(hashpriceAt.check(f, 'El bloque 419999'), null); assert.match(hashpriceAt.check({ ...f, coin: 'litecoin' }, 'El bloque 419999'), /litecoin is not in the question/)
})
test('hashprice reads the question first and falls back to the height', async () => {
  const f = { topic: 'mining_revenue', coin: null, when: 'height', heights: ['900000'], hashes: [], date: null, fees: 'block', money: 'sats', per: 'th', claim: null, fleet: null, fleet_unit: 'ph', joules_per_th: null, usd_per_kwh: null, usd_per_btc: null }
  const body = { block_height: 900000, query: 'sats per TH/s at that block?' }
  const r = await ask('hashprice', body, [{ name: 'fake', read: async () => f }]); assert.equal(r.result_unit, 'sats per TH/s per day'); assert.deepEqual(Object.keys(r).slice(0, 2), ['status', 'answer'])
  assert.equal((await ask('hashprice', body, [])).result_unit, 'sats per PH/s per day')
  assert.equal((await ask('hashprice', { block_height: 900000 }, [])).result_unit, 'sats per PH/s per day')
})

const vuln = f => cve.run({ topic: 'cvss_lookup', cve_ids: ['CVE-2024-0001'], cvss_version: null, claim: null, versions: false, details: false, ...f })
test('cve gives the v3 score by default and names the others', async () => {
  const r = await vuln({}); assert.deepEqual([r.cvss_score, r.cvss_version], [9.8, '3.1']); assert.match(r.answer, /Also on record: 8.7 under CVSS 4.0/)
  assert.equal((await vuln({ cvss_version: '4.0' })).cvss_score, 8.7); assert.match((await vuln({ claim: claim(9.6) })).answer, /^No, 9.6 is/)
})
test('cve affected versions, from either record', async () => {
  assert.match((await vuln({ versions: true })).answer, /Affected: Acme Door 1.0 before 1.4\./); assert.deepEqual((await vuln({ cve_ids: ['CVE-2024-0002'] })).affected, ['acme wide gate before 2.0'])
})
test('cve compares several', async () => {
  const r = await vuln({ cve_ids: ['CVE-2024-0002', 'CVE-2024-0001'] }); assert.equal(r.cve_id, 'CVE-2024-0001'); assert.match(r.answer, /^Highest first: 9.8/)
  assert.equal((await vuln({ cve_ids: ['CVE-2024-0009', 'CVE-2024-0001'] })).status, 'answered')
})

test('cve ignores an empty range and names a second source', async () => {
  CVES['CVE-2024-0003'] = { nvd: { metrics: { cvssMetricV31: [{ source: 'nvd@nist.gov', cvssData: { version: '3.1', baseScore: 10, vectorString: 'V' } }, { source: 'secure@acme.com', cvssData: { version: '3.1', baseScore: 5.5, vectorString: 'W' } }] }, published: '2024-03-02T00:00', configurations: [{ nodes: [{ cpeMatch: [{ vulnerable: true, criteria: 'cpe:2.3:a:acme:curl:*:*:*:*:*:*:*:*', versionStartIncluding: '7.69.0', versionEndExcluding: '8.4.0' }] }] }] }, affected: [{ vendor: 'curl', product: 'curl', versions: [{ status: 'affected', version: '8.4.0', lessThan: '8.4.0' }] }] }
  const r = await vuln({ cve_ids: ['CVE-2024-0003'], cvss_version: '3.1', versions: true, details: true })
  assert.deepEqual(r.affected, ['acme curl 7.69.0 before 8.4.0']); assert.match(r.answer, /Vector V, published 2024-03-02\. Also on record: 5.5 under CVSS 3.1 by secure@acme.com/)
})
test('cve does not print an unspecified version as a version', async () => {
  const versions = [{ version: '0', lessThan: 'unspecified', status: 'affected' }, { version: 'unspecified', lessThan: '1.2.0', status: 'affected' }]
  CVES['CVE-2024-0004'] = { ...CVES['CVE-2024-0002'], affected: [{ vendor: 'n/a', product: 'joblib', versions }, { vendor: 'n/a', product: 'other', versions: [{ version: '2.0', lessThan: 'unspecified', status: 'affected' }] }] }
  assert.deepEqual((await vuln({ cve_ids: ['CVE-2024-0004'], versions: true })).affected, ['joblib before 1.2.0', 'other 2.0 and later'])
})
test('a reply that is too large is refused', async () => {
  await assert.rejects(getJson('https://huge.example/', { tries: 1 }), /too large/)
})
test('hashprice uses the bitcoin price in the question', async () => {
  const r = await hp({ fleet: 10, joules_per_th: 17.5, usd_per_kwh: 0.06, usd_per_btc: 200000 }); assert.equal(r.btc_usd, 200000); assert.match(r.answer, /For the fleet that is \$252\.00 of power/)
})

const acct = f => onchain.run({ topic: 'account_at_block', addresses: ['0x' + 'a'.repeat(40)], chains: [], blocks: ['5'], metric: 'balance', token: null, claim: null, details: false, ...f })
test('onchain tells contracts from wallets and checks claims', async () => {
  assert.deepEqual([(await acct({})).is_contract, (await acct({ addresses: ['0x' + 'b'.repeat(40)] })).is_contract], [false, true])
  assert.match((await acct({ details: true, addresses: ['0x' + 'c'.repeat(40)] })).answer, /delegates to a contract.*Its nonce \(transactions sent\) was 7/)
  assert.match((await acct({ claim: claim(102) })).answer, /^No, 102 is 2% too high: 100 ETH/); assert.match((await acct({ metric: 'tx_count', claim: claim(6, 'above') })).answer, /^Yes, it is above 6: 7 transactions/)
})
