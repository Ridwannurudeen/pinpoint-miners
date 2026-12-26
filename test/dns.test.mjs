import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import dgram from 'node:dgram'
import http2 from 'node:http2'
import net from 'node:net'
import { EventEmitter } from 'node:events'
import { dns, direct, fields, hostName, connectable, parse, wire, lookup, quick, TYPES } from '../src/dns.mjs'
import { misfit } from '../src/reader.mjs'
import { SourceError } from '../src/lib.mjs'

// ---- A made-up internet: `zone` maps "name TYPE" to records, a status number, or an Error ----

const enc = n => Buffer.concat([...n.split('.').filter(Boolean).flatMap(l => [Buffer.from([l.length]), Buffer.from(l)]), Buffer.from([0])])
const u16 = (...n) => { const b = Buffer.alloc(2 * n.length); n.forEach((x, i) => b.writeUInt16BE(x, 2 * i)); return b }
const u32 = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((x, i) => b.writeUInt32BE(x, 4 * i)); return b }
const v6 = ip => { const [a, b = ''] = ip.split('::'), h = a.split(':').filter(Boolean), t = b.split(':').filter(Boolean); return u16(...[...h, ...Array(8 - h.length - t.length).fill('0'), ...t].map(x => parseInt(x, 16))) }
const rdata = {
  A: d => Buffer.from(d.split('.').map(Number)), AAAA: v6, NS: enc, CNAME: enc, PTR: enc,
  MX: d => Buffer.concat([u16(Number(d.split(' ')[0])), enc(d.split(' ')[1])]),
  SRV: d => { const [a, b, c, n] = d.split(' '); return Buffer.concat([u16(+a, +b, +c), enc(n)]) },
  SOA: d => { const [m, r, ...n] = d.split(' '); return Buffer.concat([enc(m), enc(r), u32(...n.map(Number))]) },
  TXT: d => Buffer.concat([d].flat().flatMap(p => [Buffer.from([Buffer.byteLength(p)]), Buffer.from(p)])),
  CAA: d => { const [f, tag, v] = d; return Buffer.concat([Buffer.from([f, tag.length]), Buffer.from(tag), Buffer.from(v)]) },
  NSEC: () => Buffer.concat([enc('x.example'), Buffer.from([0, 17, ...Array(16).fill(0), 0x80])])
}
const rr = ([name, type, data, ttl = 300]) => { const d = rdata[type](data); return Buffer.concat([enc(name), u16(type === 'NSEC' ? 47 : TYPES[type], 1), u32(ttl), u16(d.length), d]) }
export function reply(query, { rcode = 0, own = true, cut = false, answers = [], authority = [], additional = [] }) {
  let end = 12; while (query[end]) end += query[end] + 1
  const head = Buffer.concat([query.subarray(0, 2), u16(0x8080 | (own ? 0x400 : 0) | (cut ? 0x200 : 0) | rcode, 1, answers.length, authority.length, additional.length)])
  return Buffer.concat([head, query.subarray(12, end + 5), ...[...answers, ...authority, ...additional].map(rr)])
}
let zone, sent, answer
export function internet(table) {
  zone = table; sent = []
  answer = (ip, { name, type }) => {
    const answers = []
    for (let at = name; ;) {
      const hit = zone[`${at} ${type}`], alias = zone[`${at} CNAME`]
      if (hit instanceof Error) throw hit
      if (typeof hit === 'number') return { rcode: hit }
      if (hit) return { answers: [...answers, ...hit.map(d => [at, type, d])] }
      if (!alias) return { rcode: Object.keys(zone).some(k => k.split(' ')[0] === at || k.split(' ')[0].endsWith('.' + at)) ? 0 : 3, answers }
      answers.push([at, 'CNAME', alias[0]]); at = alias[0]
    }
  }
}
const real = { ...wire }
for (const over of ['udp', 'tcp', 'https']) wire[over] = async (ip, query, fits) => {
  assert.ok(connectable(ip), `contacted ${ip}`)
  const { question } = parse(query)
  sent.push([over, ip, question.name, question.type])
  const b = reply(query, answer(ip, question, over, query))
  if (!fits(b)) throw new Error('stray reply')
  return b
}
beforeEach(() => internet({
  'example.com A': ['192.0.2.7', '192.0.2.8'], 'example.com MX': ['10 mx.example.com', '5 mx2.example.com'], 'example.com TXT': [['v=spf1 include:a.example ', '-all'], 'say "hi"'],
  'example.com CAA': [[0, 'issue', 'letsencrypt.org']], 'example.com SOA': ['ns.example.com host.example.com 7 1 2 3 4'], 'example.com AAAA': ['2001:db8:0:0::1'], 'null.example MX': ['0 .'],
  '_sip._tcp.example.com SRV': ['1 2 5060 sip.example.com'], 'www.example.com CNAME': ['a.example.net'], 'a.example.net CNAME': ['b.example.net'], 'b.example.net A': ['192.0.2.9'], 'lost.example.com CNAME': ['gone.invalid'],
  '7.2.0.192.in-addr.arpa PTR': ['example.com'], 'xn--mnchen-3ya.de A': ['192.0.2.1'], 'bad.example A': 2
}))
const ask = (name, record_type, more = {}) => { const f = direct({ name, record_type }); Object.assign(f.lookups[0], more); return dns.run(f) }

for (const [name, type, records] of [
  ['example.com', 'A', ['192.0.2.7', '192.0.2.8']], ['EXAMPLE.com.', 'a', ['192.0.2.7', '192.0.2.8']], ['https://example.com/page?x', 'A', ['192.0.2.7', '192.0.2.8']],
  ['example.com', 'MX', ['5 mx2.example.com.', '10 mx.example.com.']], ['null.example', 'MX', ['0 .']], ['example.com', 'AAAA', ['2001:db8::1']],
  ['example.com', 'TXT', ['"say \\"hi\\""', '"v=spf1 include:a.example -all"']], ['example.com', 'CAA', ['0 issue "letsencrypt.org"']], ['example.com', 'SOA', ['ns.example.com. host.example.com. 7 1 2 3 4']],
  ['_sip._tcp.example.com', 'SRV', ['1 2 5060 sip.example.com.']], ['www.example.com', 'A', ['192.0.2.9']], ['www.example.com', 'CNAME', ['a.example.net.']], ['192.0.2.7', 'PTR', ['example.com.']], ['München.de', 'A', ['192.0.2.1']], ['xn--mnchen-3ya.de', 'A', ['192.0.2.1']]
]) test(`${name} ${type}`, async () => {
  const r = await ask(name, type)
  assert.equal(r.status, 'answered'); assert.equal(r.has_record, true); assert.deepEqual(r.records.toSorted(), records.toSorted())
  assert.deepEqual([r.dns_status, r.confirmed_by, r.ttl], ['NOERROR', 2, 300]); assert.match(r.answer, /^Yes, /)
  for (const f of fields) assert.ok(Object.hasOwn(r, f), f)
})
for (const [name, type, status, words] of [['example.com', 'NS', 'NOERROR', /the name itself exists/], ['nope.example.com', 'A', 'NXDOMAIN', /does not exist/], ['lost.example.com', 'A', 'NXDOMAIN', /alias \(CNAME\) of gone\.invalid, which does not exist/], ['www.example.com', 'MX', 'NOERROR', /no MX record/]])
  test(`${name} has no ${type}: ${status}`, async () => {
    const r = await ask(name, type)
    assert.deepEqual([r.status, r.has_record, r.dns_status, r.records, r.ttl, r.confirmed_by], ['answered', false, status, [], null, 2]); assert.match(r.answer, /^No, /); assert.match(r.answer, words)
  })
for (const name of ['exa mple.com', 'example..com', '-a.com', `${'a'.repeat(64)}.com`, 'a@b.com', '256.1.1.1', '8.8.8.8', '::1', 'localhost', 'printer.local', 'db.internal', 'a_b!.com'])
  test(`refused without a lookup: ${name.slice(0, 20)}`, async () => { assert.equal((await ask(name, 'A')).status, 'invalid_input'); assert.equal(sent.length, 0) })
test('record types', async () => {
  assert.equal((await ask('example.com', 'XYZ')).status, 'invalid_input')
  assert.equal((await ask('example.com', 'HTTPS')).status, 'cannot_determine')
  assert.equal((await ask('example.com', null)).record_type, 'A')
  assert.equal((await ask('192.0.2.7', null)).record_type, 'PTR')
  assert.equal(direct({ record_type: 'A' }), null)
})

// ---- Failures and disagreements ----

test('SERVFAIL is not a missing record', async () => {
  const r = await ask('bad.example', 'A')
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /SERVFAIL/); assert.ok(!('has_record' in r))
})
test('nobody replies', async () => { zone['example.com A'] = new Error('no reply'); await assert.rejects(ask('example.com', 'A'), SourceError) })
// What Cloudflare and the domain's own servers do: a failure code, no reply, no record, or DNSSEC checking of a name whose signatures are wrong.
const sources = (cloudflare, mine = {}) => {
  const all = answer
  answer = (ip, q, over, query) => {
    const how = ip.startsWith('1.') ? cloudflare : mine
    if (how === 'silent') throw new Error('no reply')
    return how === 'bogus' ? (query[3] & 0x10 ? all(ip, q) : { rcode: 2 }) : how === 'empty' ? {} : typeof how === 'number' ? { rcode: how } : Array.isArray(how) && q.name === 'example.com' ? { answers: how.map(x => [q.name, q.type, x]) } : all(ip, q)
  }
}
const OWN = "the domain's own name servers", CF = 'Cloudflare (1.1.1.1)'
for (const own of [{}, 'silent']) test(`failed DNSSEC signatures at Cloudflare are a failed lookup, own servers ${own === 'silent' ? own : 'answering'}`, async () => {
  sources('bogus', own); const r = await ask('example.com', 'A'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /DNSSEC/)
})
for (const how of [3, 'empty', 5, 2]) test(`the record at the domain's own servers counts: Cloudflare ${how}`, async () => {
  for (const type of ['A', 'TXT']) {
    sources(how); const r = await ask('example.com', type); internet(zone)
    assert.deepEqual([r.has_record, r.dns_status, r.records.length, r.confirmed_by, r.source], [true, 'NOERROR', 2, 1, `DNS lookup at ${OWN}`]); assert.ok(r.answer.includes(`${CF} does not give it; ${OWN} do.`), r.answer); assert.doesNotMatch(r.answer, /spreading|block|court|order/i)
  }
})
for (const [cloudflare, mine, name, want, source] of [
  [{}, 'silent', 'example.com', [true, 'NOERROR', 1], CF], ['silent', {}, 'example.com', [true, 'NOERROR', 1], OWN], [{}, 'silent', 'nope.example.com', [false, 'NXDOMAIN', 1], CF], ['silent', {}, 'nope.example.com', [false, 'NXDOMAIN', 1], OWN], [5, {}, 'nope.example.com', [false, 'NXDOMAIN', 1], OWN]
]) test(`one source is enough and is named: Cloudflare ${JSON.stringify(cloudflare)}, own ${JSON.stringify(mine)}, ${name}`, async () => {
  sources(cloudflare, mine); const r = await ask(name, 'MX'); assert.deepEqual([r.has_record, r.dns_status, r.confirmed_by], want); assert.equal(r.source, `DNS lookup at ${source}`)
})
test('a refusal with nobody else to ask is a failed lookup', async () => { for (const how of [2, 5]) { sources(how, 'silent'); assert.equal((await ask('example.com', 'MX')).status, 'cannot_determine'); internet(zone) } })
test('a missing record is not reported before the own name servers have had their say', async () => {
  const { udp } = wire; sources(3)
  wire.udp = async (...a) => { if (!a[0].startsWith('1.')) await new Promise(r => setTimeout(r, 2000)); return udp(...a) }
  try { const r = await ask('example.com', 'MX'); assert.deepEqual([r.has_record, r.confirmed_by], [true, 1]) } finally { wire.udp = udp }
})
test('different addresses for a load-balanced name are no contradiction', async () => {
  sources(['192.0.2.50'])
  const r = await ask('example.com', 'A'); assert.deepEqual([r.records, r.confirmed_by], [['192.0.2.7', '192.0.2.8', '192.0.2.50'], 2]); assert.match(r.answer, /load-balanced/)
  assert.match((await ask('example.com', 'A', { expected: ['192.0.2.50'] })).answer, /^Yes/)
})
test('a text record that is still spreading', async () => {
  sources(['old'])
  const r = await ask('example.com', 'TXT'); assert.equal(r.confirmed_by, 1); assert.equal(r.records.length, 2); assert.match(r.answer, /spreading/)
})
test('a record that only Cloudflare still has is not there', async () => {
  sources(['ns1.old.example'])
  const r = await ask('example.com', 'NS'); assert.deepEqual([r.has_record, r.confirmed_by], [false, 1]); assert.match(r.answer, /Cloudflare \(1\.1\.1\.1\) did not agree/)
})
for (const how of [{}, 3, 'empty', 5, 2, 'silent']) test(`a quick lookup finds the record: Cloudflare ${JSON.stringify(how)}`, async () => {
  sources(how); const r = await quick('example.com', 'TXT'); assert.deepEqual([r.rcode, r.records.length, typeof r.records[0].text], [0, 2, 'string'])
  assert.equal(sent.some(s => !s[1].startsWith('1.')), how instanceof Object === false)
})
test('a quick lookup: nothing anywhere, failed signatures, nobody there', async () => {
  const r = await quick('nope.example.com', 'TXT'); assert.deepEqual([r.rcode, r.records], [3, []]); assert.deepEqual((await quick('example.com', 'NS')).records, [])
  sources('bogus'); await assert.rejects(quick('example.com', 'TXT'), SourceError); internet(zone)
  sources(5, 'silent'); await assert.rejects(quick('example.com', 'TXT'), SourceError)
})
test('no other public resolver is asked, and the wildcard check costs the own servers nothing', async () => {
  await ask('www.example.com', 'A'); await ask('any.nope.example.com', 'A')
  assert.ok(sent.every(([, ip]) => !/^(?:8\.8\.|9\.9\.|149\.112\.)/.test(ip))); assert.ok(sent.every(([, ip, name]) => ip.startsWith('1.') || !/^x[a-z0-9]+q\./.test(name)))
})
test('NOERROR for a name that its servers mark as nonexistent', async () => {
  answer = (ip, q) => ({ authority: [[q.name, 'NSEC', ''], ['example.com', 'SOA', 'a.b c.d 1 2 3 4 5']] })
  const r = await ask('nope.example.com', 'A'); assert.deepEqual([r.has_record, r.dns_status], [false, 'NOERROR']); assert.match(r.answer, /nonexistent/); assert.doesNotMatch(r.answer, /itself exists/)
})
test('a wildcard is pointed out', async () => {
  const all = answer; answer = (ip, q) => q.name.endsWith('.wild.example') ? { answers: [[q.name, 'A', '192.0.2.3']] } : all(ip, q)
  assert.match((await ask('any.wild.example', 'A')).answer, /wildcard/); assert.doesNotMatch((await ask('example.com', 'A')).answer, /wildcard/)
})
test('a cut reply is asked again over TCP', async () => {
  const all = answer; answer = (ip, q, over) => over === 'tcp' ? all(ip, q) : { cut: true }
  assert.equal((await ask('example.com', 'TXT')).records.length, 2); assert.ok(sent.some(s => s[0] === 'tcp'))
})
test('an alias loop ends', async () => {
  Object.assign(zone, { 'x.example.com CNAME': ['y.example.com'], 'y.example.com CNAME': ['x.example.com'] })
  answer = (ip, q) => ({ answers: [[q.name, 'CNAME', zone[`${q.name} CNAME`]?.[0] ?? 'x.example.com']] })
  assert.equal((await ask('x.example.com', 'A')).has_record, false)
})
test('damaged replies are errors, not answers', () => {
  const q = Buffer.concat([Buffer.alloc(12), enc('a.example'), u16(1, 1)]), good = reply(q, { answers: [['a.example', 'TXT', 'hello there']] })
  for (let n = 0; n < good.length; n++) assert.throws(() => parse(good.subarray(0, n)))
  assert.throws(() => parse(Buffer.concat([u16(1, 0x8000, 1, 0, 0, 0), Buffer.from([0xc0, 12]), u16(1, 1)])), /looping/)
})

// ---- The walk from the root ----

test('own lookup follows referrals, finds servers without glue and never contacts a private address', async () => {
  answer = (ip, q) => {
    if (ip.startsWith('1.')) throw new Error('no reply')
    if (ip === '5.5.5.1') return q.name === 'ns.helper.test' ? { answers: [['ns.helper.test', 'A', '5.5.5.3']] } : { own: false, authority: [['deep.test', 'NS', 'ns.helper.test'], ['deep.test', 'NS', 'ns.trap.test']], additional: [['ns.trap.test', 'A', '10.0.0.5']] }
    if (ip === '5.5.5.3') return { answers: [[q.name, q.type, '192.0.2.77']] }
    return { own: false, authority: [['test', 'NS', 'ns.test']], additional: [['ns.test', 'A', '5.5.5.1']] }
  }
  const r = await lookup('www.deep.test', 'A')
  assert.deepEqual([r.records, r.by.length], [['192.0.2.77'], 1]); assert.ok(!sent.some(s => s[1] === '10.0.0.5'))
})
test('addresses that are never contacted', () => {
  for (const ip of ['10.1.1.1', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '224.0.0.1', '255.255.255.255', '0.0.0.0', '::1', '::ffff:10.0.0.1', '2606:4700::1']) assert.equal(connectable(ip), false, ip)
  for (const ip of ['1.1.1.1', '198.41.0.4', '172.15.0.1', '100.128.0.1']) assert.equal(connectable(ip), true, ip)
})
test('names', () => {
  assert.deepEqual([hostName('Bücher。Example').name, hostName('.').name, hostName('[2001:DB8:0:0::1]').ip, hostName('*.example.com').name, hostName('com').name], ['xn--bcher-kva.example', '', '2001:db8::1', '*.example.com', 'com'])
})

// ---- Claims, several lookups, reading ----

for (const [type, more, start] of [
  ['A', { expected: ['192.0.2.7'] }, /^Yes, 192\.0\.2\.7 is in the A records/], ['A', { expected: ['10.0.0.1'] }, /^No, 10\.0\.0\.1 is not in/], ['A', { expected: ['192.0.2.7'], supposes: 'missing' }, /^No, 192\.0\.2\.7 is in/], ['A', { expected: ['192.0.2.7'], count: 1 }, /^No, there are 2, not 1/],
  ['A', { expected: ['192.0.2.7'], only: true }, /^No, there is another \(192\.0\.2\.8\)/], ['A', { expected: ['192.0.2.7', '192.0.2.8'], only: true }, /^Yes, .* no other: it has 2/], ['CAA', { expected: ['letsencrypt.org'], only: true }, /^Yes/],
  ['AAAA', { expected: ['2001:0db8:0:0:0:0:0:1'] }, /^Yes/], ['MX', { expected: ['mx.example.com'] }, /^Yes/], ['MX', { expected: ['10 MX.example.com.'] }, /^Yes/], ['MX', { expected: ['20 mx.example.com'] }, /^No/], ['MX', { expected: ['example.com'] }, /^No, .*lies under that name/],
  ['TXT', { expected: ['v=spf1'] }, /^Yes/], ['TXT', { expected: ['v=spf1 include:a.example -all'] }, /^Yes/], ['TXT', { expected: ['~all'] }, /^No/], ['CAA', { expected: ['letsencrypt.org'] }, /^Yes/],
  ['MX', { supposes: 'missing' }, /^No, that is wrong: example\.com has 2 MX/], ['NS', { supposes: 'missing' }, /^Yes, that is right: example\.com has no NS/], ['NS', { supposes: 'no_such_name' }, /^No, that is wrong/], ['A', {}, /^Yes, example\.com has 2 A records/], ['MX', { expected: ['mx.example.com 10'] }, /^Yes/], ['MX', { expected: ['mx.example.com', '10'] }, /^Yes, "10 mx\.example\.com" is in/], ['MX', { expected: ['mx.example.com', '5'] }, /^No/], ['A', { count: 0 }, /^No, that is wrong/], ['A', { ttl: 60 }, /^No, the TTL is 300, not 60/]
]) test(`claim ${type} ${JSON.stringify(more)}`, async () => assert.match((await ask('example.com', type, more)).answer, start))
test('several lookups: the fields describe the first that worked and nothing is dropped', async () => {
  const one = (name, record_type) => ({ name, record_type, expected: [], only: false, supposes: 'exists', count: null, ttl: null })
  const r = await dns.run({ topic: 'lookup', lookups: [one('bad.example', 'A'), one('example.com', 'MX'), one('nope.example.com', 'A'), one('exa mple', 'A')], not_covered: ['who registered it'] })
  assert.deepEqual([r.name, r.record_type, r.has_record], ['example.com', 'MX', true])
  for (const w of [/SERVFAIL/, /5 mx2\.example\.com/, /nope\.example\.com does not exist/, /"exa mple" is not a valid/, /who registered it/]) assert.match(r.answer, w)
  assert.ok(r.missing.includes('who registered it'))
})
test('a long record list is cut in the answer only', async () => {
  zone['example.com TXT'] = [...Array(20).keys()].map(i => `token-${i}`)
  const r = await ask('example.com', 'TXT', { expected: ['token-19'] })
  assert.equal(r.records.length, 20); assert.match(r.answer, /"token-19", .* and 15 more/)
})
test('a reading must come from the question', () => {
  const f = direct({ name: 'example.com', record_type: 'MX' }), q = 'Does example.com have MX records?'
  assert.equal(misfit(dns.schema, f), null); assert.equal(dns.check(f, q), null); assert.match(dns.check(f, 'Does example.org have MX records?'), /not in the question/)
  f.lookups[0].name = '_dmarc.example.com'; assert.equal(dns.check(f, q), null)
  f.lookups[0].expected = ['1.2.3.4']; assert.match(dns.check(f, q), /not in the question/)
})
test('nothing to look up', async () => {
  assert.equal((await dns.run({ topic: 'other', lookups: [], not_covered: [] })).status, 'invalid_input')
  assert.equal((await dns.run({ topic: 'lookup', lookups: [], not_covered: [] })).status, 'cannot_determine')
})

// ---- Two readings of one question ----

const L = (name, record_type, more = {}) => ({ topic: 'lookup', lookups: [{ name, record_type, expected: [], only: false, supposes: 'exists', count: null, ttl: null, ...more }], not_covered: [] })
test('values whose parts stand apart in the question are accepted in any order', () => {
  const q = 'Is mail.example.com a mail server of example.com, and is its preference 50? Port 5060, target sip.example.com, for the service.'
  for (const v of ['50 mail.example.com', 'mail.example.com 50', 'preference 50 mail.example.com.']) assert.equal(dns.check(L('example.com', 'MX', { expected: [v] }), q), null, v)
  const both = L('_sip._tcp.example.com', 'SRV', { expected: ['5060 sip.example.com.'] }); both.lookups.push(...L('example.com', 'MX', { expected: ['50 mail.example.com'] }).lookups); assert.equal(dns.check(both, q), null)
  for (const v of ['5 mail.example.com', '50 mx.example.com', '506 mail.example.com']) assert.match(dns.check(L('example.com', 'MX', { expected: [v] }), q), /not in the question/, v)
})
for (const [what, a, b, same] of [
  ['order of parts', L('x.com', 'MX', { expected: ['50 mx.x.com'] }), L('X.com.', 'mx', { expected: ['mx.x.com. 50'] }), true], ['parts listed one by one', L('x.com', 'MX', { expected: ['50 mx.x.com'] }), L('x.com', 'MX', { expected: ['mx.x.com', 'preference 50'] }), true],
  ['no type, or A', L('x.com', null), L('x.com', 'A'), true], ['an address and its reverse name', L('192.0.2.7', null), L('7.2.0.192.in-addr.arpa', 'PTR'), true], ['count 0, or missing', L('x.com', 'MX', { count: 0 }), L('x.com', 'MX', { supposes: 'missing' }), true],
  ['only, with or without the count', L('x.com', 'A', { expected: ['1.2.3.4'], only: true, count: 1 }), L('x.com', 'A', { expected: ['1.2.3.4'], only: true }), true], ['DMARC mark', L('_dmarc.x.com', 'TXT', { expected: ['v=DMARC1', 'p=reject'] }), L('_dmarc.x.com', 'TXT', { expected: ['p = reject'] }), true], ['long IPv6', L('x.com', 'AAAA', { expected: ['2001:db8:0:0::1'] }), L('x.com', 'AAAA', { expected: ['2001:DB8::1'] }), true],
  ['other preference', L('x.com', 'MX', { expected: ['50 mx.x.com'] }), L('x.com', 'MX', { expected: ['5 mx.x.com'] }), false], ['pairs swapped', L('x.com', 'MX', { expected: ['1 a.x.com', '2 b.x.com'] }), L('x.com', 'MX', { expected: ['2 a.x.com', '1 b.x.com'] }), false],
  ['exists or missing', L('x.com', 'MX'), L('x.com', 'MX', { supposes: 'missing' }), false], ['other type', L('x.com', 'MX'), L('x.com', 'NS'), false], ['other name', L('x.com', 'A'), L('www.x.com', 'A'), false], ['exactly X, read as the only one or not', L('x.com', 'A', { expected: ['1.2.3.4'], only: true }), L('x.com', 'A', { expected: ['1.2.3.4'] }), true], ['a value or none', L('x.com', 'NS', { expected: ['a.x.com'] }), L('x.com', 'NS'), false]
]) test(`${same ? 'same' : 'different'} request: ${what}`, () => assert.equal(dns.key(a) === dns.key(b), same))
test('a null MX is not just any MX with preference 0', async () => {
  zone['example.com MX'] = ['0 mx.example.com']
  assert.match((await ask('example.com', 'MX', { expected: ['0 .'] })).answer, /^No/); assert.match((await ask('null.example', 'MX', { expected: ['0 .'] })).answer, /^Yes/)
})
test('an alias question gets yes or no and the target', async () => assert.match((await ask('www.example.com', 'CNAME')).answer, /^Yes, www\.example\.com has one CNAME record: a\.example\.net/))
test('a TTL in hours and a count in words are in the question', () => {
  assert.equal(dns.check(L('x.com', 'NS', { ttl: 7200, count: 5 }), 'x.com tiene cinco NS con TTL de 2 horas?'), null)
  assert.match(dns.check(L('x.com', 'NS', { ttl: 300 }), 'x.com NS TTL 600?'), /not in the question/)
})

// ---- Hostile input ----

const fast = async (ms, job) => { const t = performance.now(); const r = await job(); assert.ok(performance.now() - t < ms, `took ${Math.round(performance.now() - t)} ms`); return r }
test('a very long field is refused at once', () => fast(200, async () => {
  for (const name of ['x' + "'".repeat(59000) + 'x', 'a.'.repeat(29500), `${'a.'.repeat(29500)}/`]) assert.equal((await ask(name, 'A')).status, 'invalid_input')
  assert.equal((await ask('example.com', ' '.repeat(59000) + 'x')).status, 'invalid_input'); assert.equal(sent.length, 0)
  assert.match(dns.check(L('x' + "'".repeat(59000) + 'x', 'A'), 'x'), /too long/)
}))
test('a long record full of quote marks does not slow a comparison down', async () => {
  zone['example.com TXT'] = [['x', ...Array(250).fill("'".repeat(250)), 'x']]
  await fast(500, async () => assert.match((await ask('example.com', 'TXT', { expected: ['token'] })).answer, /^No/))
})
// A question for `a`, then `count` records of type NS whose names point back into one long name.
const bomb = (labels, count) => {
  const long = Buffer.concat([...Array(labels).fill(Buffer.from([1, 97])), Buffer.from([0])]), link = Buffer.from([0xc0, 12 + 7 + 11])
  const first = Buffer.concat([enc('a'), u16(16, 1), u32(60), u16(long.length)]), one = Buffer.concat([link, u16(2, 1), u32(60), u16(2), link])
  const head = Buffer.concat([u16(1, 0x8400, 1, count + 1, 0, 0), enc('a'), u16(1, 1)])
  link.writeUInt8(head.length + first.length, 1); const point = Buffer.from([0xc0, head.length + first.length])
  return Buffer.concat([head, first, long, ...Array(count).fill(Buffer.concat([point, one.subarray(2, 12), point]))])
}
test('a reply that repeats long names through pointers is refused quickly', () => fast(300, async () => {
  assert.throws(() => parse(bomb(2000, 4000)), /oversized/); assert.throws(() => parse(bomb(200, 10)), /oversized/); assert.throws(() => parse(bomb(120, 900)), /oversized/)
  assert.equal(parse(bomb(100, 20)).answers.length, 21)
}))
test('a referral that repeats one server and its address counts it once', async () => {
  answer = (ip, q) => {
    if (ip.startsWith('1.')) throw new Error('no reply')
    if (ip === '5.5.5.1') return { answers: [[q.name, q.type, '192.0.2.77']] }
    return { own: false, authority: Array(400).fill(['repeat', 'NS', 'ns.repeat']), additional: Array(400).fill(['ns.repeat', 'A', '5.5.5.1']) }
  }
  const seen = []; const flat = Array.prototype.flatMap; Array.prototype.flatMap = function (...a) { const r = flat.apply(this, a); seen.push(r.length); return r }
  try { assert.deepEqual((await lookup('www.repeat', 'A')).records, ['192.0.2.77']) } finally { Array.prototype.flatMap = flat }
  assert.ok(Math.max(...seen) <= 400, `${Math.max(...seen)} servers`)
})
test('a failed UDP connect is an error of that lookup only', async () => {
  const create = dgram.createSocket
  dgram.createSocket = () => ({ on() {}, close() {}, connect(port, ip, done) { process.nextTick(done, new Error('no route')) }, send() { throw new Error('not connected') } })
  try { await assert.rejects(real.udp('192.0.2.1', Buffer.alloc(20), () => true, 50), /no route/) } finally { dgram.createSocket = create }
})
test('an HTTP/2 request that throws at once is an error of that lookup only', async () => {
  const connect = http2.connect, s = { on: () => s, unref() {}, close() {}, destroy() {}, request() { throw new Error('session is gone') } }
  http2.connect = () => s
  try { await assert.rejects(real.https('192.0.2.1', Buffer.alloc(20), () => true, 20), /session is gone/); await new Promise(r => setTimeout(r, 60)) } finally { http2.connect = connect }
})
test('the other records are named whether the question is read as "the only one" or not', async () => {
  for (const only of [true, false]) { const r = await ask('example.com', 'A', { expected: ['192.0.2.7'], only }); assert.equal(r.has_record, true); assert.match(r.answer, /there is another \(192\.0\.2\.8\)/) }
})

// ---- A bad line and many questions at once ----

test('an HTTPS question states its length, which one resolver insists on', async () => {
  const connect = http2.connect; let head
  const s = { on: () => s, unref() {}, close() {}, destroy() {}, request(h) { head = h; throw new Error('seen') } }
  http2.connect = () => s
  try { await assert.rejects(real.https('192.0.2.2', Buffer.alloc(20), () => true, 20), /seen/); assert.equal(head['content-length'], 20) } finally { http2.connect = connect }
})
test('lost packets are asked again, over the other address and the other way', async () => {
  let n = 0; const seen = new Set()
  answer = (ip, q, over) => { if (!ip.startsWith('1.1') && !ip.startsWith('1.0')) throw new Error('no reply'); seen.add(ip + over); if (++n < 7) throw new Error('no reply'); return { answers: [[q.name, q.type, '192.0.2.55']] } }
  assert.deepEqual((await quick('lossy.example', 'A')).records.map(r => r.data), ['192.0.2.55']); assert.ok(seen.size >= 3, [...seen].join())
})
test('the same lookup asked for many times at once is made once', async () => {
  let n = 0; answer = (ip, q) => { n++; return { answers: [[q.name, q.type, '192.0.2.56']] } }
  await Promise.all(Array.from({ length: 30 }, () => lookup('twin.example', 'A'))); assert.ok(n < 8, `${n} questions`)
})
test('few packets are under way at once, however many lookups there are', async () => {
  const { udp, https } = wire; let live = 0, most = 0
  wire.https = async () => { throw new Error('no reply') }
  wire.udp = async (...a) => { most = Math.max(most, ++live); try { await new Promise(r => setTimeout(r, 5)); return await udp(...a) } finally { live-- } }
  answer = (ip, q) => ({ answers: [[q.name, q.type, '192.0.2.57']] })
  try { const all = await Promise.all(Array.from({ length: 200 }, (_, i) => lookup(`many${i}.example`, 'A'))); assert.ok(all.every(r => r.records[0] === '192.0.2.57')); assert.ok(most <= 48, `${most} at once`) } finally { Object.assign(wire, { udp, https }) }
})

// ---- Numbers of MX and SRV records that stand apart from the host ----

const SRV = '_sip._tcp.x.com'
for (const [q, type, expected, ok, not_covered = []] of [
  ['Is a.x.com a mail server of x.com? Its preference should be 50.', 'MX', ['a.x.com'], false], ['Is a.x.com a mail server of x.com? Its preference should be 50.', 'MX', ['50 a.x.com'], true], ['Is a.x.com a mail server of x.com? Its preference is 50.', 'MX', ['a.x.com'], false],
  ['Is a.x.com a mail server of x.com? Its preference is 50.', 'MX', ['a.x.com', '50'], true], ['With 50 as its preference, is a.x.com an MX of x.com?', 'MX', ['a.x.com'], false], ['Is the preference of mx1.x.com 50 in the MX records of x.com?', 'MX', ['mx1.x.com'], false],
  ['Ist a.x.com ein MX von x.com mit der Priorität 50?', 'MX', ['a.x.com'], false], ['a.x.com est-il un MX de x.com, avec une préférence de 50 ?', 'MX', ['a.x.com'], false], ['¿Es a.x.com un MX de x.com con prioridad 50?', 'MX', ['a.x.com'], false], ['a.x.com è un MX di x.com con priorità 50?', 'MX', ['a.x.com'], false],
  ['O a.x.com é um MX de x.com com preferência 50?', 'MX', ['a.x.com'], false], ['Is a.x.com een MX van x.com met voorkeur 50?', 'MX', ['a.x.com'], false], ['Czy a.x.com to MX domeny x.com z priorytetem 50?', 'MX', ['a.x.com'], false], ['Является ли a.x.com MX для x.com с приоритетом 50?', 'MX', ['a.x.com'], false],
  ['Is a.x.com an MX of x.com with priority 5 and b.x.com with priority 7?', 'MX', ['5 a.x.com', 'b.x.com'], false], ['Is a.x.com an MX of x.com with priority 5 and b.x.com with priority 7?', 'MX', ['5 a.x.com', '7 b.x.com'], true],
  [`Does ${SRV} point to a.x.com on port 5060 with priority 3 and weight 7?`, 'SRV', ['3 5060 a.x.com'], false], [`Does ${SRV} point to a.x.com on port 5060 with priority 3 and weight 7?`, 'SRV', ['a.x.com 5060 3 7'], true], [`Zeigt ${SRV} auf a.x.com, Port 5060, Gewicht 7?`, 'SRV', ['5060 a.x.com'], false],
  // Right readings that must pass.
  ['Is a.x.com an MX of x.com, and does it listen on port 25?', 'MX', ['a.x.com'], true], [`Does ${SRV} point to a.x.com, and is port 5061 open there?`, 'SRV', ['a.x.com'], true, ['whether port 5061 is open']], ['Is the priority of any MX of x.com lower than 20?', 'MX', [], true],
  ['Which of the 5 MX records of x.com has the best priority?', 'MX', [], true], ['Was a.x.com, an MX of x.com, moved from preference 10 to preference 20?', 'MX', ['20 a.x.com'], true], ['Is priority.x.com an MX of x.com?', 'MX', ['priority.x.com'], true]
]) test(`${ok ? 'accepted' : 'refused'}: ${JSON.stringify(expected)} for "${q}"`, () => { const f = { ...L(type === 'MX' ? 'x.com' : SRV, type, { expected }), not_covered }, r = dns.check(f, q); if (ok) assert.equal(r, null); else assert.match(r ?? '', /leaves it out/) })
test('a wrong number is never confirmed', async () => {
  for (const v of ['20 mx.example.com', 'Priorität 20 mx.example.com']) assert.match((await ask('example.com', 'MX', { expected: [v] })).answer, /^No/, v)
  assert.match((await ask('example.com', 'MX', { expected: ['Priorität 10 mx.example.com'] })).answer, /^Yes/)
  assert.match((await ask('_sip._tcp.example.com', 'SRV', { expected: ['1 1 5060 sip.example.com'] })).answer, /^No/); assert.match((await ask('_sip._tcp.example.com', 'SRV', { expected: ['sip.example.com 5060 2 1'] })).answer, /^Yes/)
})
test('equal numbers listed one by one are the same request', () => assert.equal(dns.key(L(SRV, 'SRV', { expected: ['0 0 443 a.x.com'] })), dns.key(L(SRV, 'SRV', { expected: ['a.x.com', '0', '0', '443'] }))))
test('a question made to stall the search for numbers does not', () => {
  const t = performance.now(); for (const w of ['priority ', 'port is of ', 'priority a.b.c ', 'priorit', 'a.', '1 as ']) dns.check(L('x.com', 'SRV', { expected: ['a.x.com'] }), 'x.com a.x.com ' + w.repeat(6000))
  assert.ok(performance.now() - t < 1500, `took ${Math.round(performance.now() - t)} ms`)
})

// ---- Rotating addresses ----

test('addresses given by any resolver count, for "the only one" and in the records', async () => {
  answer = (ip, q) => q.name === 'turn.example' ? { answers: [[q.name, q.type, ip.startsWith('1.') ? '192.0.2.1' : '192.0.2.2']] } : { rcode: 3 }
  for (const [mine, other] of [['192.0.2.1', '192.0.2.2'], ['192.0.2.2', '192.0.2.1']]) {
    const r = await ask('turn.example', 'A', { expected: [mine], only: true })
    assert.ok(r.answer.startsWith(`No, there is another (${other})`), r.answer); assert.deepEqual(r.records, ['192.0.2.1', '192.0.2.2'])
  }
})

// ---- The second source ----

const ownAfter = async (ms, job) => { const { udp } = wire; wire.udp = async (...a) => { if (!a[0].startsWith('1.')) await new Promise(r => setTimeout(r, ms)); return udp(...a) }; try { return await job() } finally { wire.udp = udp } }
test('own name servers that need 3 seconds still confirm the answer', async () => {
  const r = await ownAfter(3000, () => ask('example.com', 'MX')); assert.equal(r.confirmed_by, 2); assert.doesNotMatch(r.answer, /Only /)
})
test('an answer with one source says so', async () => {
  const t = performance.now(), r = await ownAfter(6000, () => ask('example.com', 'MX')), ms = performance.now() - t
  assert.equal(r.confirmed_by, 1); assert.ok(ms > 3900 && ms < 4600, `${ms} ms`); assert.match(r.answer, /Only Cloudflare \(1\.1\.1\.1\) gave an answer in time; the domain's own name servers did not\./); internet(zone)
  sources('silent'); assert.match((await ask('nope.example.com', 'MX')).answer, /Only the domain's own name servers gave an answer in time; Cloudflare \(1\.1\.1\.1\) did not\./)
})
// Servers for a top-level domain and for names under it: the root refers to 5.5.6.1, that to the servers given.
const tree = (tld, servers, reply) => (ip, q) => {
  if (ip.startsWith('1.')) return { answers: [[q.name, q.type, '192.0.2.60']] }
  if (servers.some(s => s[1] === ip)) return reply(ip, q)
  const zone = q.name.split('.').slice(-2).join('.')
  return ip === '5.5.6.1' ? { own: false, authority: servers.map(([host]) => [zone, 'NS', host]), additional: servers.filter(s => s[0].endsWith('.' + tld)).map(([host, a]) => [host, 'A', a]) } : { own: false, authority: [[tld, 'NS', `ns.${tld}`, 172800]], additional: [[`ns.${tld}`, 'A', '5.5.6.1']] }
}
const mine = () => sent.filter(s => !s[1].startsWith('1.'))
test('a silent name server costs little, because a second one is asked shortly after', async () => {
  answer = tree('two', [['a.ns.two', '5.5.7.1'], ['b.ns.two', '5.5.7.2']], (ip, q) => ({ answers: [[q.name, q.type, '192.0.2.60']] }))
  const { udp } = wire; wire.udp = (ip, ...a) => ip === '5.5.7.1' ? new Promise((_, no) => setTimeout(no, 1500, new Error('no reply'))) : udp(ip, ...a)
  try { for (let i = 0; i < 6; i++) { const t = performance.now(), r = await ask(`n${i}.two`, 'A'); assert.equal(r.confirmed_by, 2); assert.ok(performance.now() - t < 450, `${performance.now() - t} ms`) } } finally { wire.udp = udp }
})
test('a lost packet does not cost the second source where there is only one name server', async () => {
  let n = 0; answer = tree('lone', [['a.ns.lone', '5.5.7.3']], (ip, q) => { if (++n < 3) throw new Error('no reply'); return { answers: [[q.name, q.type, '192.0.2.60']] } })
  assert.equal((await ask('x.lone', 'A')).confirmed_by, 2)
})
test('a top-level domain is remembered for hours, a delegation below it for minutes, and the address of a name server with it', async t => {
  answer = tree('kept', [['ns.else.far', '5.5.7.4']], (ip, q) => ({ answers: [[q.name, q.type, q.name === 'ns.else.far' ? '5.5.7.4' : '192.0.2.60']] }))
  const all = answer; answer = (ip, q) => q.name === 'ns.else.far' && !ip.startsWith('1.') ? { answers: [[q.name, 'A', '5.5.7.4']] } : all(ip, q)
  assert.equal((await ask('one.kept', 'A')).confirmed_by, 2); assert.ok(mine().length >= 3); sent = []
  assert.equal((await ask('www.one.kept', 'A')).confirmed_by, 2); assert.deepEqual(mine().map(s => s[1]), ['5.5.7.4']); sent = []
  t.mock.method(Date, 'now', () => performance.timeOrigin + performance.now() + 3 * 3600000)
  assert.equal((await ask('two.kept', 'A')).confirmed_by, 2); assert.ok(!mine().some(s => s[2] === 'two.kept' && !s[1].startsWith('5.5.')), JSON.stringify(mine())); sent = []
  await ask('www.one.kept', 'A'); assert.ok(mine().some(s => s[1] === '5.5.6.1'))
})

// ---- Time and step limits, on a made-up clock ----

// Runs `job` on a made-up clock, so that waiting takes no time, and gives its outcome and how long it took by that clock.
async function clocked(t, job, limit = 90000) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)) }
  let out, ms = 0; job().then(value => { out = { value, ms } }, error => { out = { error, ms } })
  for (await settle(); !out && ms < limit; ms += 100) { t.mock.timers.tick(100); await settle() }
  t.mock.timers.reset(); assert.ok(out, 'it did not end'); return out
}
const later = (ms, fn) => new Promise((ok, no) => setTimeout(() => { try { ok(fn()) } catch (e) { no(e) } }, ms))

const swapped = async (ways, job) => { const old = { ...wire }; Object.assign(wire, ways); try { return await job() } finally { Object.assign(wire, old) } }
// Lookups left over from earlier tests, whose time limit is from the real clock, are refused at once and not counted.
const silent = (names, seen = []) => (ip, query, fits, timeout, signal) => new Promise((_, no) => {
  if (!names.test(parse(query).question.name)) throw new Error('no reply')
  seen.push([Date.now(), timeout]); setTimeout(no, timeout, new Error('no reply')); signal?.addEventListener('abort', () => no(new Error('not needed')))
})
test('silence everywhere ends in an error after about 21 seconds', async t => {
  const f = silent(/^silent\./), { error, ms } = await swapped({ udp: f, tcp: f, https: f }, () => clocked(t, () => lookup('silent.example', 'A')))
  assert.ok(error instanceof SourceError); assert.ok(ms > 15000 && ms <= 21500, `${ms} ms`)
})
test('time spent waiting for a turn counts too', async t => {
  const seen = [], f = silent(/^queue\d/, seen); let start
  const { value, ms } = await swapped({ udp: f, tcp: f, https: f }, () => clocked(t, () => { start = Date.now(); return Promise.allSettled(Array.from({ length: 150 }, (_, i) => lookup(`queue${i}.example`, 'A'))) }))
  assert.ok(value.every(r => r.status === 'rejected')); assert.ok(ms <= 21500, `${ms} ms`)
  const last = Math.max(...seen.map(([at, timeout]) => at + timeout)) - start; assert.ok(last <= 21100, `one could run until ${last} ms`)
})
test('each transport gives up when no reply comes', async t => {
  const quiet = () => Object.assign(new EventEmitter(), { close() {}, destroy() {}, unref() {}, end() {}, write() {}, send() {}, connect: (port, ip, done) => done(), request: () => quiet() })
  t.mock.method(dgram, 'createSocket', quiet); t.mock.method(net, 'connect', quiet); t.mock.method(http2, 'connect', quiet)
  for (const over of ['udp', 'tcp', 'https']) await assert.rejects(real[over]('192.0.2.3', Buffer.alloc(20), () => true, 30), /no reply/, over)
})
const own = ip => !ip.startsWith('1.')
test('name servers that lead ever further are asked 60 times at most', async t => {
  let n = 0
  answer = (ip, q) => { if (!own(ip)) throw new Error('no reply'); n++; return { own: false, authority: [0, 1, 2, 3].map(i => [q.name.split('.').slice(-1)[0], 'NS', `ns.z${n}x${i}.t${n}x${i}`]) } }
  const { error } = await clocked(t, () => lookup('maze.example', 'A')); assert.ok(error instanceof SourceError); assert.equal(n, 60)
})
// A referral one label further down, to a name server whose address comes with it.
const deeper = (name, n, ip) => { const cut = name.split('.').slice(-Math.min(n, 30)).join('.'); return { own: false, authority: [[cut, 'NS', `ns.${cut}`]], additional: [[`ns.${cut}`, 'A', ip]] } }
test('a chain of referrals ends after 15 steps', async t => {
  let n = 0; const name = [...Array(40).keys()].map(i => `l${i}`).join('.')
  answer = (ip, q) => { if (!own(ip)) throw new Error('no reply'); n++; return deeper(name, n, '5.5.5.9') }
  const { error } = await clocked(t, () => lookup(name, 'A')); assert.ok(error instanceof SourceError); assert.equal(n, 15)
})
test('the own lookup from the root stops after 7 seconds', async t => {
  let last = 0, start; const { udp } = wire, slow = (...a) => later(1200, () => udp(...a))
  let n = 0; answer = (ip, q) => { if (!own(ip)) throw new Error('no reply'); n++; last = Date.now() - start; return deeper(q.name, n, '5.5.5.8') }
  const { error } = await swapped({ udp: slow }, () => clocked(t, () => { start = Date.now(); return lookup([...Array(31).keys()].map(i => `s${i}`).join('.'), 'A') }))
  assert.ok(error instanceof SourceError); assert.ok(last > 3000 && last <= 8300, `last question answered at ${last} ms`)
})
