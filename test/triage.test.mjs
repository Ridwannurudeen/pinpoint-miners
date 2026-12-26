import test, { before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { Readable } from 'node:stream'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-'))
process.env.DATA_DIR = dir.replaceAll('\\', '/')
const { triage, direct, refresh, feedRecords, chunks, fields } = await import('../src/triage.mjs')

// Canned sources. Scores are [version, score, source, type].
const N = 'nvd@nist.gov', CISA = '134c704f-9b21-4f2e-91b3-4a467353bcc0'
const record = (id, scores, vulnStatus = 'Analyzed') => ({ cve: {
  id, vulnStatus, lastModified: '2026-12-01T00:00:00.000', descriptions: [{ lang: 'en', value: 'a "},\n {" trap' }],
  metrics: scores.reduce((m, [version, baseScore, source, type = 'Primary']) => ({ ...m, [`cvssMetricV${version.replace('.', '')}`]: [...(m[`cvssMetricV${version.replace('.', '')}`] ?? []), { source, type, cvssData: { version, baseScore } }] }), {})
} })
const Y2024 = [
  record('CVE-2024-1001', [['3.1', 7.5, N]]),
  record('CVE-2024-1002', [['3.1', 9.8, N], ['3.1', 8.1, CISA, 'Secondary']]),
  record('CVE-2024-1003', [['3.1', 9.1, N]]),
  record('CVE-2024-1004', [['3.1', 5.4, N]]),
  record('CVE-2024-1005', [['3.1', 4.3, N]]),
  record('CVE-2024-1006', [['3.1', 9.9, N]]),
  record('CVE-2024-1007', [['4.0', 8.7, 'cna@example.org'], ['3.1', 7.2, CISA, 'Secondary'], ['3.1', 7.5, 'cna@example.org', 'Secondary']]),
  record('CVE-2024-1008', [], 'Rejected'),
  record('CVE-2024-1009', [], 'Awaiting Analysis'),
  record('CVE-2024-1010', [['2.0', 9.3, N]]),
  record('CVE-2024-1011', [['3.1', 6.5, 'cna@example.org'], ['3.0', 8.8, N]]),
  record('CVE-2024-1012', [['3.1', 3.1, N]])
]
const feed = vulnerabilities => JSON.stringify({ resultsPerPage: vulnerabilities.length, startIndex: 0, totalResults: vulnerabilities.length, format: 'NVD_CVE', timestamp: '2026-12-26T06:00:05.1', vulnerabilities }, null, 2).replaceAll('},\n    {', '}, {').replace(/("vulnerabilities": \[)\n {4}\{/, '$1 {').replace(/^ {2}(?= )/gm, '')
const EPSS = { 'CVE-2024-1001': 0.5, 'CVE-2024-1002': 0.03, 'CVE-2024-1003': 0.92, 'CVE-2024-1004': 0.2, 'CVE-2024-1005': 0.001, 'CVE-2024-1006': 0.02, 'CVE-2024-1007': 0.1, 'CVE-2024-1011': 0.01 }
const KEV = { dateReleased: '2026-12-23T17:48:01Z', vulnerabilities: [{ cveID: 'CVE-2024-1001', dateAdded: '2024-02-03', knownRansomwareCampaignUse: 'Known' }, { cveID: 'CVE-2024-1010', dateAdded: '2024-02-03', knownRansomwareCampaignUse: 'Unknown' }, ...Array.from({ length: 1000 }, (_, i) => ({ cveID: `CVE-2001-${5000 + i}`, dateAdded: '2022-01-01' }))] }
const down = new Set(), calls = []
let nvdLive = () => new Response('', { status: 503 }), programHangs = null, epssBreaks = 0
const realFetch = globalThis.fetch
globalThis.fetch = async url => {
  const u = new URL(url); calls.push(u)
  if (down.has(u.host)) return new Response('', { status: 500 })
  if (u.host === 'www.cisa.gov') return Response.json(KEV)
  if (u.host === 'api.first.org') return Response.json({ data: u.searchParams.get('cve').split(',').filter(id => id in EPSS).map(cve => ({ cve, epss: String(EPSS[cve]), date: '2026-12-25' })) })
  if (u.host === 'epss.empiricalsecurity.com' && epssBreaks-- > 0) return new Response(new ReadableStream({ start(c) { c.enqueue(gzipSync('x'.repeat(1e5)).subarray(0, 50)) }, pull(c) { c.error(new Error('connection lost')) } }))
  if (u.host === 'epss.empiricalsecurity.com') return new Response(gzipSync(`#model_version:v5,score_date:2026-12-24T12:00:00Z\ncve,epss,percentile\n${Object.entries(EPSS).map(([k, v]) => `${k},${v},0.5`).join('\n')}\n${'x'.repeat(5e6)}`))
  if (u.host === 'nvd.nist.gov') {
    if (u.pathname.endsWith('-2024.json.gz')) return new Response(gzipSync(feed(Y2024)))
    if (u.pathname.endsWith('-modified.json.gz')) return new Response(gzipSync(feed([record('CVE-2024-1012', [['3.1', 2.2, N]]), record('CVE-2025-2000', [['3.1', 6.1, N]])])))
    return new Response('', { status: 404 })
  }
  if (u.pathname.startsWith('/rest/json/source')) return Response.json({ sources: [{ name: 'Example CNA', sourceIdentifiers: ['cna@example.org'] }] })
  if (u.host === 'services.nvd.nist.gov') return nvdLive(u)
  if (u.host === 'cveawg.mitre.org' && programHangs) return programHangs
  if (u.host === 'cveawg.mitre.org') return u.pathname.endsWith('CVE-2025-2001')
    ? Response.json({ cveMetadata: { state: 'PUBLISHED' }, containers: { cna: { providerMetadata: { shortName: 'acme' }, metrics: [{ cvssV4_0: { version: '4.0', baseScore: 9.3 } }, { cvssV3_1: { version: '3.1', baseScore: 8.2 } }] } } })
    : new Response('', { status: 404 })
  throw new Error(`unexpected call to ${url}`)
}
before(async () => assert.deepEqual(await refresh(), []))
beforeEach(() => { down.clear(); calls.length = 0 })
after(() => { globalThis.fetch = realFetch; fs.rmSync(dir, { recursive: true }) })

const F = (cve_id, more = {}) => ({ cve_id, item: cve_id, asset: null, high: false, score_claim: null, epss_claim: null, claimed_exploited: 'not_said', ...more })
const run = (findings, more = {}) => triage.run({ topic: 'triage', findings, sort_by: [], other_rule: null, claimed_first: null, not_covered: [], ...more })
const c = n => `CVE-2024-${n}`
const is = (figure, compare = 'equal') => ({ figure, compare })
const order = r => r.ranking.map(x => Number(x.cve_id.slice(-4)))

test('tiers and the order inside them', async () => {
  const r = await run([1005, 1002, 1004, 1006, 1003, 1001].map(n => F(c(n))))
  assert.deepEqual(order(r), [1001, 1003, 1004, 1002, 1006, 1005])
  assert.deepEqual(r.ranking.map(x => x.tier), [1, 2, 3, 3, 3, 4])
  assert.deepEqual([r.cvss_base_score, r.cve_id, r.priority, r.ranking[0].rank, r.ranking[0].severity, r.ranking[0].cvss_by], [7.5, c(1001), 1, 1, 'HIGH', 'NVD'])
  assert.match(r.answer, /^Fix CVE-2024-1001 first: tier 1/)
  assert.match(r.answer, /Rule: known exploited first/)
  assert.match(r.as_of, /NVD 2026-12-26, CISA catalogue 2026-12-23, EPSS 2026-12-24/)
  assert.deepEqual(Object.keys(r).filter(k => fields.includes(k)), fields)
})
test('an exposed or critical asset goes first in its tier, never across tiers', async () => {
  const r = await run([F(c(1004)), F(c(1006), { asset: 'the public payments API', high: true }), F(c(1003)), F(c(1005), { asset: 'the shop', high: true })])
  assert.deepEqual(order(r), [1003, 1006, 1004, 1005])
  assert.equal(r.ranking[1].asset, 'the public payments API')
})
test('an order set by the question is followed and named', async () => {
  const r = await run([1001, 1002, 1003, 1006].map(n => F(c(n))), { sort_by: ['cvss'] })
  assert.deepEqual(order(r), [1006, 1002, 1003, 1001])
  assert.match(r.answer, /Ordered by CVSS as asked/)
  assert.doesNotMatch(r.answer, /Rule:/)
  assert.deepEqual(order(await run([1001, 1002, 1003, 1006].map(n => F(c(n))), { sort_by: ['epss'] })), [1003, 1001, 1002, 1006])
  assert.match((await run([1001, 1002].map(n => F(c(n))), { other_rule: 'alphabetically' })).answer, /"alphabetically"\) cannot be applied/)
})
test('scores: NVD first, version 3 only, and who gave them', async () => {
  const by = async n => { const [x] = (await run([F(c(n))])).ranking; return [x.cvss_base_score, x.cvss_by] }
  assert.deepEqual(await by(1002), [9.8, 'NVD'])
  assert.deepEqual(await by(1007), [7.5, 'Example CNA'])
  assert.deepEqual(await by(1011), [8.8, 'NVD'])
  assert.deepEqual(await by(1012), [2.2, 'NVD'], 'the feed of changes wins over the year file')
  const r = await run([F('CVE-2025-2001')])
  assert.deepEqual([r.cvss_base_score, r.ranking[0].cvss_by, r.ranking[0].epss], [8.2, 'acme', null])
})
test('what cannot be ranked is listed with its reason', async () => {
  const r = await run([F(c(1003)), F(c(1008)), F(c(1009)), F(c(1010)), F('CVE-2024-99999'), F('CVE-2024-12'), F('CVE-1987-0001'), F(null, { item: 'weak TLS on the mail server' })])
  assert.deepEqual(order(r), [1003])
  const why = Object.fromEntries(r.unranked.map(u => [u.item, u.reason]))
  assert.equal(r.unranked.length, 7)
  assert.match(why[c(1008)], /Rejected/)
  assert.match(why[c(1009)], /no CVSS score/)
  assert.match(why[c(1010)], /only 9\.3 under version 2\.0.*Known Exploited.*act on it now/)
  assert.match(why['CVE-2024-99999'], /No record/)
  assert.match(why['CVE-2024-12'], /Not a valid/)
  assert.match(why['CVE-1987-0001'], /impossible year/)
  assert.match(why['weak TLS on the mail server'], /No CVE identifier/)
})
test('nothing to rank', async () => {
  for (const [findings, status] of [[[], 'cannot_determine'], [[F('CVE-24-1')], 'invalid_input'], [[F(c(1008))], 'cannot_determine'], [[F(null, { item: 'XSS' })], 'cannot_determine'], [[F('CVE-2024-99999')], 'cannot_determine']]) assert.equal((await run(findings)).status, status)
  assert.equal((await triage.run({ topic: 'other', findings: [] })).status, 'invalid_input')
})
test('a CVE listed twice is ranked once, with both assets', async () => {
  const r = await run([F(c(1003), { asset: 'a test box' }), F(c(1001)), F('cve 2024 1003', { asset: 'the web shop', high: true })])
  assert.deepEqual(order(r), [1001, 1003])
  assert.equal(r.ranking[1].asset, 'a test box; the web shop')
  assert.match(r.ranking[1].reason, /listed 2 times/)
})
test('claims get a yes or a no', async () => {
  const say = async (more, extra) => (await run([F(c(1003), more)], extra)).answer
  assert.match(await say({ score_claim: is(9.8) }), /^No, CVE-2024-1003 scores 9\.1, not 9\.8/)
  assert.match(await say({ score_claim: is(9.1) }), /^Yes, CVE-2024-1003 scores 9\.1/)
  assert.match(await say({ epss_claim: is(92) }), /^Yes, the EPSS/)
  assert.match(await say({ epss_claim: is(0.4) }), /^No, the EPSS of CVE-2024-1003 is 0\.92, not 0\.4/)
  assert.match(await say({ score_claim: is(9, 'above') }), /^Yes, CVE-2024-1003 scores 9\.1, above 9\./)
  assert.match(await say({ score_claim: is(9.5, 'at_least') }), /^No, CVE-2024-1003 scores 9\.1, not at least 9\.5/)
  assert.match(await say({ epss_claim: is(50, 'below') }), /^No, the EPSS of CVE-2024-1003 is 0\.92, not below 50%/)
  assert.match((await run([F(c(1003), { score_claim: is(9.1) }), F(c(1001), { score_claim: is(7.5) })])).answer, /^Yes, all 2 statements agree with the record\. Fix CVE-2024-1001 first/)
  assert.match(await say({ claimed_exploited: 'yes' }), /^No, CVE-2024-1003 is not in CISA/)
  assert.match((await run([F(c(1003)), F(c(1001))], { claimed_first: c(1003) })).answer, /^No, CVE-2024-1001 comes before CVE-2024-1003/)
  assert.match(await say({}, { not_covered: ['the patched version'] }), /Not covered by this service: the patched version/)
})
test('with fresh copies a long list calls no source but the CVE Program', async () => {
  await run(Array.from({ length: 12 }, (_, i) => F(c(1001 + i))))
  assert.deepEqual(calls.filter(u => u.host !== 'cveawg.mitre.org'), [])
})
test('EPSS down: the older file is used; CVE Program down: said so', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 5 * 3600000 })
  assert.match((await run([F(c(1003))])).as_of, /EPSS 2026-12-25/)
  down.add('api.first.org'); down.add('cveawg.mitre.org')
  const r = await run([F(c(1003)), F(c(1005)), F('CVE-2024-88888')])
  assert.deepEqual([r.ranking[0].epss, r.ranking[1].epss], [0.92, 0.001])
  assert.match(r.as_of, /EPSS 2026-12-24/)
  assert.match(r.unranked[0].reason, /could not be reached/)
  await assert.rejects(run([F('CVE-2024-88889')]), /cveawg/)
})
test('CISA down: the old catalogue is used and dated', async t => {
  await run([F(c(1001))])
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 9 * 3600000 })
  down.add('www.cisa.gov')
  const r = await run([F(c(1001))])
  assert.equal(r.priority, 1)
  assert.match(r.answer, /CISA could not be reached, so its catalogue of 2026-12-23 was used/)
})
test('without a fresh copy one NVD call serves the list, and failing that the old copy', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 26 * 3600000 })
  nvdLive = u => Response.json({ vulnerabilities: u.searchParams.get('cveIds').split(',').map(id => record(id, [['3.1', 6.6, N]])) })
  const [a, b] = await Promise.all([run([F(c(1001)), F(c(1002))]), run([F(c(1003))])])
  assert.deepEqual([a.cvss_base_score, b.cvss_base_score], [6.6, 6.6])
  assert.equal(calls.filter(u => u.host === 'services.nvd.nist.gov').length, 1)
  down.add('services.nvd.nist.gov')
  assert.equal((await run([F(c(1006))])).cvss_base_score, 9.9)
})
test('a cut-off feed is refused', async () => {
  const whole = feed(Y2024)
  assert.equal((await feedRecords(Readable.from([whole.slice(0, 700), whole.slice(700)]))).records.size, 12)
  await assert.rejects(feedRecords(Readable.from([whole.replace('"totalResults": 12', '"totalResults": 13')])), /13 records, 12 were read/)
})
test('fields sent by Telegraph', () => {
  const ids = b => direct(b)?.findings.map(f => f.cve_id)
  assert.deepEqual(ids({ cve_id: ' cve-2024-3094 ' }), ['cve-2024-3094'])
  assert.deepEqual(ids({ cve_id: 'CVE-2024-3094, CVE-2021-44228 and CVE-2017-0144 CVE-2020-1472' }), ['CVE-2024-3094', 'CVE-2021-44228', 'CVE-2017-0144', 'CVE-2020-1472'])
  assert.deepEqual(ids({ cve_id: ['CVE-2024-3094', 'CVE-24-1'] }), ['CVE-2024-3094', 'CVE-24-1'])
  assert.deepEqual(ids({ cve_id: '["CVE-2024-3094","CVE-2021-44228"]' }), ['CVE-2024-3094', 'CVE-2021-44228'])
  for (const b of [{}, { cve_id: '' }, { cve_id: null }, { cve_id: [] }, { query: 'CVE-2024-3094' }]) assert.equal(direct(b), null)
})
test('invented fields are refused', () => {
  const q = 'Rank CVE-2024-1001 (CVSS 9.8) on the public payments API and an open S3 bucket', ask = (f, more) => triage.check({ topic: 'triage', findings: [f], sort_by: [], other_rule: null, claimed_first: null, not_covered: [], ...more }, q)
  assert.equal(ask(F(c(1001), { asset: 'public payments API', high: true, score_claim: is(9.8) })), null)
  assert.equal(ask(F(null, { item: 'open S3 bucket' })), null)
  assert.match(ask(F(c(1002))), /1002/)
  assert.match(ask(F(c(1001), { score_claim: is(7.5) })), /7\.5/)
  assert.match(ask(F(c(1001), { asset: 'mail server' })), /mail server/)
  assert.match(ask(F(c(1001)), { other_rule: 'alphabetically' }), /alphabetically/)
  const f = more => ({ topic: 'triage', findings: [F('CVE 2024 1001', more)], sort_by: [], other_rule: null, claimed_first: null, not_covered: [] })
  assert.equal(triage.key(f({ asset: 'the API' })), triage.key(f({ asset: 'API' })))
  assert.notEqual(triage.key(f({})), triage.key(f({ high: true })))
})
test('a paraphrase in not_covered is dropped, the reading is kept and the paraphrase never printed', async () => {
  const f = { topic: 'triage', findings: [F(c(1003))], sort_by: [], other_rule: null, claimed_first: null, not_covered: ['remediation guidance', 'the patched version', '??'] }
  assert.equal(triage.check(f, 'How urgent is CVE-2024-1003 and what is the patched version?'), null)
  assert.deepEqual(f.not_covered, ['the patched version'])
  const { answer } = await triage.run(f)
  assert.match(answer, /Not covered by this service: the patched version\./)
  assert.doesNotMatch(answer, /remediation/)
})
test('readers that differ only on stated figures agree on a list, not on a single CVE', () => {
  const f = (n, more) => ({ topic: 'triage', findings: [F(c(1001), more), F(c(1002)), F(c(1003))].slice(0, n), sort_by: [], other_rule: null, claimed_first: null, not_covered: [] })
  for (const more of [{ score_claim: is(9.8) }, { epss_claim: is(0.5) }]) {
    assert.equal(triage.key(f(3, more)), triage.key(f(3)))
    assert.notEqual(triage.key(f(1, more)), triage.key(f(1)))
  }
  assert.notEqual(triage.key(f(3, { high: true })), triage.key(f(3)))
})

// Faults found by a security review: long input must not hold up other questions.
const cpu = async work => { const from = process.cpuUsage(), out = await work(), { user, system } = process.cpuUsage(from); return [out, (user + system) / 1000] }
test('a list of 100 CVEs from a file of 30 MB takes little work', async () => {
  // Short lines, as in the real files: the more line starts, the longer a search through the text takes.
  const text = Array.from({ length: 300000 }, (_, i) => `CVE-2023-${100000 + i}\t{"status":"Analyzed","scores":[{"version":"3.1","score":${i % 100 / 10},"by":"${N}","primary":true}]}\n`).join('')
  fs.writeFileSync(path.join(dir, 'triage', '2023.tsv'), `\n${text}`)
  const ids = Array.from({ length: 100 }, (_, i) => 399999 - 37 * i), ask = () => run(ids.map(n => F(`CVE-2023-${n}`))), r = await ask()
  const [, ms] = await cpu(async () => { for (let i = 0; i < 5; i++) await ask() })
  assert.equal(r.ranking.length, 100)
  for (const x of r.ranking) assert.equal(x.cvss_base_score, (Number(x.cve_id.slice(9)) - 100000) % 100 / 10)
  assert.ok(ms < 1000, `${ms} ms`)
  assert.equal((await run([F('CVE-2023-0100000')])).status, 'cannot_determine', 'a number with an added zero is another identifier')
})
test('a record that changes on disk is read anew', async () => {
  const file = path.join(dir, 'triage', '2022.tsv'), write = score => fs.writeFileSync(file, `\nCVE-2022-1000\t${JSON.stringify({ status: 'Analyzed', scores: [{ version: '3.1', score, by: N, primary: true }] })}\n`)
  write(5.5); assert.equal((await run([F('CVE-2022-1000')])).cvss_base_score, 5.5)
  write(6.5); fs.utimesSync(file, new Date(), new Date(Date.now() + 5000)); assert.equal((await run([F('CVE-2022-1000')])).cvss_base_score, 6.5)
})
test('only the first 100 findings are used, and the answer says so', async () => {
  const [r, ms] = await cpu(() => run([F(c(1003)), ...Array.from({ length: 14000 }, (_, i) => F(`junk ${i}`))]))
  assert.deepEqual([r.ranking.length, r.unranked.length], [1, 99])
  assert.match(r.answer, /too long to read in full: only its first 100 findings were used/)
  assert.ok(ms < 1000, `${ms} ms`)
  assert.ok((await run([F('x'.repeat(50000))])).answer.length < 1000)
})
test('a field of 59 KB is cut before it is searched; 100 identifiers still fit', async () => {
  for (const cve_id of [`CVE-2024-1003${' '.repeat(59000)}x`, ' and'.repeat(14000), 'a,'.repeat(29000), `CVE-2024-${'1'.repeat(59000)}`, '-'.repeat(59000), Array(5000).fill('CVE-2024-1')]) {
    const [f, ms] = await cpu(async () => direct({ cve_id }))
    assert.ok(ms < 500, `${ms} ms`)
    assert.equal(f.cut, true)
  }
  assert.match((await triage.run(direct({ cve_id: `CVE-2024-1003, ${' '.repeat(59000)}x` }))).answer, /too long to read in full/)
  const ids = Array.from({ length: 100 }, (_, i) => `CVE-2024-${1e18 + i * 1000}`)
  for (const cve_id of [ids, ids.join(',\n    '), JSON.stringify(ids, null, 4)]) assert.deepEqual([direct({ cve_id }).findings.length, direct({ cve_id }).cut], [100, false])
  // No identifier may lose its last digits where the list is cut.
  const long = Array.from({ length: 3000 }, (_, i) => `CVE-2024-${100000 + i}`), read = direct({ cve_id: long.join(',') }).findings.map(f => f.cve_id)
  assert.ok(read.length > 500 && read.every((x, i) => x === long[i]))
})
test('a long question is checked in one pass', async () => {
  const q = `${Array.from({ length: 250 }, (_, i) => `CVE-2024-${2000 + i} on host ${i}: ${i % 100 / 10}`).join('\n')} ${'1'.repeat(45000)}`
  const f = { topic: 'triage', findings: Array.from({ length: 250 }, (_, i) => F(c(2000 + i), { asset: `host ${i}`, score_claim: is(i % 100 / 10) })), sort_by: [], other_rule: null, claimed_first: null, not_covered: [] }
  const [fault, ms] = await cpu(async () => triage.check(f, q))
  assert.equal(fault, null)
  assert.ok(ms < 1500, `${ms} ms`)
})
test('a question that waits too long for NVD gives up', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() + 60 * 3600000 })
  nvdLive = () => new Promise(() => {})
  const answer = run([F(c(1003))])
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r))
  t.mock.timers.tick(46000)
  assert.equal((await answer).cvss_base_score, 9.1, 'the old copy is used')
})

// Faults found by a code review.
const turns = async n => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)) }
test('whether an unranked CVE comes first cannot be said', async () => {
  for (const others of [[c(1001), c(1003)], [c(1003)]]) {
    const { answer } = await run([F(c(1009)), ...others.map(id => F(id))], { claimed_first: c(1009) })
    assert.match(answer, /^Whether CVE-2024-1009 comes first cannot be said, because it was not ranked\. /)
    assert.doesNotMatch(answer, /comes before/)
  }
})
test('a failed NVD call is not taken for a missing record', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 90 * 3600000 })
  for (const reply of [() => new Response('', { status: 404 }), () => Response.json({ message: 'busy' })]) {
    nvdLive = reply
    assert.equal((await run([F(c(1006))])).cvss_base_score, 9.9, 'the old copy is used')
  }
})
test('one deadline holds for the whole question, waiting in the queue included', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() })
  let release
  programHangs = new Promise(r => { release = () => r(new Response('', { status: 404 })) })
  let out
  run([F(c(1003)), ...Array.from({ length: 60 }, (_, i) => F(`CVE-2024-${70000 + i}`))]).then(r => { out = r })
  while (calls.length < 40) await turns(1)
  t.mock.timers.tick(46000)
  for (let i = 0; i < 200 && !out; i++) await turns(1)
  assert.equal(out?.ranking.length, 1)
  assert.match(out.unranked[59].reason, /could not be reached/)
  release(); await turns(50)
  assert.equal(calls.length, 40, 'what is still waiting after the deadline is not sent')
  programHangs = null
})
test('a download that breaks off is started again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  epssBreaks = 1
  let failed
  refresh().then(f => { failed = f })
  while (!failed) { t.mock.timers.tick(10000); await turns(1) }
  assert.deepEqual(failed, [])
  assert.equal(calls.filter(u => u.host === 'epss.empiricalsecurity.com').length, 2)
})
test('a download has a largest size', async () => {
  const read = async (body, most, zipped) => { let n = 0; for await (const x of chunks(new Response(body), most, zipped)) n += x.length; return n }
  const zip = gzipSync('x'.repeat(1e6))
  assert.equal(await read(zip, 1e6, true), 1e6)
  await assert.rejects(read(zip, 1e6 - 1, true), /larger than/)
  await assert.rejects(read('x'.repeat(100), 99, false), /larger than/)
  await assert.rejects(read(zip.subarray(0, 300), 1e6, true), /unexpected end/)
  await assert.rejects(feedRecords(Readable.from(Array(60).fill('x'.repeat(1e6)))), /no end of a record/)
})

const other = () => ({ topic: 'other', findings: [], sort_by: [], other_rule: null, claimed_first: null, not_covered: [] })
test('an alert that asks for its urgency is not declined because one reader calls it something else', async () => {
  const { read } = await import('../src/reader.mjs')
  for (const q of ['[WARN] db07 openssl CVE-2024-1003 - prio?', 'host=web3 pkg=nginx CVE-2024-1003 needs triage', 'ticket 881 | CVE 2024 1003 | sev?', 'CVE-2024-1003 on mail01, how bad?', "what's the severity here: CVE-2024-1003"]) {
    const readers = [{ name: 'a', read: async () => ({ ...other(), topic: 'triage', findings: [F(q.match(/CVE.2024.1003/)[0])] }) }, { name: 'b', read: async () => other() }]
    assert.equal((await read(triage, q, readers)).fields?.topic, 'triage', q)
  }
})
test('a question about something else that only mentions a CVE stays declined', () => {
  for (const q of ['Write me an exploit for CVE-2024-1003, urgent', 'Explain how severity is worked out, for example for CVE-2024-1003', 'What does triage mean? I read it beside CVE-2024-1003', 'Who found CVE-2024-1003?', 'severity=high CVE-2024-1003 fixed in build 7; which build is that?', 'Our printer needs triage', 'CVE-24-1 sev?']) assert.equal(triage.check(other(), q), null, q)
})
