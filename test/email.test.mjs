import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { parse, wire, TYPES } from '../src/dns.mjs'
import * as service from '../src/email.mjs'
import { email, direct, fields, parseSpf, headerCheck } from '../src/email.mjs'
import { misfit, read } from '../src/reader.mjs'
import { SourceError } from '../src/lib.mjs'

// ---- A made-up internet: `zone` maps "name TYPE" to records, a status number, or an Error ----

const enc = n => Buffer.concat([...n.split('.').filter(Boolean).flatMap(l => [Buffer.from([l.length]), Buffer.from(l)]), Buffer.from([0])])
const u16 = (...n) => { const b = Buffer.alloc(2 * n.length); n.forEach((x, i) => b.writeUInt16BE(x, 2 * i)); return b }
const rdata = {
  A: d => Buffer.from(d.split('.').map(Number)), CNAME: enc, NS: enc,
  MX: d => Buffer.concat([u16(Number(d.split(' ')[0])), enc(d.split(' ')[1])]),
  TXT: d => Buffer.concat(d.match(/[^]{1,200}/g).flatMap(p => [Buffer.from([p.length]), Buffer.from(p)]))
}
let zone
const ask = async (ip, query, fits) => {
  const { name, type } = parse(query).question, hit = zone[`${name} ${type}`]
  if (hit instanceof Error) throw hit
  const known = Object.keys(zone).some(k => k.split(' ')[0] === name || k.split(' ')[0].endsWith('.' + name)), answers = Array.isArray(hit) ? hit : []
  let end = 12; while (query[end]) end += query[end] + 1
  const rcode = typeof hit === 'number' ? hit : known ? 0 : 3
  const b = Buffer.concat([query.subarray(0, 2), u16(0x8480 | rcode, 1, answers.length, 0, 0), query.subarray(12, end + 5), ...answers.map(d => { const r = rdata[type](d); return Buffer.concat([enc(name), u16(TYPES[type], 1, 0, 300, r.length), r]) })])
  assert.ok(fits(b)); return b
}
wire.udp = wire.tcp = wire.https = ask
// Names are new for every test, because included records are remembered for a minute.
let n = 0, D
beforeEach(() => { D = `d${++n}.example`; zone = {} })
const domain = (spf, dmarc, more = {}) => { zone = { [`${D} MX`]: [`10 mx.${D}`], [`${D} TXT`]: [spf].flat().filter(Boolean), ...(dmarc && { [`_dmarc.${D} TXT`]: [dmarc].flat() }), [`mx.${D} A`]: ['192.0.2.1'], ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k.replace('@', D), v])) } }
const check = (more = {}, claims) => { const f = direct({ domain: D, record_type: 'MX', ...more }); if (claims) f.claims = claims; return email.run(f) }
const REJECT = 'v=DMARC1; p=reject; rua=mailto:x@example.com'

// ---- SPF ----

test('strong protection, every field present', async () => {
  domain('v=spf1 mx -all', REJECT); const r = await check()
  assert.deepEqual([r.status, r.lookup_ok, r.records, r.mx, r.spf_valid, r.spf_lookups, r.dmarc_policy, r.protection, r.dkim_found, r.header_findings, r.spoofing_suspected], ['answered', true, [`10 mx.${D}.`], [`10 mx.${D}.`], true, 1, 'reject', 'strong', null, null, null])
  for (const f of fields) assert.ok(Object.hasOwn(r, f), f)
  assert.match(r.answer, /^Yes, the MX lookup .* succeeded \(NOERROR\)/); assert.match(r.answer, /needs a selector/)
})
test('other TXT records of a domain are counted, not listed, in the answer', async () => {
  const proofs = [...Array(12).keys()].map(i => `site-verification=${'k'.repeat(40)}${i}`); domain(['v=spf1 mx -all', ...proofs], REJECT)
  const r = await check({ record_type: 'TXT' }); assert.match(r.answer, /^Yes, the TXT lookup of \S+ succeeded \(NOERROR\) with 13 TXT records\. \S+ has strong protection/); assert.doesNotMatch(r.answer, /site-verification/); assert.equal(r.records.length, 13)
  assert.equal(r.answer.match(/v=spf1/g).length, 1)
  const one = await check({ domain: `_dmarc.${D}`, record_type: 'TXT' }); assert.match(one.answer, /with 1 TXT record: "v=DMARC1; p=reject/)
})
test('a DMARC request quotes the DMARC record first', async () => {
  domain('v=spf1 -all', REJECT); const r = await check({ record_type: 'DMARC' })
  assert.match(r.answer, /^Yes, the DMARC record that applies to \S+ is "v=DMARC1; p=reject/); assert.equal(r.answer.match(/v=DMARC1/g).length, 1)
})
test('the verdicts come before the lists of records', async () => {
  domain('v=spf1 mx -all', REJECT); const keys = Object.keys(await check()), at = k => keys.indexOf(k)
  assert.deepEqual(keys.slice(0, 3), ['status', 'answer', 'lookup_ok']); for (const k of ['spf', 'spf_valid', 'dmarc', 'dmarc_policy', 'protection']) assert.ok(at(k) < at('mx') && at(k) < at('records'), k)
})
test('includes, a redirect and nested lookups are all counted', async () => {
  domain('v=spf1 include:a.@ redirect=r.@'.replaceAll('@', D), REJECT, { 'a.@ TXT': ['v=spf1 a mx ip4:192.0.2.0/24 -all'], 'a.@ A': ['192.0.2.1'], 'a.@ MX': ['1 a.@'], 'r.@ TXT': ['v=spf1 exists:%{i}.x.example ~all'] })
  const r = await check(); assert.deepEqual([r.spf_lookups, r.spf_valid, r.protection], [5, true, 'strong']); assert.match(r.answer, /ends in ~all/)
})
for (const [count, valid] of [[10, true], [11, false]]) test(`${count} lookups`, async () => {
  domain(`v=spf1 ${[...Array(count).keys()].map(i => `exists:h${i}.${D}`).join(' ')} -all`, REJECT, Object.fromEntries([...Array(count).keys()].map(i => [`h${i}.@ A`, ['127.0.0.2']])))
  const r = await check(); assert.deepEqual([r.spf_lookups, r.spf_valid, r.protection], [count, valid, valid ? 'strong' : 'partial'])
})
test('two SPF records are not valid', async () => { domain(['v=spf1 -all', 'v=spf1 mx -all'], REJECT); const r = await check(); assert.equal(r.spf_valid, false); assert.match(r.answer, /2 SPF records/) })
test('no SPF record, only a look-alike', async () => { domain('v=spf10 -all', null); const r = await check(); assert.deepEqual([r.spf, r.spf_valid, r.spf_lookups, r.protection], [null, false, 0, 'none']) })
test('an include that leads nowhere, and one that leads back', async () => {
  domain(`v=spf1 include:none.${D} -all`, REJECT); assert.match((await check()).answer, /no SPF record/)
  D = `x${D}`; domain(`v=spf1 include:l.${D} -all`, REJECT, { 'l.@ TXT': [`v=spf1 include:${D} -all`] }); const r = await check(); assert.equal(r.spf_valid, false); assert.match(r.answer, /back to itself/)
})
test('an include that cannot be read leaves validity open', async () => {
  domain(`v=spf1 include:i.${D} -all`, REJECT, { 'i.@ TXT': 2 }); const r = await check()
  assert.deepEqual([r.lookup_ok, r.spf_valid, r.protection, r.dmarc_policy], [true, null, null, 'reject'])
})
test('more than two lookups that find nothing are pointed out', async () => { domain('v=spf1 a:x1.@ a:x2.@ a:x3.@ -all'.replaceAll('@', D), REJECT); const r = await check(); assert.equal(r.spf_valid, true); assert.match(r.answer, /3 of its lookups find nothing/) })
test('a long record split into parts is joined', async () => { domain(`v=spf1 ${[...Array(30).keys()].map(i => `ip4:192.0.2.${i}`).join(' ')} -all`, REJECT); const r = await check(); assert.equal(r.spf_valid, true); assert.match(r.spf, /ip4:192\.0\.2\.29 -all$/) })
for (const [record, ok] of [
  ['v=spf1', true], ['v=spf1  a  -all ', true], ['V=SPF1 A MX/24 PTR -ALL', true], ['v=spf1 a:x.example/24//64 mx//64 ?all', true], ['v=spf1 ip6:2001:db8::/32 -all', true], ['v=spf1 exists:%{ir}.%{v}._spf.%{d2} -all', true], ['v=spf1 include:%{d}.x.example exp=e.%{d} foo=bar -all', true], ['v=spf1 -all bogus=1', true],
  ['v=spf1 ip4:192.0.2.0/33 -all', false], ['v=spf1 ip4:192.0.2 -all', false], ['v=spf1 include: x.example -all', false], ['v=spf1 include -all', false], ['v=spf1 -all.', false], ['v=spf1 all:x', false], ['v=spf1 ipv4:192.0.2.1 -all', false], ['v=spf1 exists:%{z}.x.example -all', false], ['v=spf1 exists:%i.x.example -all', false], ['v=spf1 redirect=a.example redirect=b.example', false], ['v=spf1 a/33 -all', false], ['v=spf1 include:nodot -all', false], ['v=spf1 -all, mx', false]
]) test(`syntax ${ok ? 'right' : 'wrong'}: ${record}`, () => assert.equal(!parseSpf(record, 'd.example').error, ok))
test('nothing after "all" counts, and "all" makes a redirect void', () => assert.deepEqual([parseSpf('v=spf1 mx -all include:x.example redirect=y.example', 'd.example')].map(p => [p.terms.length, p.all, p.redirect])[0], [1, '-', undefined]))

// ---- DMARC, DKIM, protection ----

for (const [name, spf, dmarc, policy, protection] of [
  ['monitoring only', 'v=spf1 -all', 'v=DMARC1; p=none', 'none', 'partial'], ['only half of the mail', 'v=spf1 -all', 'v=DMARC1;p=quarantine;pct=50', 'quarantine', 'partial'], ['test mode', 'v=spf1 -all', 'v=DMARC1; p=reject; t=y', 'reject', 'partial'], ['written loosely', 'v=spf1 ~all', 'v=DMARC1 ; P = Reject ;', 'reject', 'strong'],
  ['weak ending', 'v=spf1 ?all', REJECT, 'reject', 'partial'], ['open ending', 'v=spf1 +all', REJECT, 'reject', 'partial'], ['only DMARC', null, REJECT, 'reject', 'partial'], ['nothing', null, null, null, 'none'], ['no valid policy, with reports', 'v=spf1 -all', 'v=DMARC1; p=foo; rua=mailto:a@b.example', 'none', 'partial'], ['two records', 'v=spf1 -all', [REJECT, 'v=DMARC1; p=none'], null, 'partial'], ['another text', 'v=spf1 -all', 'v=spf1 -all', null, 'partial']
]) test(`DMARC ${name}`, async () => { domain(spf, dmarc); const r = await check(); assert.deepEqual([r.dmarc_policy, r.protection], [policy, protection]) })
test('a subdomain takes the policy of its organisation, sp first', async () => {
  domain('v=spf1 -all', 'v=DMARC1; p=reject; sp=quarantine', { 's.t.@ TXT': ['v=spf1 -all'] })
  const r = await email.run(direct({ domain: `s.t.${D}`, record_type: 'MX' })); assert.deepEqual([r.dmarc_policy, r.protection, r.lookup_ok, r.records], ['quarantine', 'strong', true, []]); assert.match(r.answer, new RegExp(`taken from ${D}`))
})
test('DKIM with a selector: found, withdrawn, absent', async () => {
  domain('v=spf1 -all', REJECT, { 's1._domainkey.@ TXT': ['v=DKIM1; k=rsa; p=' + 'A'.repeat(390)], 's2._domainkey.@ TXT': ['v=DKIM1; p='] })
  for (const [s, found] of [['s1', true], ['s2', false], ['s3', false]]) { const r = await check({ dkim_selector: s }); assert.deepEqual([r.dkim_selector, r.dkim_found], [s, found]) }
})

// ---- The lookup itself ----

test('lookup_ok: no records is fine, a missing name and SERVFAIL are not, silence is an error', async () => {
  domain('v=spf1 -all', REJECT); assert.deepEqual([(await check({ record_type: 'NS' })).lookup_ok, (await check({ record_type: 'spf' })).record_type], [true, 'TXT'])
  const no = await email.run(direct({ domain: `nope${D}`, record_type: 'MX' })); assert.deepEqual([no.status, no.lookup_ok, no.protection, no.records], ['answered', false, 'none', []]); assert.match(no.answer, /^No, .*NXDOMAIN/)
  zone[`${D} MX`] = 2; const bad = await check(); assert.deepEqual([bad.status, bad.lookup_ok, bad.spf_valid, bad.protection], ['answered', false, null, null]); assert.match(bad.answer, /^No, .*SERVFAIL/)
  zone[`${D} MX`] = new Error('no reply'); await assert.rejects(check(), SourceError)
})
test('a failed DMARC lookup leaves only that part open', async () => { domain('v=spf1 -all', 2); zone[`_dmarc.${D} TXT`] = 2; const r = await check(); assert.deepEqual([r.lookup_ok, r.spf_valid, r.dmarc_policy, r.protection], [true, true, null, null]) })
test('odd domains', async () => {
  domain('v=spf1 -all', REJECT)
  assert.deepEqual([(await check({ domain: `someone@${D}` })).domain, (await check({ domain: `_dmarc.${D}`, record_type: 'TXT' })).protection], [D, 'strong'])
  for (const bad of ['8.8.8.8', 'exa mple.com', 'mail.local', 'a..b']) assert.equal((await check({ domain: bad })).status, 'invalid_input')
  assert.equal(direct({ record_type: 'MX' }), null)
})

// ---- Claims ----

for (const [claim, start] of [[{ about: 'dmarc_policy', value: 'reject' }, /^Yes, .* policy is reject\./], [{ about: 'dmarc_policy', value: 'p=none' }, /^No, .* is reject, not none/], [{ about: 'spf_record', value: null, denied: true }, /^No, .* it has an SPF record/], [{ about: 'spf_record', value: '-all' }, /^Yes, .*contains "-all"/], [{ about: 'spf_lookups', value: '3' }, /^No, .* needs 1 DNS lookups/], [{ about: 'spf_over_limit', value: null }, /^No, .* needs 1 /], [{ about: 'mx', value: 'google.com' }, /^No, .*google\.com is not among/], [{ about: 'protection', value: null }, /^Yes, .*strong/], [{ about: 'protection', value: null, denied: true }, /^No, .*strong/], [{ about: 'dkim', value: null }, /^Not known, .*without the selector/]])
  test(`claim ${JSON.stringify(claim)}`, async () => { domain('v=spf1 mx -all', REJECT); assert.match((await check({}, [{ denied: false, ...claim }])).answer, start) })
test('all that can be answered is answered, and the rest is named', async () => {
  domain('v=spf1 mx -all', REJECT); const f = direct({ domain: D, record_type: null })
  Object.assign(f, { claims: ['spf_valid', 'dkim', 'dmarc_record'].map(about => ({ about, value: null, denied: false })), asks_about_message: true, not_covered: ['whether the attachment is safe'] })
  const r = await email.run(f)
  assert.match(r.answer, /^In part, .*its SPF record is valid; whether it uses DKIM cannot be said .*valid DMARC record\..*strong protection/); for (const w of [/without the selector/, /No message headers were supplied/, /attachment is safe/]) assert.match(r.answer, w)
  assert.deepEqual(r.missing, ['whether the attachment is safe', 'the message headers', 'the DKIM selector'])
})

// ---- Headers ----

const H = (from, back, reply, spf = 'not_given', dkim = 'not_given', dmarc = 'not_given', signer = null) => ({ header_from: from, header_return_path: back, header_reply_to: reply, dkim_domain: signer, spf_result: spf, dkim_result: dkim, dmarc_result: dmarc })
for (const [name, h, asked, want] of [
  ['all pass', H('a@x.com', 'b@x.com', null, 'pass', 'pass', 'pass'), 'x.com', false], ['mailing service', H('News <a@x.com>', 'b@send.example', null, 'pass', 'pass', 'pass', 'x.com'), 'x.com', false], ['subdomain bounce', H('a@x.co.uk', 'b@bounce.x.co.uk', null, 'pass', 'none'), null, false],
  ['forwarded', H('a@x.com', null, null, 'fail', 'pass', 'pass', 'x.com'), null, false], ['forwarded, DMARC not given', H('a@x.com', 'a@x.com', null, 'softfail', 'pass'), null, false], ['nothing but matching addresses', H('a@x.com', 'a@x.com', 'a@x.com'), null, false],
  ['DMARC fail', H('a@x.com', 'a@evil.example', null, 'pass', 'none', 'fail'), 'x.com', true], ['SPF fail, unsigned', H('a@x.com', 'a@x.com', null, 'fail', 'none'), null, true], ['other Return-Path', H('a@x.com', 'a@evil.example', null), null, true], ['other Reply-To', H('a@x.com', null, 'a@evil.example'), null, true], ['other organisation in one registry', H('a@x.co.uk', 'a@y.co.uk', null), null, true],
  ['signed by another', H('a@x.com', 'b@evil.example', null, 'pass', 'pass', 'not_given', 'evil.example'), null, true], ['contradictory results', H('a@x.com', null, null, 'fail', 'fail', 'pass'), null, true], ['address in the name', H('"boss@x.com" <a@evil.example>', null, null, 'pass', 'pass', 'pass'), null, true], ['look-alike domain', H('a@paypa1.com', null, null, 'pass', 'pass', 'pass'), 'paypal.com', true], ['brand in the name', H('PayPal Support <a@evil.example>', null, null), 'paypal.com', true]
]) test(`headers: ${name}`, () => { const r = headerCheck(h, asked, null); assert.equal(r.suspected, want, r.findings.join(' ')); assert.ok(r.findings.length) })
test('no headers, no verdict', () => assert.equal(headerCheck(H(null, null, null), 'x.com', null), null))
test('a domain named in the question is compared with a sender that poses as it', async () => {
  domain('v=spf1 -all', REJECT); zone[`paypal${D} TXT`] = []
  const r = await email.run({ ...direct({ domain: D, record_type: null }), domains: ['paypa1-secure.example', `paypal.${D.split('.')[1]}`], asks_about_message: true, ...H('x@paypa1-secure.example', null, null) })
  assert.equal(r.spoofing_suspected, true); assert.match(r.answer, /^The supplied headers suggest spoofing/); assert.match(r.header_findings.join(), /poses as it/); assert.equal(r.domain, 'paypal.example')
})
test('headers are judged with what DNS says, and without a domain question', async () => {
  domain('v=spf1 -all', REJECT); const f = { ...direct({ domain: D, record_type: null }), domains: [], asks_about_message: true, ...H(`a@${D}`, `a@${D}`, null) }
  const r = await email.run(f); assert.deepEqual([r.domain, r.spoofing_suspected], [D, true]); assert.match(r.header_findings[0], /sends no mail/)
  const bare = await email.run({ ...f, ...H(null, null, null, 'fail', 'fail', 'fail') }); assert.deepEqual([bare.status, bare.lookup_ok, bare.spoofing_suspected], ['answered', null, true])
})
test('a reading must come from the question', () => {
  const f = direct({ domain: 'example.com', record_type: 'MX' }), q = 'Is example.com safe? SPF failed.'
  assert.equal(misfit(email.schema, f), null); assert.equal(email.check(f, q), null)
  assert.equal(email.check({ ...f, spf_result: 'fail' }, q), null); assert.match(email.check({ ...f, dkim_result: 'fail' }, q), /no dkim/); assert.match(email.check({ ...f, domains: ['other.com'] }, q), /not in the question/)
})

// ---- Two readings of one question ----

const R = (more = {}, ...claims) => ({ ...direct({ domain: 'x.com', record_type: 'TXT' }), ...more, claims: claims.map(([about, value = null, denied = false]) => ({ about, value, denied })) })
for (const [what, a, b, same] of [
  ['p=reject, or reject', R({}, ['dmarc_policy', 'p=reject']), R({}, ['dmarc_policy', 'Reject']), true], ['policy as part of the record', R({}, ['dmarc_record', 'p = reject;']), R({}, ['dmarc_record'], ['dmarc_policy', 'reject']), true], ['pct with or without its tag', R({}, ['dmarc_record', '50%']), R({}, ['dmarc_record', 'pct=50']), true],
  ['include with or without its tag', R({}, ['spf_record', 'include:_spf.y.com']), R({}, ['spf_record', '_spf.y.com']), true], ['softfail, or ~all', R({}, ['spf_record', 'softfail']), R({}, ['spf_record', '~all']), true], ['number of lookups', R({}, ['spf_lookups', '10 lookups']), R({}, ['spf_lookups', 'ten']), true],
  ['check DKIM, with a claim or without', R({ dkim_selector: 's1' }, ['dkim']), R({ dkim_selector: 'S1._domainkey' }), true], ['type named or not', R({ record_type: null }, ['spf_valid']), R({ record_type: 'SPF' }, ['spf_record']), true], ['mail server with preference', R({}, ['mx', '10 mx.x.com.']), R({}, ['mx', 'mx.x.com 10']), true],
  ['sender listed as a domain or not', R({ domains: ['y.com', 'x.com'], header_from: 'A <a@y.com>' }), R({ header_from: 'a@y.com' }), true], ['only the sender', R({ domains: [], header_from: 'a@y.com' }), R({ domains: ['y.com'], header_from: 'a@y.com' }), true], ['signer with its tag', R({ dkim_domain: 'd=y.com' }), R({ dkim_domain: 'y.com' }), true],
  ['other policy', R({}, ['dmarc_policy', 'none']), R({}, ['dmarc_policy', 'reject']), false], ['policy of subdomains', R({}, ['dmarc_record', 'sp=reject']), R({}, ['dmarc_policy', 'reject']), false], ['denied or not', R({}, ['spf_record', null, true]), R({}, ['spf_record']), false], ['other ending', R({}, ['spf_record', '-all']), R({}, ['spf_record', '~all']), false],
  ['other selector', R({ dkim_selector: 's1' }), R({ dkim_selector: 's2' }), false], ['other result', R({ spf_result: 'fail' }), R({ spf_result: 'softfail' }), false], ['other domain', R(), R({ domains: ['y.com'] }), false], ['MX or TXT', R({ record_type: 'MX' }), R(), false]
]) test(`${same ? 'same' : 'different'} request: ${what}`, () => assert.equal(email.key(a) === email.key(b), same))
test('claim values are found in the question with or without their tag', () => {
  const q = 'Does x.com have a DMARC policy of reject, include _spf.y.com, end in a soft fail and use mx.x.com with preference 10?'
  for (const c of [['dmarc_policy', 'p=reject'], ['spf_record', 'include:_spf.y.com'], ['spf_record', '~all'], ['mx', '10 mx.x.com'], ['dmarc_record', 'v=DMARC1; p=reject']]) assert.equal(email.check(R({}, c), q), null, c[1])
  for (const c of [['dmarc_policy', 'p=quarantine'], ['spf_record', 'include:_spf.z.com'], ['mx', '20 mx.x.com']]) assert.match(email.check(R({}, c), q), /not in the question/, c[1])
})
test('a null MX is not just any MX with preference 0', async () => {
  const claim = [{ about: 'mx', value: '0 .', denied: false }]
  domain('v=spf1 -all', REJECT); zone[`${D} MX`] = [`0 mx.${D}`]; assert.match((await check({}, claim)).answer, /^No/)
  zone[`${D} MX`] = ['0 .']; assert.match((await check({}, claim)).answer, /^Yes/)
})
test('tags are compared as tags', async () => {
  domain('v=spf1 redirect=r.y.example', 'v=DMARC1; p=none; sp=reject; pct=100'); const ok = async (...c) => (await check({}, [{ about: c[0], value: c[1], denied: false }])).answer
  assert.match(await ok('dmarc_record', 'p=reject'), /^No, .*none, not reject/); assert.match(await ok('dmarc_record', 'sp = reject'), /^Yes/); assert.match(await ok('dmarc_record', 'pct=10'), /^No/); assert.match(await ok('spf_record', 'include:r.y.example'), /^No/)
})
test('a DKIM check with a selector starts with the key, claim or no claim', async () => {
  domain('v=spf1 -all', REJECT, { 's1._domainkey.@ TXT': ['v=DKIM1; p=AAAA'] })
  assert.match((await check({ dkim_selector: 's1' })).answer, /^For .*, a DKIM key is published for selector s1\. Yes, the MX lookup/)
  assert.match((await check({ dkim_selector: 's1' }, [{ about: 'dkim', value: null, denied: false }])).answer, /^Yes, for .*a DKIM key is published/)
})

// ---- Hostile input ----

const fast = async (ms, job) => { const t = performance.now(); const r = await job(); assert.ok(performance.now() - t < ms, `took ${Math.round(performance.now() - t)} ms`); return r }
test('a record made to stall the syntax check does not', () => fast(200, async () => { for (const n of [20, 26, 5000]) assert.ok(parseSpf(`v=spf1 a:${'%{a}'.repeat(n)}/x`, 'd.example').error) }))
test('an endless chain of redirects ends', async () => {
  domain(`v=spf1 redirect=c0.${D}`, REJECT); const own = zone; let asked = 0
  zone = new Proxy(own, { get: (z, k) => { const m = String(k).match(/^c(\d+)\.(\S+) TXT$/); if (m && ++asked > 500) throw new Error('it did not end'); return m ? [`v=spf1 redirect=c${+m[1] + 1}.${m[2]}`] : z[k] } })
  const r = await check(); assert.equal(r.spf_valid, false); assert.ok(r.spf_lookups > 10 && r.spf_lookups < 100); assert.ok(asked < 200, `${asked}`)
})
test('kept lookups are few, small and dropped when their time is up', async t => {
  const big = i => ({ [`i${i}.@ TXT`]: ['x'.repeat(5000), 'v=spf1 -all'] })
  for (let k = 0; k < 12; k++) { D = `many${k}.example`; domain(`v=spf1 ${[...Array(50).keys()].map(i => `include:i${i}.${D}`).join(' ')} -all`, REJECT, Object.assign({}, ...[...Array(50).keys()].map(big))); await check() }
  assert.ok(service.cache.size <= 500, `${service.cache.size} entries`)
  assert.ok(JSON.stringify(await Promise.all([...service.cache.values()].map(e => e.p))).length < 100000)
  t.mock.method(Date, 'now', () => performance.timeOrigin + performance.now() + 120000)
  D = 'later.example'; domain('v=spf1 -all', REJECT); await check(); assert.ok(service.cache.size < 10, `${service.cache.size} entries`)
})
test('a huge included record is not checked and not called valid', async () => {
  domain(`v=spf1 include:h.${D} -all`, REJECT, { 'h.@ TXT': [`v=spf1 ${'ip4:192.0.2.1 '.repeat(1000)}-all`] }); const r = await check()
  assert.deepEqual([r.lookup_ok, r.spf_valid, r.protection], [true, null, null])
})
test('very long fields are refused at once', () => fast(300, async () => {
  const long = '@'.repeat(59000)
  assert.equal((await check({ domain: long })).status, 'invalid_input'); assert.equal((await check({ record_type: ' '.repeat(59000) + 'x' })).status, 'invalid_input'); assert.equal((await check({ dkim_selector: long })).status, 'invalid_input')
  assert.match(email.check(R({ header_from: long }), long), /too long/); assert.equal(typeof email.check(R({}, ['dmarc_policy', 'p=reject']), ' '.repeat(59000) + 'x.com'), 'string')
}))

// ---- A claim in another form or language, and lookups that fail ----

for (const [q, about, value, ok] of [
  ['Steht die DMARC-Richtlinie von x.com auf Quarantäne?', 'dmarc_policy', 'quarantine', true], ['Is mail failing DMARC for x.com quarantined?', 'dmarc_policy', 'quarantine', true], ['Are messages that fail DMARC at x.com rejected?', 'dmarc_policy', 'p=reject', true],
  ['¿La política DMARC de x.com es rechazar?', 'dmarc_policy', 'reject', true], ['La politique DMARC de x.com est-elle « rejeter » ?', 'dmarc_policy', 'reject', true], ['Czy polityka DMARC x.com to kwarantanna?', 'dmarc_policy', 'quarantine', true], ['x.com の DMARC ポリシーは隔離ですか', 'dmarc_policy', 'quarantine', true],
  ['Is mail failing DMARC for x.com quarantined?', 'dmarc_policy', 'reject', false], ['Does x.com have good mail security?', 'dmarc_policy', 'reject', false], ['Is the DMARC policy of x.com reject?', 'dmarc_policy', 'p=none', false],
  ['Does the SPF record of x.com need ten lookups?', 'spf_lookups', '10', true], ['Does the SPF record of x.com need 9 lookups?', 'spf_lookups', '10', false]
]) test(`${ok ? 'accepted' : 'refused'}: ${value} in "${q}"`, () => assert.equal(email.check(R({}, [about, value]), q) === null, ok))
test('quarantined and quarantine are one claim', () => assert.equal(email.key(R({}, ['dmarc_policy', 'quarantined'])), email.key(R({}, ['dmarc_policy', 'p=quarantine']))))
test('a failed lookup higher up does not hide the DMARC record of the domain itself', async () => {
  domain('v=spf1 -all', REJECT); const own = zone, up = `_dmarc.${D.split('.').slice(1).join('.')} TXT`
  zone = new Proxy(own, { get: (z, k) => { if (k === up) throw new Error('no reply'); return z[k] } })
  const r = await check(); assert.deepEqual([r.dmarc_policy, r.protection], ['reject', 'strong'])
})

// ---- A count that is not complete, and whose DNS facts are whose ----

test('an unreadable include leaves the lookup count open', async () => {
  const about = (about, value = null) => [{ about, value, denied: false }]
  domain(`v=spf1 a mx include:lost.${D} -all`, REJECT, { '@ A': ['192.0.2.1'], 'lost.@ TXT': 2 })
  for (const c of [about('spf_over_limit'), about('spf_lookups', '4'), about('spf_lookups', '3')]) { const r = await check({}, c); assert.match(r.answer, /^Not known, /, JSON.stringify(c)); assert.equal(r.spf_valid, null) }
  // More than stated is certain, even if the rest is not known.
  assert.match((await check({}, about('spf_lookups', '1'))).answer, /^No, /)
  domain(`v=spf1 ${[...Array(11).keys()].map(i => `exists:h${i}.${D}`).join(' ')} include:lost.${D} -all`, REJECT, { 'lost.@ TXT': 2, ...Object.fromEntries([...Array(11).keys()].map(i => [`h${i}.@ A`, ['127.0.0.2']])) })
  assert.match((await check({}, about('spf_over_limit'))).answer, /^Yes, /)
})
test('what DNS says of one domain is not said of another', async () => {
  domain('v=spf1 -all', REJECT, { 'mute.@ TXT': ['v=spf1 -all'] }); zone[`${D} TXT`] = ['v=spf1 mx -all']
  const sent = domain => email.run({ ...direct({ domain }), asks_about_message: true, header_from: `A <a@${D}>` })
  for (const name of [`www.${D}`, `mute.${D}`]) { const r = await sent(name); assert.ok(!r.header_findings.some(x => /does not exist|sends no mail/.test(x)), r.header_findings.join(' ')); assert.equal(r.spoofing_suspected, false) }
  zone = {}; const r = await sent(D); assert.equal(r.spoofing_suspected, true); assert.match(r.header_findings.join(' '), /does not exist in DNS/)
})

// Runs `job` on a made-up clock, so that waiting takes no time, and gives its outcome and how long it took by that clock.
async function clocked(t, job, limit = 90000) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)) }
  let out, ms = 0; job().then(value => { out = { value, ms } }, error => { out = { error, ms } })
  for (await settle(); !out && ms < limit; ms += 100) { t.mock.timers.tick(100); await settle() }
  t.mock.timers.reset(); assert.ok(out, 'it did not end'); return out
}
const later = (ms, fn) => new Promise((ok, no) => setTimeout(() => { try { ok(fn()) } catch (e) { no(e) } }, ms))

test('a chain of slow includes is given up after 28 seconds, and the rest is still answered', async t => {
  domain(`v=spf1 include:i0.${D} -all`, REJECT, Object.fromEntries([...Array(30).keys()].map(i => [`i${i}.@ TXT`, [`v=spf1 include:i${i + 1}.${D} -all`]])))
  const old = { ...wire }, slow = (...a) => later(3500, () => ask(...a)); Object.assign(wire, { udp: slow, tcp: slow, https: slow })
  try {
    const { value: r, ms } = await clocked(t, () => check()); assert.ok(ms >= 27000 && ms <= 29000, `${ms} ms`)
    assert.deepEqual([r.lookup_ok, r.dmarc_policy, r.spf_valid, r.protection], [true, 'reject', null, null])
  } finally { Object.assign(wire, old) }
})

// ---- Statements that no record can hold, and "all mail" ----

test('a claim that cannot be placed is dropped and the rest is kept', async () => {
  const q = 'Does the DMARC policy of x.com reject mail, and is its SPF good for the whole team?'
  for (const c of [['dmarc_policy', 'the whole company'], ['dmarc_record', 'jede Abteilung'], ['spf_record', 'good for everyone'], ['mx', 'our main office']]) {
    const f = R({}, ['dmarc_policy', 'reject'], c); assert.equal(email.check(f, q), null, c[1]); const g = R({}, ['dmarc_policy', 'reject']); email.check(g, q); assert.equal(email.key(f), email.key(g), c[1])
  }
  assert.match(email.check(R({}, ['dmarc_policy', 'none']), q), /not in the question/); assert.match(email.check(R({}, ['spf_record', 'include:y.com']), q), /not in the question/); assert.match(email.check(R({}, ['dmarc_record', 'pct=20']), q), /not in the question/)
  domain('v=spf1 -all', REJECT); const r = await check({}, R({}, ['dmarc_policy', 'reject'], ['spf_record', 'good for everyone']).claims)
  assert.match(r.answer, /^Yes, for .*: its DMARC policy is reject\./); assert.match(r.answer, /One statement .* was not judged/)
})
for (const [value, q] of [
  ['all messages', 'Does the DMARC policy of x.com cover all messages?'], ['alle Nachrichten', 'Gilt die DMARC-Richtlinie von x.com für alle Nachrichten?'], ['alle Nachrichten', 'Gilt DMARC von x.com bei der Zustellung aller Nachrichten?'], ['100 %', 'Gilt DMARC bei x.com für 100 % der Mails?'], ['tous les messages', 'La politique DMARC de x.com vise-t-elle tous les messages ?'],
  ['todos los correos', '¿La política DMARC de x.com cubre todos los correos?'], ['tutti i messaggi', 'La politica DMARC di x.com vale per tutti i messaggi?'], ['todas as mensagens', 'A política DMARC de x.com vale para todas as mensagens?'], ['alle berichten', 'Geldt het DMARC-beleid van x.com voor alle berichten?'], ['wszystkie wiadomości', 'Czy polityka DMARC x.com obejmuje wszystkie wiadomości?'],
  ['все письма', 'Политика DMARC x.com охватывает все письма?'], ['すべてのメール', 'x.com の DMARC はすべてのメールに適用されますか']
]) test(`all mail: "${value}"`, async () => {
  for (const about of ['dmarc_policy', 'dmarc_record']) {
    const f = R({}, [about, value]); assert.equal(email.key(f), email.key(R())); assert.equal(email.check(f, q), null)
    for (const [pct, yes] of [['', true], [' pct=100;', true], [' pct=50;', false]]) { D = `${D}x`; domain('v=spf1 -all', `v=DMARC1; p=reject;${pct}`); const r = await check({}, f.claims); assert.match(r.answer, yes ? /^Yes, for .*all mail/ : /^No, for .*50 percent/, pct) }
  }
})
test('a policy for all mail is two statements', async () => {
  domain('v=spf1 -all', 'v=DMARC1; p=reject; pct=50'); const f = R({}, ['dmarc_policy', 'reject for all messages'])
  assert.match((await check({}, f.claims)).answer, /^In part, for .*policy is reject; .*50 percent/); assert.equal(email.check(f, 'Does DMARC at x.com reject all messages that fail?'), null)
  assert.equal(email.key(structuredClone(f)), email.key(R({}, ['dmarc_policy', 'reject']))); assert.match(email.check(f, 'Is DMARC at x.com reject?'), /not in the question/)
})

// ---- Two readings of pasted headers ----

const P = (more = {}, ...claims) => ({ ...R({ record_type: null, asks_about_message: true, ...H('Pay <pay@x.com>', 'b@x.com', null, 'pass', 'pass', 'pass', 'x.com') }, ...claims), ...more })
for (const [what, a, b, same] of [
  ['empty or null', P(), P({ header_reply_to: '' }), true], ['Return-Path of the sender, or none noted', P(), P({ header_return_path: null }), true], ['signer as d= or i=', P(), P({ dkim_domain: '@mail.x.com' }), true], ['Reply-To of the sender', P(), P({ header_reply_to: 'Help <help@x.com>' }), true],
  ['name shown or not', P(), P({ header_from: 'pay@x.com' }), true], ['signer although nothing was signed well', P({ dkim_result: 'none', dkim_domain: null }), P({ dkim_result: 'none', dkim_domain: 'y.net' }), true], ['DKIM without a selector, denied or not', P({}, ['dkim', null, true]), P(), true],
  ['selector of another signer', P({ dkim_domain: 'y.net' }), P({ dkim_domain: 'y.net', dkim_selector: 's1' }), true], ['order of claims', P({}, ['dmarc_policy', 'reject'], ['spf_record', '-all']), P({}, ['spf_record', '-all'], ['dmarc_policy', 'reject']), true],
  ['other Reply-To', P(), P({ header_reply_to: 'a@y.net' }), false], ['other Return-Path', P({ header_return_path: 'b@y.net' }), P(), false], ['other signer', P(), P({ dkim_domain: 'y.net' }), false], ['other result', P(), P({ dmarc_result: 'fail' }), false], ['another address in the name', P(), P({ header_from: '"ceo@y.net" <pay@x.com>' }), false],
  ['other sender', P(), P({ header_from: 'pay@y.net' }), false], ['selector of the sender', P(), P({ dkim_selector: 's1' }), false], ['a denied claim', P({}, ['dmarc_record', null, true]), P(), false]
]) test(`headers, ${same ? 'same' : 'different'} request: ${what}`, () => assert.equal(email.key(a) === email.key(b), same))
test('a selector of another signer is not looked for at the sender', async () => {
  domain('v=spf1 -all', REJECT); const r = await email.run({ ...P({ dkim_domain: 'y.net', dkim_selector: 's1' }), domains: [D], header_from: `a@${D}`, header_return_path: null })
  assert.equal(r.dkim_found, null); assert.doesNotMatch(r.answer, /no DKIM key/)
})

// ---- A claim that only one of the two readings has ----

const reader = f => ({ name: 'made-up', read: async () => structuredClone(f) })
// Both orders of two readings: the answer, which must be the same, or null if the question is declined.
async function both(q, a, b) {
  const out = []
  for (const [i, pair] of [[a, b], [b, a]].entries()) { const { fields } = await read(email, q + ' '.repeat(i), pair.map(reader)); out.push(fields && (await email.run(fields)).answer) }
  assert.equal(out[0], out[1]); return out[0]
}
const C = (...claims) => R({ domains: [D] }, ...claims)
for (const [pct, start, fact] of [[' pct=50;', /^(?!Yes)/, /covers only 50 percent of mail/], ['', /^/, /covers all mail/]]) test(`"covers all mail" noted by one reading only, with ${pct || 'no pct'}`, async () => {
  domain('v=spf1 -all', `v=DMARC1; p=reject;${pct}`)
  for (const [q, a, b] of [
    [`Does the DMARC policy of ${D} reject all messages that fail?`, C(['dmarc_policy', 'reject'], ['dmarc_record', 'all messages']), C(['dmarc_policy', 'reject'])], [`Gilt die DMARC-Richtlinie von ${D} für alle Nachrichten?`, C(['dmarc_policy', 'alle Nachrichten']), C()],
    [`Is the DMARC policy of ${D} really enforced?`, C(['dmarc_policy']), C(['dmarc_policy'])], [`La politique DMARC de ${D} est-elle réellement appliquée ?`, C(['dmarc_policy']), C()]
  ]) { const r = await both(q, a, b); assert.ok(r, q); assert.match(r, start, q); assert.match(r, fact, q) }
})
test('a share below all mail is stated even if nobody asks, and a plain yes stays a yes', async () => {
  domain('v=spf1 -all', 'v=DMARC1; p=reject; pct=50'); const r = await both(`Is the DMARC policy of ${D} reject?`, C(['dmarc_policy', 'reject']), C(['dmarc_policy', 'reject']))
  assert.match(r, /^Yes, for /); assert.match(r, /only 50 percent of mail/)
})
test('what only one reading claims is answered with the facts and no yes or no', async () => {
  domain('v=spf1 mx ~all', REJECT)
  for (const [q, claim, fact] of [
    [`DMARC policy reject at ${D}, SPF?`, ['dmarc_policy', 'reject'], /its DMARC policy is reject/], [`SPF of ${D}: -all?`, ['spf_record', '-all'], /does not contain "-all"/], [`Is there no SPF at ${D}?`, ['spf_record', null, true], /it has an SPF record/], [`DMARC of ${D}, p=reject; sp=none?`, ['dmarc_record', 'sp=none'], /does not contain "sp=none"/], [`Is SPF of ${D} valid?`, ['spf_valid'], /its SPF record is valid/]
  ]) { const r = await both(q, C(claim), C()); assert.ok(r, q); assert.match(r, /^For /, q); assert.match(r, fact, q); assert.doesNotMatch(r, /^(?:Yes|No|In part)\b/) }
})
test('readings with different claims but one verdict keep it', async () => {
  domain('v=spf1 mx ~all', REJECT); assert.match(await both(`Is ${D} set to reject, with valid SPF?`, C(['dmarc_policy', 'reject'], ['spf_valid']), C(['dmarc_policy', 'reject'])), /^Yes, for .*policy is reject; its SPF record is valid|^Yes, for .*SPF record is valid; its DMARC policy is reject/)
})
test('readings that contradict each other are declined, in both orders', async () => {
  domain('v=spf1 mx ~all', REJECT)
  for (const [q, a, b] of [
    [`Is ${D} on quarantine or reject?`, ['dmarc_policy', 'reject'], ['dmarc_policy', 'quarantine']], [`Has ${D} no SPF?`, ['spf_record', null, true], ['spf_record']], [`Does SPF of ${D} end in -all or ~all?`, ['spf_record', '-all'], ['spf_record', '~all']], [`SPF of ${D}, 4 or 5 lookups?`, ['spf_lookups', '4'], ['spf_lookups', '5']],
    [`DMARC of ${D}: sp=none or sp=reject?`, ['dmarc_record', 'sp=none'], ['dmarc_record', 'sp=reject']], [`Is mx.${D} the MX of ${D} with preference 10 or 20?`, ['mx', `10 mx.${D}`], ['mx', `20 mx.${D}`]]
  ]) assert.equal(await both(q, R({ domains: [D], record_type: 'MX' }, a), R({ domains: [D], record_type: 'MX' }, b)), null, q)
})
test('a third reading settles a contradiction, whoever comes first', async () => {
  domain('v=spf1 mx ~all', REJECT); const a = C(['dmarc_policy', 'reject']), b = C(['dmarc_policy', 'quarantine'])
  for (const [i, [x, y]] of [[a, b], [b, a]].entries()) {
    const turns = [x, y, a, a], r = { name: 'made-up', read: async () => structuredClone(turns.shift()) }, { fields } = await read(email, `Is ${D} on quarantine or reject?${' '.repeat(i)}`, [r, r])
    assert.match((await email.run(fields)).answer, /^Yes, for .*policy is reject/)
  }
})
test('a question about coverage with a selector keeps the DKIM result', async () => {
  domain('v=spf1 -all', REJECT, { 's1._domainkey.@ TXT': ['v=DKIM1; p=AAAA'] }); const f = { ...C(), dkim_selector: 's1' }
  assert.match(await both(`Does DMARC of ${D} cover all mail, with DKIM selector s1?`, f, f), /covers all mail.*a DKIM key is published/i)
})
