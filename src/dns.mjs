import dgram from 'node:dgram'
import http2 from 'node:http2'
import net from 'node:net'
import { randomInt } from 'node:crypto'
import { domainToASCII } from 'node:url'
import { SourceError, limiter, invalid, unknown, answered } from './lib.mjs'
import { S, inText, numberInText } from './reader.mjs'

export const TYPES = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257 }
const TYPE_NAMES = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v, k]))
const OTHER_TYPES = /^(ANY|HTTPS|SVCB|DS|DNSKEY|CDS|CDNSKEY|RRSIG|NSEC3?|NSEC3PARAM|NAPTR|TLSA|SMIMEA|SSHFP|LOC|HINFO|RP|DNAME|URI|SPF|OPENPGPKEY|ZONEMD|CSYNC|AFSDB|CERT)$/

// One public resolver, which checks DNSSEC, at both of its addresses; and the domain's own name servers, found from the root.
// A public resolver can be made to withhold a name, so what the domain's own servers say comes first.
const PUBLIC = { who: 'Cloudflare (1.1.1.1)', ips: ['1.1.1.1', '1.0.0.1'] }
const OWN = "the domain's own name servers"
const ROOT = ['198.41.0.4', '170.247.170.2', '192.33.4.12', '199.7.91.13', '192.203.230.10', '192.5.5.241', '192.112.36.4', '198.97.190.53', '192.36.148.17', '192.58.128.30', '193.0.14.129', '199.7.83.42', '202.12.27.33']

const RESERVED = new net.BlockList()
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) RESERVED.addSubnet(ip, bits)
// Name servers are only ever contacted over IPv4, so an IPv6 address, mapped or not, is never one to connect to.
export const connectable = ip => net.isIPv4(ip) && !RESERVED.check(ip)

// ---- Names ----

// No field a stranger sends is read by any pattern beyond this length; a stated TXT value, such as a key, may be longer.
export const LONGEST = 300, LONGEST_TEXT = 4000
const shortV6 = ip => new URL(`http://[${ip}]`).hostname.slice(1, -1)
// A host name from what was written, in its ASCII form without the final dot; or the address, or the fault.
export function hostName(raw) {
  if (raw.length > LONGEST) return { fault: `"${raw.slice(0, 40)}..." is too long to be a domain name.` }
  let s = raw.trim().replace(/^["'<`]+|[>"'`]+$/g, '')
  const bare = s.replace(/^\[(.*)\]$/, '$1').replace(/\.$/, '')
  if (net.isIPv4(bare)) return { ip: bare }
  if (net.isIPv6(bare) && !bare.includes('%')) return { ip: shortV6(bare) }
  if (s === '.') return { name: '' }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) || /^[^/\s]+\.[^/\s]+\/(?!\d)/.test(s)) s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0].replace(/:\d{1,5}$/, '')
  if (net.isIPv4(s)) return { ip: s }
  let name = s.replace(/[.。．｡]$/, '')
  if (/[^\x00-\x7f]/.test(name)) name = domainToASCII(name)
  name = name.toLowerCase()
  const labels = name.split('.')
  if (!name || name.length > 253 || labels.some(l => !/^(?:\*|[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)$/.test(l)) || /^\d+$/.test(labels.at(-1))) return { fault: `"${raw}" is not a valid domain name.` }
  if (/(?:^|\.)(?:localhost|local|internal)$/.test(name)) return { fault: `"${raw}" is a private name that public DNS does not hold.` }
  return { name }
}

function reverseName(ip) {
  if (net.isIPv4(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa'
  const [a, b] = shortV6(ip).split('::'), head = a ? a.split(':') : [], tail = b ? b.split(':') : []
  const all = b === undefined ? head : [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail]
  return all.map(g => g.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa'
}

// ---- Messages ----

function packet(name, type, { recurse, unchecked, plain }) {
  const labels = name ? name.split('.').flatMap(l => [Buffer.from([l.length]), Buffer.from(l, 'latin1')]) : []
  const head = Buffer.alloc(12), tail = Buffer.alloc(5)
  head.writeUInt16BE(randomInt(65536), 0)
  head.writeUInt16BE((recurse ? 0x100 : 0) | (unchecked ? 0x10 : 0), 2)
  head.writeUInt16BE(1, 4)
  head.writeUInt16BE(plain ? 0 : 1, 10)
  tail.writeUInt16BE(TYPES[type], 1); tail.writeUInt16BE(1, 3)
  // The DNSSEC flag is set so that every server reports a missing name in the same way as it does to a public resolver.
  const edns = Buffer.from([0, 0, 41, 0x04, 0xd0, 0, 0, 0x80, 0, 0, 0])
  return Buffer.concat([head, ...labels, tail, ...(plain ? [] : [edns])])
}

// With `headOnly` just the header and the question are read.
export function parse(buf, headOnly = false) {
  let at = 12, labels = 0
  const need = n => { if (at + n > buf.length) throw new Error('cut-off DNS reply') }
  const u8 = () => { need(1); return buf[at++] }, u16 = () => { need(2); at += 2; return buf.readUInt16BE(at - 2) }, u32 = () => { need(4); at += 4; return buf.readUInt32BE(at - 4) }
  const name = () => {
    const out = []
    let back = null, size = 1
    for (let jumps = 0; ;) {
      const n = u8()
      if (!n) break
      if (n >= 0xc0) {
        const to = (n & 0x3f) << 8 | u8()
        back ??= at
        if (++jumps > 60) throw new Error('looping DNS reply')
        at = to
      } else {
        if (n > 63) throw new Error('malformed DNS reply')
        need(n)
        // A name has at most 255 bytes. The labels of a whole reply are capped too, because short pointers can repeat long names.
        if ((size += n + 1) > 255 || ++labels > 20000) throw new Error('oversized DNS reply')
        out.push(buf.toString('latin1', at, at + n).toLowerCase().replace(/[.\\]/g, '\\$&').replace(/[^\x21-\x7e]/g, c => '\\' + String(c.charCodeAt(0)).padStart(3, '0')))
        at += n
      }
    }
    if (back !== null) at = back
    return out.join('.')
  }
  const quoted = s => `"${s.replace(/["\\]/g, '\\$&')}"`
  const record = () => {
    const r = { name: name(), type: TYPE_NAMES[u16()] }
    const kind = buf.readUInt16BE(at - 2)
    u16()
    r.ttl = u32()
    const end = u16() + at
    if (end > buf.length) throw new Error('cut-off DNS reply')
    if (kind === 41) r.extended = r.ttl >>> 24
    // An NSEC record that lists type 128 (NXNAME) says that the name does not exist, although the status is NOERROR.
    if (kind === 47) {
      name()
      while (at < end) { const block = u8(), n = u8(); need(n); if (block === 0 && n > 16 && buf[at + 16] & 0x80) r.noName = true; at += n }
    }
    if (r.type === 'A') r.data = [u8(), u8(), u8(), u8()].join('.')
    else if (r.type === 'AAAA') r.data = shortV6(Array.from({ length: 8 }, () => u16().toString(16)).join(':'))
    else if (['NS', 'CNAME', 'PTR'].includes(r.type)) { r.host = name(); r.data = r.host + '.' }
    else if (r.type === 'MX') { r.priority = u16(); r.host = name(); r.data = `${r.priority} ${r.host}.` }
    else if (r.type === 'SRV') r.data = `${u16()} ${u16()} ${u16()} ${name()}.`
    else if (r.type === 'SOA') r.data = `${name()}. ${name()}. ${u32()} ${u32()} ${u32()} ${u32()} ${u32()}`
    else if (r.type === 'TXT') {
      const parts = []
      while (at < end) { const n = u8(); need(n); parts.push(buf.subarray(at, at + n)); at += n }
      r.text = Buffer.concat(parts).toString('utf8'); r.data = quoted(r.text)
    } else if (r.type === 'CAA') {
      const flags = u8(), n = u8(); need(n)
      const tag = buf.toString('latin1', at, at + n); at += n
      r.data = `${flags} ${tag} ${quoted(buf.toString('latin1', at, end))}`
    }
    at = end
    return r
  }
  if (buf.length < 12) throw new Error('cut-off DNS reply')
  const flags = buf.readUInt16BE(2), counts = [4, 6, 8, 10].map(i => buf.readUInt16BE(i))
  if (counts[0] > 1 || counts[1] + counts[2] + counts[3] > 1000) throw new Error('oversized DNS reply')
  const m = { id: buf.readUInt16BE(0), reply: !!(flags & 0x8000), own: !!(flags & 0x400), cut: !!(flags & 0x200), question: Array.from({ length: counts[0] }, () => { const q = { name: name(), type: TYPE_NAMES[u16()] }; u16(); return q })[0] }
  if (m.cut || headOnly) return { ...m, rcode: flags & 15, answers: [], authority: [], additional: [] }
  ;[m.answers, m.authority, m.additional] = counts.slice(1).map(n => Array.from({ length: n }, record))
  m.rcode = (m.additional.find(r => r.extended !== undefined)?.extended ?? 0) << 4 | flags & 15
  return m
}

// ---- Transport ----

const sessions = new Map()
function session(ip) {
  if (!sessions.has(ip)) {
    const s = http2.connect(`https://${ip}`), forget = () => { if (sessions.get(ip) === s) sessions.delete(ip) }
    // Since when a question has been waiting on this connection without any sign of life.
    s.waiting = null
    s.on('connect', () => { s.waiting = Date.now() }).on('error', forget).on('goaway', forget).on('close', forget)
    s.unref()
    sessions.set(ip, s)
  }
  return sessions.get(ip)
}

// `fits` tells a reply to our question from a stray one, which is dropped.
export const wire = {
  // Only for the public resolver: one encrypted connection for each address, so many questions at once are not lost.
  https: (ip, query, fits, timeout, signal) => new Promise((resolve, reject) => {
    const s = session(ip), chunks = []
    let size = 0, status, req, timer
    const end = (fn, v) => { clearTimeout(timer); fn(v) }
    s.waiting ??= Date.now()
    const drop = () => { if (sessions.get(ip) === s) sessions.delete(ip); s.close(); setTimeout(() => s.destroy(), 5000).unref() }
    // A silent connection may be dead, so the next question opens a new one. Setting one up takes several round trips and gets longer.
    const dropSilent = () => { if (s.waiting && Date.now() - s.waiting > (s.connecting ? 12000 : 4000)) drop() }
    try { req = s.request({ ':method': 'POST', ':path': '/dns-query', 'content-type': 'application/dns-message', 'content-length': query.length, accept: 'application/dns-message' }) } catch (e) { drop(); return reject(e) }
    timer = setTimeout(() => { dropSilent(); req.close(); reject(new Error('no reply')) }, timeout)
    signal?.addEventListener('abort', () => { dropSilent(); req.close(); end(reject, new Error('not needed')) }, { once: true })
    req.on('response', h => { status = h[':status']; s.waiting = null })
    req.on('data', b => { size += b.length; if (size > 65535) { req.close(); end(reject, new Error('reply too long')) } else chunks.push(b) })
    req.on('error', e => end(reject, e))
    req.on('end', () => { const b = Buffer.concat(chunks); if (status === 200 && fits(b)) end(resolve, b); else end(reject, new Error(`HTTP ${status}`)) })
    req.on('close', () => end(reject, new Error('connection closed')))
    req.end(query)
  }),
  udp: (ip, query, fits, timeout, signal) => new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4')
    let over = false
    const end = (fn, v) => { if (over) return; over = true; clearTimeout(timer); socket.close(); fn(v) }
    const timer = setTimeout(end, timeout, reject, new Error('no reply'))
    socket.on('error', e => end(reject, e))
    socket.on('message', b => { if (fits(b)) end(resolve, b) })
    signal?.addEventListener('abort', () => end(reject, new Error('not needed')), { once: true })
    // The callback also reports a failed connect, after which sending would throw.
    socket.connect(53, ip, e => { if (e) end(reject, e); else if (!over) socket.send(query, err => { if (err) end(reject, err) }) })
  }),
  tcp: (ip, query, fits, timeout, signal) => new Promise((resolve, reject) => {
    const socket = net.connect({ host: ip, port: 53 }), size = Buffer.alloc(2)
    const chunks = []
    let got = 0, want = Infinity
    const end = (fn, v) => { clearTimeout(timer); socket.destroy(); fn(v) }
    const timer = setTimeout(end, timeout, reject, new Error('no reply'))
    size.writeUInt16BE(query.length)
    signal?.addEventListener('abort', () => end(reject, new Error('not needed')), { once: true })
    socket.on('connect', () => socket.write(Buffer.concat([size, query])))
    socket.on('error', e => end(reject, e))
    socket.on('close', () => end(reject, new Error('connection closed')))
    socket.on('data', b => {
      chunks.push(b); got += b.length
      if (want === Infinity && got >= 2) want = Buffer.concat(chunks).readUInt16BE(0) + 2
      if (got < want) return
      const reply = Buffer.concat(chunks).subarray(2, want)
      if (fits(reply)) end(resolve, reply); else end(reject, new Error('reply to another question'))
    })
  })
}

// How many questions may be open at once. Many small packets at once get lost on the way or held back by a resolver;
// one HTTPS connection carries many questions safely. Each resolver address and the walk have their own share, so a silent one cannot hold up the rest.
const walking = limiter({ parallel: 24 }), slots = new Map(PUBLIC.ips.map(ip => [ip, { https: limiter({ parallel: 40 }), plain: limiter({ parallel: 8 }) }]))

// `until` ends it all: the wait for a turn, the question itself, and any repeat of it.
async function send(ip, name, type, { over = 'udp', timeout, until, signal, ...how }) {
  if (!connectable(ip)) throw new Error('name server on a non-public address')
  const query = packet(name, type, how)
  const fits = b => {
    if (b.length < 12 || b.readUInt16BE(0) !== query.readUInt16BE(0)) return false
    try { const m = parse(b, true); return m.reply && (!m.question || (m.question.name === name && m.question.type === type)) } catch { return false }
  }
  const slot = how.recurse ? slots.get(ip)[over === 'https' ? 'https' : 'plain'] : walking
  const turn = slot(async () => {
    const left = until - Date.now()
    if (signal?.aborted || left <= 0) throw new Error('not needed')
    return wire[over](ip, query, fits, Math.min(timeout, left), signal)
  })
  const m = parse(await new Promise((resolve, reject) => {
    const timer = setTimeout(reject, Math.max(0, until - Date.now()), new Error('no reply in time'))
    turn.then(resolve, reject).finally(() => clearTimeout(timer))
  }))
  if (m.cut && over === 'tcp') throw new Error('cut-off DNS reply')
  if (m.cut) return send(ip, name, type, { ...how, until, signal, over: 'tcp', timeout: Math.max(3000, timeout) })
  if ([1, 4].includes(m.rcode) && !how.plain) return send(ip, name, type, { ...how, until, signal, over, timeout, plain: true })
  return m
}

// Starts the next job when one fails or `gap` milliseconds pass; the first success wins and calls the others off.
// Jobs after the first `eager` ones wait for their time even if all before them have failed, so a short outage is outlived.
const stagger = (jobs, gap, eager = jobs.length) => new Promise((resolve, reject) => {
  const stop = new AbortController()
  let next = 0, live = 0, over = false, timer
  const start = () => {
    clearTimeout(timer)
    if (over || next >= jobs.length) return
    live++
    if (next + 1 < jobs.length) timer = setTimeout(start, gap * Math.max(1, next / 3))
    jobs[next++](stop.signal).then(v => { over = true; clearTimeout(timer); resolve(v); stop.abort() }, e => { live--; if (next < eager) start(); else if (!live && next >= jobs.length) { over = true; reject(e) } })
  }
  if (jobs.length) start(); else reject(new Error('no usable name server'))
})

// The same work asked for twice at the same time is done once.
const shared = (fn, running = new Map()) => (...args) => {
  const key = args.join(' ')
  if (!running.has(key)) running.set(key, fn(...args).finally(() => running.delete(key)))
  return running.get(key)
}

// The records of the asked type in a reply, following aliases.
function pick(m, name, type) {
  const chain = []
  let at = name, records
  for (;;) {
    records = m.answers.filter(r => r.type === type && r.name === at)
    const alias = !records.length && m.answers.find(r => r.type === 'CNAME' && r.name === at)
    if (!alias || chain.includes(alias.host)) break
    if (chain.length > 16) throw new Error('too many aliases')
    chain.push(at = alias.host)
  }
  return { rcode: m.rcode, records, chain, noName: m.authority.some(r => r.noName && r.name === at) }
}

const FAILED = { 1: 'FORMERR', 2: 'SERVFAIL', 4: 'NOTIMP', 5: 'REFUSED' }

// The public resolver, asked over HTTPS and UDP at both of its addresses, up to ten times in about 20 seconds.
// Earlier questions stay open meanwhile: on a slow line the reply to the first may come before that to a later one.
const recursive = shared(async (name, type, unchecked = false) => {
  const until = Date.now() + (unchecked ? 8000 : 21000), [a, b] = PUBLIC.ips
  let bad
  const by = (ip, over) => async signal => {
    const m = await send(ip, name, type, { recurse: true, unchecked, over, timeout: over === 'https' ? 12000 : 5000, until, signal })
    // A failure code is believed when it comes twice.
    if (![0, 3].includes(m.rcode) && !bad) { bad = m; throw new Error(FAILED[m.rcode] ?? `rcode ${m.rcode}`) }
    return m
  }
  const ways = [by(a, 'https'), by(b, 'udp'), by(b, 'https'), by(a, 'udp')]
  try { return pick(await stagger([...ways, ...ways, ...ways].slice(0, 10), 800, 4), name, type) } catch (e) { if (bad) return pick(bad, name, type); throw e }
})

// ---- Own lookup from the root ----

// Which servers a zone was handed to: for minutes, or for up to a day for a top-level domain, whose servers hardly ever change.
const cuts = new Map()
const above = (zone, name) => !zone || name === zone || name.endsWith('.' + zone)

async function authority(name, type, budget, depth, fresh = false) {
  const known = fresh ? null : [...Array(name.split('.').length).keys()].map(i => name.split('.').slice(i).join('.')).find(z => cuts.get(z)?.until > Date.now())
  let zone = known ?? '', servers = known ? cuts.get(known).servers : ROOT.map(ip => ({ ip }))
  const ask = server => async signal => {
    // Kept with the delegation, so the next name there does not need it looked up again.
    const ip = server.ip ??= (await walk(server.host, 'A', budget, depth + 1)).records[0]?.data
    if (!ip) throw new Error(`${server.host} has no address`)
    if (budget.left-- <= 0 || Date.now() > budget.until) throw new Error('too many steps')
    const m = await send(ip, name, type, { timeout: 1500, until: budget.until, signal })
    const cut = m.authority.find(r => r.type === 'NS' && above(r.name, name) && r.name !== zone && above(zone, r.name))
    if (m.rcode === 0 && cut && !m.answers.length && !(m.own && m.authority.some(r => r.type === 'SOA'))) return { cut: cut.name, m }
    if (m.own && [0, 3].includes(m.rcode)) return { m }
    throw new Error(`rcode ${m.rcode} from a name server of ${zone || 'the root'}`)
  }
  try {
    for (let hop = 0; hop < 15; hop++) {
      const few = servers.map(s => [Math.random() + (s.ip ? 0 : 1), s]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(x => x[1])
      const jobs = few.filter(s => s.ip || depth < 3).map(ask)
      // The next server is asked shortly after the first, and the first ones again if none replies.
      const { cut, m } = await stagger(Array.from({ length: Math.min(6, 3 * jobs.length) }, (_, i) => jobs[i % jobs.length]), 250)
      if (!cut) return m
      const ns = m.authority.filter(r => r.type === 'NS' && r.name === cut), hosts = [...new Set(ns.map(r => r.host))].slice(0, 13)
      servers = hosts.flatMap(host => {
        const glue = above(zone, host) ? m.additional.filter(r => r.type === 'A' && r.name === host && connectable(r.data)) : []
        return glue.length ? [...new Set(glue.map(r => r.data))].slice(0, 2).map(ip => ({ host, ip })) : [{ host }]
      }).slice(0, 13)
      zone = cut
      cuts.delete(zone)
      if (cuts.size >= 1000) cuts.delete(cuts.keys().find(z => z.includes('.')) ?? cuts.keys().next().value)
      cuts.set(zone, { servers, until: Date.now() + 1000 * Math.min(zone.includes('.') ? 600 : 86400, ns[0].ttl) })
    }
  } catch (e) {
    if (known === undefined || known === null || budget.left <= 0) throw e
    return authority(name, type, budget, depth, true)
  }
  throw new Error('too many referrals')
}

async function walk(name, type, budget, depth = 0) {
  const chain = []
  for (let at = name; ;) {
    const m = await authority(at, type, budget, depth), r = pick({ ...m, answers: m.answers.filter(x => x.name === at) }, at, type)
    if (!r.chain.length) return { ...r, chain }
    at = r.chain[0]
    if (chain.includes(at) || chain.length > 12) throw new Error('looping aliases')
    chain.push(at)
  }
}

// ---- Lookups ----

const byNumber = new Intl.Collator('en', { numeric: true }).compare
const data = r => r.records.map(x => x.data).sort(byNumber)

// One reading by the public resolver. If it gives no record, or is slow, the domain's own name servers are asked as well.
export async function quick(name, type) {
  const alone = async () => { const x = await recursive(name, type); if (!x.records.length) throw new Error('no record'); return x }
  const both = async () => { const r = await lookup(name, type); if (r.failed) throw new Error(r.failed); return { rcode: r.status === 'NXDOMAIN' ? 3 : 0, records: r.raw, chain: r.chain } }
  try { return await stagger([alone, both], 2500) } catch (e) { throw new SourceError(`the ${type} lookup of ${name} failed: ${e.message}`) }
}

// Waits for `p` for up to `ms` milliseconds; gives undefined if it is not there by then.
const within = (p, ms) => new Promise(done => { const timer = setTimeout(done, ms); p.then(v => { clearTimeout(timer); done(v) }) })

// Both sources together. Gives { failed, why } if the lookup itself fails, and throws if nobody could be reached.
export const lookup = shared(async (name, type) => {
  const errors = [], budget = { left: 60, until: Date.now() + 7000 }
  const noted = (who, p) => p.then(r => ({ who, ...r }), e => { errors.push(`${who}: ${e.message}`) })
  const publicly = noted(PUBLIC.who, recursive(name, type)), privately = noted(OWN, walk(name, type, budget))
  // Cloudflare checks DNSSEC, so its reply is waited for. If it has a record, the domain's own servers get up to
  // 4 seconds more to confirm it. If it has none, they get all their time.
  let theirs = await within(publicly, 7100)
  const own = await (theirs?.records.length ? within(privately, 4000) : privately)
  if (!own) theirs ??= await publicly
  budget.left = 0
  if (!theirs && !own) throw new SourceError(errors.join('; '))
  const usable = r => [0, 3].includes(r?.rcode)
  if (theirs && !usable(theirs)) {
    // Asked again without the DNSSEC check: an answer now means that the signatures are at fault.
    const unchecked = theirs.rcode === 2 ? await recursive(name, type, true).catch(() => null) : theirs
    if (usable(unchecked)) return { failed: 'SERVFAIL', why: 'its DNSSEC signatures do not verify, so checking resolvers refuse the answer' }
    // Without a reply to that the signatures may still be at fault, so the own servers alone do not settle it.
    if (!own || !unchecked) return { failed: FAILED[theirs.rcode] ?? `rcode ${theirs.rcode}`, why: 'neither the public resolver nor the name servers of the domain give a usable answer' }
  }

  const base = own ?? theirs, replies = [theirs, own].filter(usable), camp = replies.filter(r => r.rcode === base.rcode && r.records.length > 0 === base.records.length > 0)
  // Two readings of an SOA record a moment apart can differ in the serial number alone.
  const content = r => data(r).map(d => type === 'SOA' ? d.replace(/ \d+/, '') : d).join('\n').toLowerCase(), same = r => content(r) === content(base)
  // Rotating addresses differ from one resolver to the next, and each of them is right.
  const spread = ['A', 'AAAA'].includes(type), agree = spread ? camp : camp.filter(same), every = [...new Set(camp.flatMap(data))].sort(byNumber)
  return {
    status: base.rcode === 3 ? 'NXDOMAIN' : 'NOERROR', noName: replies.some(r => r.noName), records: spread ? every : data(base), raw: base.records, chain: base.chain, ttl: base.records[0]?.ttl ?? null,
    every, varies: !camp.every(same), dissent: camp.length < replies.length, alone: theirs && own ? null : base.who, withheld: own?.records.length > 0 && !!theirs && !camp.includes(theirs), by: agree.map(r => r.who)
  }
})

export const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`
export const short = s => s.length > 160 ? s.slice(0, 157) + '...' : s
// Records as they stand in a sentence: without the final dot of a host name, and only the first ones of a long list.
const bare = s => /^".*"$|^0 \.$|^\.$/.test(s) ? s : s.replace(/\.(?= |$)/g, '')
export const shown = a => a.length > 6 ? `${a.slice(0, 5).map(x => short(bare(x))).join(', ')} and ${a.length - 5} more` : list(a.map(x => short(bare(x))))

// ---- Expected values ----

// Quote marks are cut off by hand, because a pattern for the end of a long record can take very long.
export function unquoted(s) {
  let a = 0, b = s.length
  while (a < b && `"'\``.includes(s[a])) a++
  while (b > a && `"'\``.includes(s[b - 1])) b--
  return s.slice(a, b)
}
export const tight = s => s.replace(/\s+/g, ' ').replace(/ ?([=:;]) ?/g, '$1')
const plain = s => unquoted(s.toLowerCase()).replace(/"\s*"/g, '').replace(/\\(["\\])/g, '$1').replace(/["']/g, '').replace(/\s+/g, ' ').trim()
// Types whose value has several parts. A question may give them apart and in any order: "mx.example.com with preference 50".
const PARTED = ['MX', 'SRV', 'SOA', 'CAA']
// The words for the numbers of an MX or SRV record in the larger European languages.
const RANK = 'pr[eéä]f[eéè]r[eéê]n[cztsț]\\p{L}*|voorkeur\\p{L}*|предпочтени\\p{L}*|priorit\\p{L}*|priorid\\p{L}*|prioryt\\p{L}*|приоритет\\p{L}*'
const WEIGHT = 'weights?|gewicht\\p{L}*|poids|pesos?|wag[aięą]|vikt|vægt|vekt|вес(?:ом|а)?', PORT = 'port(?:s|en|a|o|u|em|om)?|puertos?|poort|порт(?:ом|а|у)?'
const word = w => `(?<![\\p{L}\\d._-])(?:${w})(?![\\p{L}\\d_-]|\\.[\\p{L}\\d])`
const LABELS = new RegExp(`${word(`${RANK}|${WEIGHT}|${PORT}|target`)}[:=]?`, 'giu')
const JOIN = `(?:[\\s:=*_\`"'(]|${word('is|are|be|was|should|must|of|set|to|at|with|the|its|value|number|equals?|ist|sein|hat|den|der|die|von|vom|auf|mit|wert|beträgt|gleich|nummer|est|de|du|la|le|à|a|valeur|égale|numéro|es|con|valor|el|número|igual|di|del|è|al|valore|il|pari|numero|é|da|do|o|em|van|met|waarde|op|är|er|med|på|av|wynosi|wartość|wartości|jest|равен|равна|равно|имеет|значение')}|[a-z0-9_-]+(?:\\.[a-z0-9_-]+)+\\.?){0,14}`
// The numbers a question states next to one of those words: "preference of mx.example.com is 50", "50 as the preference".
const NEAR = [RANK, WEIGHT, PORT].map(w => new RegExp(`${word(w)}${JOIN}(?<![\\p{L}\\d.-])(\\d{1,5})(?![\\p{L}\\d]|[.,]\\d)|(?<![\\p{L}\\d.,-])(\\d{1,5})\\s+(?:as|als|como|comme|come|som|jako|как)\\s+(?:\\p{L}{1,6}\\s+)?${word(w)}`, 'giu'))
// A stated number that the MX and SRV readings leave out, unless it is noted as belonging to something else.
function leftOut(f, q) {
  const read = f.lookups.filter(l => ['MX', 'SRV'].includes(typeOf(l.record_type, {}))), values = read.flatMap(l => l.expected).map(partsOf), given = new Set(values.flat().filter(w => /^\d+$/.test(w)).map(Number)), hosts = values.filter(v => v.some(w => /\D/.test(w))).length
  for (const near of read.some(l => typeOf(l.record_type, {}) === 'SRV') ? NEAR : NEAR.slice(0, read.length && 1)) {
    const stated = [...new Set([...q.matchAll(near)].map(m => Number(m[1] ?? m[2])))].filter(n => !f.not_covered.some(x => numberInText(n, x))), lost = stated.filter(n => !given.has(n))
    // More numbers than hosts can be a comparison with something else, so then one for each host is enough.
    if (lost.length && stated.length - lost.length < Math.min(stated.length, Math.max(1, hosts))) return lost[0]
  }
}
const partsOf = s => plain(s).replace(LABELS, ' ').split(/[\s,]+/).map(x => x.replace(/(?<=.)\.$/, '')).filter(Boolean)
// True if every part of a value is in the question, wherever it stands there.
export const inPieces = (value, q) => inText(value, q) || (parts => parts.length > 0 && parts.length <= 12 && parts.every(w => /^\d+$/.test(w) ? new RegExp(`(?<![\\d.])${w}(?![\\d]|\\.\\d)`).test(q) : inText(w, q)))(partsOf(value.replace(/[<>()";]/g, ' ')))

// The claims of one lookup in a single form, so that two ways of writing the same request come out equal.
function claimsOf(type, { expected, only, supposes, count, ttl }) {
  let values = [...new Set(expected.map(v => v.trim()).filter(Boolean))]
  // One host with its numbers listed separately is one record.
  if (['MX', 'SRV'].includes(type) && values.length > 1) {
    const parts = values.flatMap(partsOf)
    if (parts.filter(w => !/^\d+$/.test(w)).length === 1) values = [[...new Set(parts)].sort((a, b) => /\D/.test(a) - /\D/.test(b)).join(' ')]
  }
  if (values.length > 1) values = values.filter(v => !/^v=spf1$/i.test(v))
  const told = values.length > 0
  return { expected: values, only: only && told, supposes: count === 0 ? 'missing' : supposes, count: count === 0 || (only && told && count === values.length) ? null : count, ttl }
}
const sameForm = (type, v) => {
  if (PARTED.includes(type)) return [...new Set(partsOf(v))].sort().join(' ')
  const s = tight(plain(v))
  return type === 'AAAA' && net.isIPv6(s) ? shortV6(s) : type === 'TXT' ? s : s.replace(/\.$/, '')
}

function holds(type, record, value) {
  const want = plain(value), have = plain(record)
  if (type === 'AAAA') return have === (net.isIPv6(want) ? shortV6(want) : want)
  if (type === 'A') return have === want
  if (type === 'TXT') return have.includes(want)
  if (PARTED.includes(type)) {
    const parts = partsOf(record), wanted = partsOf(value), many = (a, w) => a.filter(x => x === w).length
    if (wanted.length && wanted.every(w => many(parts, w) >= many(wanted, w))) return true
    if (type === 'CAA' || type === 'SOA') return have.includes(want)
  }
  const whole = want.replace(/\.$/, ''), full = have.replace(/\.$/, ''), host = full.split(' ').at(-1)
  return whole === full || whole === host || (!/[. ]/.test(whole) && whole.length > 2 && host.includes(whole))
}
// What the question claims about the record, checked: null if it claims nothing, else whether the claim is right and why.
function verdict({ type, shownAs, expected, only, supposes, count, ttl }, r) {
  const n = r.records.length, gone = r.status === 'NXDOMAIN' || r.noName, wrong = [], right = []
  const say = (ok, yes, no) => (ok ? right : wrong).push(ok ? yes : no)
  if (expected.length) {
    const lacking = expected.filter(v => !r.every.some(x => holds(type, x, v))), quote = a => list(a.map(v => /[\s=]/.test(v) && !/^"/.test(v) ? `"${v}"` : v)), named = quote(expected), are = a => a.length > 1 ? 'are' : 'is'
    const near = !['TXT', 'CAA', 'SOA'].includes(type) && lacking.length === 1 && r.every.find(x => plain(x).replace(/\.$/, '').endsWith('.' + plain(lacking[0]).replace(/\.$/, '')))
    const there = `${named} ${are(expected)} in the ${type} records of ${shownAs}`, not = `${quote(lacking)} ${are(lacking)} not in the ${type} records of ${shownAs}${near ? ` (${near} lies under that name)` : ''}`
    if (supposes === 'missing') say(lacking.length === expected.length, not, there); else say(!lacking.length, there, not)
    // For CAA only the records that allow a certificate authority to issue count.
    const others = r.records.filter(x => (type !== 'CAA' || / issue(?:wild)? "[^;"]/.test(x)) && !expected.some(v => holds(type, x, v)))
    if (supposes !== 'missing' && !lacking.length && (only || others.length)) {
      const besides = `there ${others.length > 1 ? `are ${others.length} others` : 'is another'} (${shown(others)})`
      // Whether the others matter depends on the question, so the answer names them either way.
      if (only && others.length) wrong.push(`${besides} besides ${named}`); else right.push(others.length ? besides : 'there is no other')
    }
  } else if (supposes === 'exists') say(n > 0, '', '')
  else if (supposes === 'missing') say(!n, 'that is right', 'that is wrong')
  else if (supposes === 'no_such_name') say(gone, 'that is right', 'that is wrong')
  if (count !== null) say(n === count, `there ${n === 1 ? 'is' : 'are'} ${n}`, `there ${n === 1 ? 'is' : 'are'} ${n}, not ${count}`)
  if (ttl !== null && n) say(r.ttl === ttl, `the TTL is ${ttl}`, `the TTL is ${r.ttl}, not ${ttl} (resolvers count it down between refreshes)`)
  return wrong.length || right.length ? { yes: !wrong.length, named: expected.length > 0, why: list((wrong.length ? wrong : right).filter(Boolean)) } : null
}

function describe(ask, r) {
  const { shownAs, type } = ask, n = r.records.length, v = verdict(ask, r), end = r.chain.at(-1), alias = end ? `${shownAs} is an alias (CNAME) of ${end}` : ''
  const doubt = r.withheld ? ` ${PUBLIC.who} does not give it; ${OWN} do.` : r.dissent ? ` ${PUBLIC.who} did not agree, so a change may still be spreading.` : r.alone ? ` Only ${r.alone} gave an answer in time; ${r.alone === OWN ? PUBLIC.who : OWN} did not.` : ''
  const lead = v ? `${v.yes ? 'Yes' : 'No'}${v.why ? `, ${v.why}: ` : ', '}` : ''
  const named = x => ask.expected.some(e => holds(type, x, e))
  if (r.status === 'NXDOMAIN') return `${lead}${alias ? `${alias}, which does not exist (NXDOMAIN), so there is no ${type} record.` : `${shownAs} does not exist in public DNS (NXDOMAIN), so it has no ${type} record.`}${doubt}`
  if (!n) return `${lead}${shownAs} has no ${type} record; ${r.noName ? 'its name servers mark the name as nonexistent, although the DNS status is NOERROR' : 'the name itself exists (NOERROR)'}.${alias ? ` It is an alias (CNAME) of ${end}.` : ''}${doubt}`
  return [
    `${lead}${v?.named && v.why.includes(shownAs) ? 'it' : shownAs} has ${n === 1 ? `one ${type} record` : `${n} ${type} records`}: ${shown([...r.records.filter(named), ...r.records.filter(x => !named(x))])} (TTL ${r.ttl} seconds).`,
    alias && `${alias}.`,
    type === 'MX' && n === 1 && r.records[0] === '0 .' && 'That is a null MX: the domain accepts no mail.',
    r.varies && (['A', 'AAAA'].includes(type) ? 'Resolvers were given different addresses, which is normal for a load-balanced name.' : 'Resolvers do not all hold the same records, so a change may still be spreading; these are the ones most directly confirmed.'),
    doubt.trim(),
    r.wild && 'Any name at that level gets the same answer (a wildcard), so this does not show that this name was set up by itself.'
  ].filter(Boolean).join(' ')
}

// `wild` is true if a made-up name beside this one gets the same answer, so the records come from a wildcard.
async function withWildcard(name, type) {
  const parent = name.split('.').slice(1).join('.'), usable = parent.includes('.') && !name.startsWith('*') && !name.endsWith('.arpa')
  const probe = usable ? recursive(`x${randomInt(1e12).toString(36)}q.${parent}`, type).catch(() => null) : null, r = await lookup(name, type)
  if (r.failed || !r.records.length) return r
  const other = await Promise.race([probe, new Promise(done => setTimeout(done, 1500, null))])
  return { ...r, wild: !!other && data(other).some(d => r.every.includes(d)) }
}

// ---- Service ----

const COVERED = Object.keys(TYPES).join(', ')
// A lookup as asked for, made ready; `no` holds the reply if it cannot be made.
const typeOf = (record_type, host) => record_type?.toUpperCase().replace(/\s*(?:RESOURCE\s+)?RECORDS?$/, '').trim() || (host.ip ? 'PTR' : 'A')
export function prepare({ name: raw, record_type, ...claims }) {
  if (record_type?.length > LONGEST) return { no: invalid('The record type is too long to be one.', ['a valid record type']) }
  if (claims.expected?.length > 20 || claims.expected?.some(v => v.length > (/^txt/i.test(record_type ?? '') ? LONGEST_TEXT : LONGEST))) return { no: invalid('The value stated for the record is too long to check.', ['a shorter value']) }
  const host = hostName(raw)
  if (host.fault) return { no: invalid(host.fault, ['a valid domain name']) }
  const type = typeOf(record_type, host)
  if (!Object.hasOwn(TYPES, type)) return { no: OTHER_TYPES.test(type) ? unknown(`${type} records are not covered. Types covered: ${COVERED}.`, [`a source for ${type} records`]) : invalid(`"${record_type}" is not a DNS record type.`, ['a valid record type']) }
  if (host.ip && type !== 'PTR') return { no: invalid(`"${raw}" is an IP address; only a PTR lookup can be made for one.`, ['a domain name']) }
  const name = host.ip ? reverseName(host.ip) : host.name
  return { ...(claims.expected && claimsOf(type, claims)), name, type, given: host.ip ?? (name || '.'), shownAs: host.ip ?? (/[^\x00-\x7f]/.test(raw) ? `${raw.trim()} (${name})` : name || 'the root zone'), assumed: !record_type && !host.ip }
}

async function run({ topic, lookups, not_covered }) {
  if (topic === 'other') return invalid(`This service looks up DNS records (${COVERED}) of a domain name; the question is about something else.`)
  if (!lookups.length) return unknown('No domain name was given, so nothing can be looked up.', ['the domain name'])
  const done = await Promise.all(lookups.slice(0, 8).map(async l => {
    const ask = prepare(l)
    if (ask.no) return ask
    const r = await withWildcard(ask.name, ask.type)
    return r.failed ? { no: unknown(`The ${ask.type} lookup of ${ask.shownAs} failed (${r.failed}): ${r.why}. Whether a record exists cannot be said.`, ['a working DNS answer for this name']) } : { ask, r }
  }))
  // The fields describe the first lookup that worked; the answer covers all of them.
  const main = done.find(d => d.r)
  if (!main) return done[0].no
  const { ask, r } = main, parts = done.map(d => d.r ? describe(d.ask, d.r) : d.no.answer), left = done.filter(d => d.no).flatMap(d => d.no.missing)
  if (ask.assumed) parts.push('No record type was named, so A was used.')
  if (lookups.length > 8) { parts.push(`Only the first 8 of ${lookups.length} lookups were made.`); left.push('a second question for the other lookups') }
  if (not_covered.length) { parts.push(`Not covered by a DNS lookup: ${list(not_covered.slice(0, 8).map(short))}.`); left.push(...not_covered) }
  return answered(parts.join(' '),
    { has_record: r.records.length > 0, name: ask.given, record_type: ask.type, records: r.records, ttl: r.ttl, dns_status: r.status, confirmed_by: r.by.length, missing: left },
    new Date().toISOString(), `DNS lookup at ${list(r.by)}`)
}

const text = x => typeof x === 'number' ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
export function direct(b) {
  const name = text(b.name)
  return name && { topic: 'lookup', lookups: [{ name, record_type: text(b.record_type), expected: [], only: false, supposes: 'exists', count: null, ttl: null }], not_covered: [] }
}

export const fields = ['has_record', 'name', 'record_type', 'records', 'ttl', 'dns_status', 'confirmed_by']

const PREFIX = /^(?:_dmarc|_mta-sts|_smtp\._tls|[a-z0-9_.-]+\._domainkey)\./i
export const dns = {
  effort: 'low',
  schema: S.obj({ topic: S.one('lookup', 'other'), lookups: S.list(S.obj({ name: S.text, record_type: S.maybeText, expected: S.list(S.text), only: { type: 'boolean' }, supposes: S.one('exists', 'missing', 'no_such_name'), count: S.maybeNumber, ttl: S.maybeNumber })), not_covered: S.list(S.text) }),
  guide: `Service: looks up the DNS records of a domain name in public DNS.
- topic: "lookup" if the question asks which DNS records a name has, whether it has one, whether a name exists or resolves, what an address resolves back to, or whether a record holds a stated value, even if the name is missing or malformed or the question also asks for other things; "other" for anything else, such as registration dates, website content, general explanations or advice.
- lookups: one entry for each pair of name and record type asked about, in the order of the question. Empty if no name is given. Do not add entries for names or types that are only mentioned.
  - name: the domain name, host name or IP address to look up, exactly as written, malformed ones included. For an SPF record use the domain itself. For a DMARC record put "_dmarc." before the domain. For a DKIM key with a stated selector write selector._domainkey.domain. For a service record written in words, such as SIP over TCP, write _sip._tcp.domain.
  - record_type: A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV or PTR; another type as written. IPv4 address: A. IPv6 address: AAAA. Alias: CNAME. Mail servers: MX. Name servers: NS. SPF, DKIM, DMARC and verification strings: TXT. Which certificate authorities may issue: CAA. Serial number, zone contact or primary name server: SOA. Reverse lookup of an address: PTR. If the question only asks whether a name resolves or exists, null.
  - expected: each value the question states or supposes for the record (an address, a host with or without its priority, a text, a provider's name), exactly as written, right or wrong. For the presence of an SPF record "v=spf1"; of a DMARC record "v=DMARC1". Every number the question states for an MX or SRV record (preference, priority, weight, port) belongs in the same value as its host, wherever it stands in the question and in whatever order, right or wrong: "Is post.sample.net a mail server of sample.net? I believe its preference is 35" gives "35 post.sample.net"; "Does _xmpp._tcp.sample.net lead to chat.sample.net, on port 5222, with weight 7 and priority 3?" gives "3 7 5222 chat.sample.net". A number stated without a host is a value by itself. Empty if the question states no value.
  - only: true if the question asks whether there is no other record besides the expected values ("the only A record", "may only X issue certificates", "nothing but"). False if it asks whether a record reads exactly as stated ("is it exactly X", "is it X"), which says nothing of other records.
  - supposes: "exists" if the question asks what the records are, whether there is such a record, whether the name exists or resolves, or whether a stated value is there; "missing" if it states or asks to confirm that there is no such record or that the stated value is not there; "no_such_name" if it states or asks to confirm that the name does not exist (NXDOMAIN).
  - count: the number of records the question states ("has 5 MX records"), else null.
  - ttl: the TTL in seconds the question states, else null.
- not_covered: each separate thing the question also asks for that is not a DNS record, such as registration dates, uptime or an opinion, in a few of its own words. Usually empty.`,
  check: (f, q) => {
    if (f.lookups.length > 50 || f.lookups.flatMap(l => l.expected).length > 50 || f.lookups.some(l => prepare(l).no?.answer.includes('too long'))) return 'a field is too long'
    for (const { name, record_type, expected, count, ttl } of f.lookups) {
      const plainName = name.replace(/\.$/, ''), v4 = name.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\.in-addr\.arpa\.?$/i)
      if (!(v4 && inText(v4.slice(1).reverse().join('.'), q)) && !inText(plainName, q) && !inText(plainName.replace(PREFIX, ''), q) && !inText(plainName.replace(/^(?:_[a-z0-9-]+\.)+/i, ''), q)) return `"${name}" is not in the question`
      if (record_type !== null && !Object.hasOwn(TYPES, typeOf(record_type, {})) && !inText(record_type, q)) return `type ${record_type} is not in the question`
      const v = expected.find(x => !/^v=(?:spf1|dmarc1)$/i.test(x) && !(PARTED.includes(typeOf(record_type, {})) ? inPieces(x, q) : inText(x.replace(/\.$/, ''), q) || (typeOf(record_type, {}) === 'TXT' && /^[a-z]+=\S/i.test(x) && inText(x.replace(/^[a-z]+=/i, ''), q)))); if (v) return `"${v}" is not in the question`
      // A small count may be a word in any language, and a TTL may be given in minutes, hours or days.
      const n = [ttl, count <= 12 ? null : count].find(x => x !== null && ![1, 60, 3600, 86400].some(u => x % u === 0 && numberInText(x / u, q)) && !(x === ttl && [60, 3600, 86400].includes(x))); if (n !== undefined) return `${n} is not in the question`
    }
    const lost = leftOut(f, q)
    return lost === undefined ? null : `the question states ${lost} for a record, and expected leaves it out`
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [...new Set(f.lookups.map(l => {
    const h = hostName(l.name), type = typeOf(l.record_type, h), name = h.ip ? reverseName(h.ip) : h.name ?? l.name, c = claimsOf(type, l)
    // At a _dmarc name the record is a DMARC record whether or not the reading says so.
    // "Exactly X" can be read with `only` or without. The answer names any other record in both cases, so that is no disagreement.
    const values = c.expected.map(v => sameForm(type, v)).filter(v => !(name.startsWith('_dmarc.') && v === 'v=dmarc1'))
    return JSON.stringify([name, type, values.sort(), c.supposes, c.expected.length && c.count === c.expected.length ? null : c.count, c.ttl])
  }))].sort()),
  run
}
