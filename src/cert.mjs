import tls from 'node:tls'
import http from 'node:http'
import { BlockList, isIP } from 'node:net'
import { Resolver } from 'node:dns/promises'
import { X509Certificate, createHash, verify } from 'node:crypto'
import { memo, invalid, unknown, answered } from './lib.mjs'
import { S, inText, numberInText } from './reader.mjs'

const HOUR = 3600000, DAY = 86400000, LONGEST = 300
const sleep = ms => new Promise(r => setTimeout(r, ms))

// The host comes from a stranger, so only globally routed addresses are ever connected to.
const blocked = new BlockList(), global6 = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(net, bits, 'ipv4')
// Outside 2000::/3 lie loopback, link-local, private, multicast, IPv4-mapped and NAT64 addresses; Teredo, 6to4 and documentation ranges lie inside it.
global6.addSubnet('2000::', 3, 'ipv6')
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) blocked.addSubnet(net, bits, 'ipv6')
export const isPublic = ip => isIP(ip) === 4 ? !blocked.check(ip, 'ipv4') : isIP(ip) === 6 && global6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6')

// What a promise gives, or `otherwise` once the time is up.
const within = (ms, promise, otherwise) => { let timer; return Promise.race([promise, new Promise(r => { timer = setTimeout(r, Math.max(0, ms), otherwise) })]).finally(() => clearTimeout(timer)) }

// Name lookup, address rule, trusted roots, clock and the time in milliseconds for one question, replaced in the offline tests.
export const io = {
  lookup: (host, family) => { const r = new Resolver({ timeout: 2500, tries: 2 }); return family === 4 ? r.resolve4(host) : r.resolve6(host) },
  isPublic,
  roots: tls.rootCertificates,
  now: () => Date.now(),
  limit: 45000
}

// The public addresses of a name. IPv6 is waited for only if there is no usable IPv4 address. The caller connects to these, never to the name, so a second lookup cannot change them.
async function addresses(host) {
  const six = io.lookup(host, 6).then(value => ({ value }), e => ({ value: [], code: e.code })), four = await io.lookup(host, 4).then(value => ({ value }), e => ({ value: [], code: e.code }))
  const open = four.value.filter(io.isPublic), more = async () => (await six).value.filter(io.isPublic)
  if (open.length) return { all: four.value, open, more }
  const { value, code } = await six, codes = [four.code, code]
  return { all: [...four.value, ...value], open: value.filter(io.isPublic), more: async () => [], absent: codes.includes('ENOTFOUND'), failed: codes.some(c => c && c !== 'ENOTFOUND' && c !== 'ENODATA') }
}

// The host name and port in what was sent: a name, name:port or a URL. A string is the reason for refusal.
export function hostOf(written, port) {
  if (written.length > LONGEST) return `The host name is longer than ${LONGEST} characters.`
  const text = written.trim(), url = /^[a-z][a-z0-9+.-]*:\/\//i.test(text)
  if (!url && /[@\s*]/.test(text)) return `"${text}" is not a single host name.`
  let u
  try { u = new URL(url ? text.replace(/^[a-z][a-z0-9+.-]*:/i, 'https:') : `https://${text}`) } catch { return `"${text}" is not a valid host name.` }
  const host = u.hostname.replace(/\.$/, ''), given = port ?? (u.port ? Number(u.port) : 443)
  if (isIP(host.replace(/^\[|\]$/g, ''))) return `"${text}" is an IP address; this service checks the certificate of a host name.`
  if (/(^|\.)(localhost|local|internal)$/.test(host)) return `"${host}" is a name for a private network, which this service does not connect to.`
  if (host.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]*[a-z][a-z0-9-]*$/.test(host)) return `"${text}" is not a valid public host name.`
  if (!Number.isInteger(given) || given < 1 || given > 65535) return `${given} is not a valid port number.`
  return { host, port: given }
}

// Some old servers speak only TLS 1.0 or 1.1. Their certificate can still be read, so a failed handshake is tried once more with the old versions allowed.
const context = memo(kind => Promise.resolve(tls.createSecureContext({ ca: io.roots, ...(kind === 'old' && { minVersion: 'TLSv1', ciphers: 'DEFAULT@SECLEVEL=0' }) })))
// Some servers send a certificate twice.
const chainOf = s => { const chain = []; for (let c = s.getPeerX509Certificate(), n = 0; c && n < 12; c = c.issuerCertificate, n++) if (!chain.some(x => x.fingerprint256 === c.fingerprint256)) chain.push(c); return chain }

async function handshake(address, port, servername, kind, until) {
  const secureContext = await context(kind)
  return new Promise((resolve, reject) => {
    let connected = false, early = null, protocol = null, staple = null
    const s = tls.connect({ host: address, port, servername, secureContext, rejectUnauthorized: false, requestOCSP: true })
    const end = (settle, value) => { clearTimeout(timer); s.destroy(); settle(value) }
    const fail = e => early?.length ? end(resolve, { chain: early, staple, error: 'UNFINISHED', protocol }) : end(reject, Object.assign(e, { connected }))
    const timer = setTimeout(() => fail(Object.assign(new Error(connected ? 'the server did not finish the TLS handshake in time' : 'the connection timed out'), { code: 'ETIMEDOUT' })), Math.min(10000, until - Date.now()))
    s.on('connect', () => { connected = true })
    // Some versions of Node.js give the certificates only on the first call for a connection, so they are read once and kept.
    const read = () => { if (!early?.length) early = chainOf(s); return early }
    // Comes once the server has sent its certificate, before a server that wants a client certificate hangs up.
    // The protocol is read here too: Node.js 24 crashes if a socket that has failed is asked for it.
    s.on('OCSPResponse', b => { staple = b?.length ? b : null; read(); protocol = s.getProtocol() })
    s.on('secureConnect', () => end(resolve, { chain: read(), staple, error: s.authorizationError?.code ?? s.authorizationError ?? null, protocol: s.getProtocol() }))
    s.on('error', fail)
    s.on('close', () => fail(new Error('the server closed the connection')))
  })
}

async function connect(open, port, servername, until) {
  let last = Object.assign(new Error('the connection timed out'), { code: 'ETIMEDOUT' })
  // A single address gets a second chance.
  for (const address of open.length === 1 ? [open[0], open[0]] : open.slice(0, 3)) for (const kind of ['new', 'old']) {
    if (Date.now() >= until) throw last
    try {
      const r = await handshake(address, port, servername, kind, until)
      if (r.chain.length) return { ...r, address, kind }
      last = new Error('the server sent no certificate')
    } catch (e) {
      last = e
      if (!e.connected || e.code === 'ETIMEDOUT') break
      await sleep(300)
    }
  }
  throw last
}

// One element of DER, the encoding of certificates, revocation lists and OCSP responses.
function der(b, i = 0) {
  let len = b[i + 1], at = i + 2
  if (len & 0x80) { const n = len & 0x7f; len = b.readUIntBE(at, n); at += n }
  if (!(at + len <= b.length)) throw new Error('damaged DER')
  return { tag: b[i], body: b.subarray(at, at + len), raw: b.subarray(i, at + len), end: at + len }
}
function* each(b) { for (let i = 0; i < b.length;) { const e = der(b, i); yield e; i = e.end } }
const kids = b => { const out = []; for (const e of each(b)) { if (out.push(e) > 1000) throw new Error('damaged DER') } return out }
// The web addresses in an extension, however deep it nests them.
const links = (b, depth = 0) => depth > 8 ? [] : kids(b).flatMap(e => e.tag === 0x86 ? [e.body.toString('latin1')] : e.tag & 0x20 ? links(e.body, depth + 1) : [])
const wrap = (tag, ...parts) => { const body = Buffer.concat(parts), n = body.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), body]) }
const timeOf = e => { const t = e.body.toString('latin1'), s = e.tag === 0x17 ? (Number(t.slice(0, 2)) < 50 ? '20' : '19') + t : t; return Date.parse(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}Z`) }
const HASH = { '2a864886f70d01010b': 'sha256', '2a864886f70d01010c': 'sha384', '2a864886f70d01010d': 'sha512', '2a8648ce3d040302': 'sha256', '2a8648ce3d040303': 'sha384', '2a8648ce3d040304': 'sha512' }
const WEAK = new Set(['2a864886f70d010104', '2a864886f70d010105', '2a8648ce3d0401'])
const algorithm = e => kids(e.body)[0].body.toString('hex')
const signedBy = (data, alg, bits, key) => { const hash = HASH[algorithm(alg)]; return !!hash && verify(hash, data.raw, key, bits.body.subarray(1)) }

function parts(cert) {
  const [tbs, alg] = kids(der(cert.raw).body), t = kids(tbs.body), i = t[0].tag === 0xa0 ? 1 : 0
  const list = t.find(e => e.tag === 0xa3), extensions = list ? kids(der(list.body).body).map(e => { const k = kids(e.body); return [k[0].body.toString('hex'), k.at(-1).body] }) : []
  return { serial: t[i].body, issuer: t[i + 2].raw, subject: t[i + 4].raw, key: kids(t[i + 5].body)[1].body.subarray(1), weak: WEAK.has(algorithm(alg)), extension: id => extensions.find(([oid]) => oid === id)?.[1] }
}
const inDates = (cert, now) => Date.parse(cert.validFrom) <= now && now <= Date.parse(cert.validTo)

// The certificates from the server's own up to a trusted root, or null. OpenSSL names only one fault, so this tells an expired certificate of a known issuer from one of an unknown issuer.
// Each certificate is looked at once, so issuers that issue each other cannot send the search in circles.
function path(leaf, pool, now) {
  const roots = trusted(), seen = new Set([leaf]), lines = [[leaf]]
  for (const line of lines) {
    const cert = line.at(-1), issues = c => c.ca && inDates(c, now) && cert.checkIssued(c) && cert.verify(c.publicKey)
    const root = roots.find(issues)
    if (root) return [...line, root]
    if (line.length < 8) for (const c of pool.slice(0, 16)) if (!seen.has(c) && issues(c)) { seen.add(c); lines.push([...line, c]) }
  }
  return null
}
let parsed = { from: null, list: [] }
const trusted = () => { if (parsed.from !== io.roots) parsed = { from: io.roots, list: io.roots.map(p => new X509Certificate(p)) }; return parsed.list }

// Addresses inside a certificate were chosen by whoever made it, so they pass the same address rule. No redirects.
async function download(address, { body, type, limit, timeout }) {
  const u = new URL(address)
  if (u.protocol !== 'http:' || (u.port && u.port !== '80') || typeof hostOf(u.hostname) === 'string') throw new Error('address not allowed')
  const { open } = await addresses(u.hostname)
  if (!open.length) throw new Error('no public address')
  return new Promise((resolve, reject) => {
    const req = http.request({ host: open[0], port: 80, path: u.pathname + u.search, method: body ? 'POST' : 'GET', headers: { host: u.host, 'user-agent': 'pilot-miner/0.1', ...(body && { 'content-type': type, 'content-length': body.length }) }, signal: AbortSignal.timeout(timeout) }, res => {
      const stop = why => { reject(new Error(why)); req.destroy() }
      res.on('error', reject)
      if (res.statusCode !== 200) return stop(`HTTP ${res.statusCode}`)
      const chunks = []
      let size = 0
      res.on('data', c => { size += c.length; if (size > limit) stop('too large'); else chunks.push(c) })
      res.on('end', () => resolve(Buffer.concat(chunks)))
    })
    req.on('error', reject); req.end(body)
  })
}
const issuerFile = memo(url => download(url, { limit: 100000, timeout: 8000 }).then(b => new X509Certificate(b)), 200, DAY)
// Only a list its issuer has signed is remembered, so that a damaged or cut off one is fetched anew. The key holds the address and the issuer.
const listFile = memo(async key => {
  const [url, issuer] = JSON.parse(key), list = await download(url, { limit: 12000000, timeout: 15000 })
  if (!signedList(list, new X509Certificate(issuer))) throw new Error('a damaged list')
  return list
}, 10, HOUR)
const urls = (cert, kind) => [...(cert.infoAccess ?? '').matchAll(new RegExp(`${kind} - URI:"?(http:[^\\s"]+)`, 'g'))].map(m => m[1])

// Fetches the missing issuers the certificates point to, as most browsers do.
async function repaired(leaf, sent, now) {
  const pool = [...sent]
  for (let c = sent.at(-1), n = 0; n < 3; n++) {
    const url = urls(c, 'CA Issuers')[0]
    if (!url) return null
    try { c = await issuerFile(url) } catch { return 'unreachable' }
    pool.push(c)
    const line = path(leaf, pool, now)
    if (line) return line
  }
  return null
}

// What a signed OCSP response says about the certificate: good, revoked, or null if it does not prove either.
export function ocspSays(reply, leaf, issuer, now) {
  const [state, wrapped] = kids(der(reply).body)
  if (state.body[0] !== 0) return null
  const [data, alg, bits, extra] = kids(der(kids(der(wrapped.body).body)[1].body).body)
  const signers = [issuer, ...(extra ? kids(der(extra.body).body).map(e => new X509Certificate(e.raw)).filter(c => c.keyUsage?.includes('1.3.6.1.5.5.7.3.9') && inDates(c, now) && c.verify(issuer.publicKey)) : [])]
  if (!signers.some(c => signedBy(data, alg, bits, c.publicKey))) return null
  const own = parts(leaf), above = parts(issuer), sha1 = b => createHash('sha1').update(b).digest()
  for (const single of kids(kids(data.body).find(e => e.tag === 0x30).body)) {
    const [id, status, from, ...rest] = kids(single.body), [, name, key, serial] = kids(id.body)
    if (!serial.body.equals(own.serial) || !name.body.equals(sha1(above.subject)) || !key.body.equals(sha1(above.key))) continue
    const until = rest.find(e => e.tag === 0xa0)
    if (timeOf(from) > now + 300000 || !until || timeOf(der(until.body)) < now) return null
    return status.tag === 0x80 ? 'good' : status.tag === 0xa1 ? 'revoked' : null
  }
  return null
}

function ocspRequest(leaf, issuer) {
  const sha1 = b => createHash('sha1').update(b).digest(), above = parts(issuer)
  const id = wrap(0x30, wrap(0x30, Buffer.from('06052b0e03021a0500', 'hex')), wrap(4, sha1(above.subject)), wrap(4, sha1(above.key)), wrap(2, parts(leaf).serial))
  return wrap(0x30, wrap(0x30, wrap(0x30, wrap(0x30, id))))
}

const signedList = (list, issuer) => { const [data, alg, bits] = kids(der(list).body); return signedBy(data, alg, bits, issuer.publicKey) }
// What a signed revocation list says about the certificate, or null if the list is not the right one, not signed by the issuer or out of date.
export function crlSays(list, url, leaf, issuer, now) {
  const t = kids(kids(der(list).body)[0].body), i = t[0].tag === 2 ? 1 : 0, own = parts(leaf)
  if (!t[i + 1].raw.equals(own.issuer) || !signedList(list, issuer)) return null
  const [from, until] = [t[i + 2], t[i + 3]]
  if (timeOf(from) > now + 300000 || ![0x17, 0x18].includes(until?.tag) || timeOf(until) < now) return null
  // An issuer may split its list; a part is right only if it names the address in the certificate.
  const more = t.find(e => e.tag === 0xa0), part = more && kids(der(more.body).body).map(e => kids(e.body)).find(k => k[0].body.toString('hex') === '551d1c')?.at(-1).body
  if (part && links(part).length && !links(part).includes(url)) return null
  const entries = t.slice(i + 4).find(e => e.tag === 0x30)
  if (entries) for (const e of each(entries.body)) if (der(e.body).body.equals(own.serial)) return 'revoked'
  return 'good'
}

// A revoked certificate that passes for a good one is the worst mistake here, so a slow issuer gets up to 20 seconds, less if little time is left; a list still on its way is kept for the next question.
async function revocation(leaf, issuer, staple, now) {
  const attempt = async (how, get) => { try { const says = await get(); return says && { says, how } } catch { return null } }
  const stapled = staple && await attempt('the OCSP response the server sent along', () => ocspSays(staple, leaf, issuer, now))
  if (stapled) return stapled
  const responder = urls(leaf, 'OCSP')[0]
  const online = responder && await attempt("the issuer's OCSP service", async () => ocspSays(await download(responder, { body: ocspRequest(leaf, issuer), type: 'application/ocsp-request', limit: 100000, timeout: 5000 }), leaf, issuer, now))
  if (online) return online
  const points = (list => list ? links(list).filter(u => u.startsWith('http://')) : [])(parts(leaf).extension('551d1f'))
  // Each list gets a second try.
  for (const url of [...points.slice(0, 2), ...points.slice(0, 2)]) { const r = await attempt("the issuer's revocation list", async () => crlSays(await listFile(JSON.stringify([url, issuer.toString()])), url, leaf, issuer, now)); if (r) return r }
  return null
}

// Node.js escapes commas and other marks in names.
const plain = s => s?.slice(0, 400).replace(/\\(.)/g, '$1')
const one = name => plain(name)?.split('\n').join(', ') || null

const day = t => new Date(t).toISOString().slice(0, 10)
const DATE = /^(\d{4}(-\d\d(-\d\d)?)?|\d\d)$/
// Whether a date fits one written as YYYY, YYYY-MM, YYYY-MM-DD or a month alone as MM.
function dateFits(t, value, compare) {
  const d = day(t)
  if (value.length === 2) return d.slice(5, 7) === value
  const own = d.slice(0, value.length)
  return { is: own === value, before: own < value, by: own <= value, after: own > value, from: own >= value }[compare]
}

// Many issuers count a certificate as due for renewal from 30 days before its end.
const SOON = 30
// Whether an issuer goes by the name in the question: part of its name, its initials, or its name with something added.
function issuedBy(value, { leaf, org, cn }) {
  const v = flat(value), own = [org, cn].filter(Boolean), firm = org && flat(org.replace(/,? (?:inc|llc|ltd|limited|corporation|corp)\b\.?/gi, ''))
  return own.some(n => flat(n) === v || n.split(/[^\p{L}\p{N}]+/u).map(w => w[0] ?? '').join('').toLowerCase() === v) || v.length > 2 && flat(leaf.issuer).includes(v) || firm?.length > 3 && v.startsWith(firm)
}

// The general state of a certificate is always reported in full, so readings that name different parts of it mean the same question.
// The same goes for the issuer and the dates if no name or date is stated: then nothing is claimed about them.
const GENERAL = new Set(['valid', 'expired', 'trusted', 'name_matches', 'revoked', 'issuer', 'valid_from', 'valid_to']), SILENT = new Set(['valid', 'issuer', 'valid_from', 'valid_to']), general = c => GENERAL.has(c.about) && c.value === null
// Which parts each reading of a question named, kept from `check` until the answer: a yes or no may rest on them only if the readings agree.
const pending = new Map(), named = new WeakMap()
function remember(f, question) {
  const parts = pending.get(question) ?? new Set()
  parts.add([...new Set(f.claims.filter(c => general(c) && !SILENT.has(c.about)).map(c => c.about))].sort().join(' '))
  pending.set(question, parts); named.set(f, { question, parts })
  if (pending.size > 200) pending.delete(pending.keys().next().value)
}

// One sentence, starting with yes or no, for each thing the question asks to have confirmed.
function reply({ about, value, compare }, c) {
  const say = (ok, yes, no) => ok ? `Yes, ${yes}.` : `No, ${no}.`, left = c.expired ? `it expired ${-c.days_left} days ago` : `${c.days_left} days are left`
  // No yes or no here: "the dates are fine" and "it has expired" are read as the same claim.
  if (about === 'expired') return c.expired ? `It expired on ${day(c.to)}.` : `It has not expired; it runs until ${day(c.to)}.`
  if (about === 'self_signed') return say(c.self_signed, 'it is self-signed', `it is not self-signed; ${c.by} issued it`)
  if (about === 'trusted') return c.chain_trusted && !c.valid ? 'Its chain leads to a trusted root, but the certificate is not valid.' : say(c.chain_trusted, 'its chain leads to a trusted root', 'its chain is not trusted')
  if (about === 'name_matches') return say(c.hostname_matches, `it covers ${c.host}`, `it does not cover ${c.host}`)
  if (about === 'revoked') return c.revocation === 'not_checked' ? 'Whether it has been revoked could not be checked.' : c.revocation === 'revoked' ? 'It has been revoked.' : 'It has not been revoked.'
  if (about === 'issuer' && value) return say(issuedBy(value, c), `${c.by} issued it`, `${c.by} issued it, not ${value}`)
  if (about === 'days_left' && value) { const n = Number(value), exact = (c.to - c.now) / DAY, ok = { is: c.days_left === n, before: exact < n, by: exact <= n, after: exact > n, from: exact >= n }[compare]; return say(ok, left, left) }
  if (about === 'days_left') return c.expired ? `It has already expired: ${left}.` : `${c.days_left <= SOON ? 'Yes' : 'No'}, ${left}; ${SOON} days or fewer count as soon here.`
  if ((about === 'valid_to' || about === 'valid_from') && DATE.test(value ?? '')) {
    const t = about === 'valid_to' ? c.to : c.from, fact = about === 'valid_to' ? `it ${c.expired ? 'expired' : 'expires'} on ${day(t)}` : `it is valid from ${day(t)}`
    return say(dateFits(t, value, compare), fact, fact)
  }
  return ''
}
const flat = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

async function check(host, at, claims, agreed, until) {
  const place = at === 443 ? host : `${host}:${at}`, { all, open, more, absent, failed } = await within((until - Date.now()) / 3, addresses(host), { all: [], open: [], failed: true })
  if (!open.length) {
    if (all.length) return unknown(`${host} points only to a private or reserved address, which this service does not connect to, so its certificate was not checked.`, [`a public address for ${host}`])
    if (absent) return unknown(`${host} does not exist in DNS, so there is no certificate to check.`, ['a host name that exists'])
    return failed ? unknown(`The address of ${host} could not be looked up just now, so its certificate was not checked.`, ['a working DNS lookup']) : unknown(`${host} has no address in DNS, so there is no server whose certificate could be checked.`, [`an address for ${host}`])
  }
  // A third of the time is kept for the issuer; IPv6 gets what IPv4 leaves.
  const last = until - io.limit / 3
  let r
  try { r = await connect(open, at, host, Math.min(last, Date.now() + 20000)).catch(async e => { const six = await within(last - Date.now(), more(), []); if (!six.length) throw e; return connect(six, at, host, last).catch(() => { throw e }) }) } catch (e) {
    const only6 = open.every(a => isIP(a) === 6) && !e.connected
    return unknown(`No certificate could be read from ${place}: ${only6 ? 'it has only IPv6 addresses and none could be reached from here' : e.code === 'ECONNREFUSED' ? 'the server refused the connection' : e.code === 'ETIMEDOUT' || !e.code ? e.message : e.code === 'ECONNRESET' ? 'the server broke off the connection' : /^E[A-Z]+$/.test(e.code) ? `the server could not be reached (${e.code})` : 'the server and this service could not agree on a TLS connection'}.`, [`a TLS server that answers at ${place}`])
  }

  // The certificate is a stranger's, and one that breaks the rules of its format can make any step fail.
  try { return await assess(host, at, claims, agreed, place, r, until) } catch (e) {
    console.error('cert', host, e.message)
    return unknown(`The certificate of ${place} is damaged or of an unknown kind, so it could not be judged.`, ['a certificate that can be read'])
  }
}

async function assess(host, at, claims, agreed, place, r, until) {
  const now = io.now(), { chain, error, protocol } = r, leaf = chain[0], sent = chain.filter(c => !trusted().some(t => t.fingerprint256 === c.fingerprint256))
  const from = Date.parse(leaf.validFrom), to = Date.parse(leaf.validTo), days_left = Math.trunc((to - now) / DAY) + 0
  const hostname_matches = leaf.checkHost(host, { subject: 'never', partialWildcards: false }) !== undefined
  // checkIssued would miss one whose key may not sign certificates.
  const { subject, issuer } = parts(leaf), own = subject.equals(issuer) && leaf.verify(leaf.publicKey)
  // OpenSSL's verdict decides; the walk settles only what it leaves open: a leaf outside its dates, or a handshake the server broke off.
  const unsettled = ['CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'UNFINISHED'].includes(error), weak = sent.some(c => parts(c).weak)
  const passed = error === null || error === 'ERR_TLS_CERT_ALTNAME_INVALID', line = path(leaf, sent, now)
  const chain_trusted = !weak && (passed || (unsettled && !!line))
  const mended = !chain_trusted && !weak && !own && !line ? await within(until - Date.now(), repaired(leaf, sent, now), 'unreachable') : null, unreachable = mended === 'unreachable', fetched = !unreachable && mended
  const dated = from <= now && now <= to
  const checked = chain_trusted && dated && line ? await within(Math.min(20000, until - Date.now()), revocation(leaf, line[1], r.staple, now), null) : null
  const revoked = checked?.says === 'revoked'

  const names = (leaf.subjectAltName ?? '').split(', ').map(n => n.replace(/^DNS:/, '').slice(0, 255))
  const faults = [
    revoked && ['revoked', `its issuer has revoked it, according to ${checked.how}`],
    own && !chain_trusted && ['self_signed', 'it is self-signed, not issued by a trusted authority'],
    now > to && ['expired', `it expired on ${day(to)}, ${-days_left} days ago`],
    now < from && ['not_yet_valid', `it is not valid before ${day(from)}`],
    !chain_trusted && !own && !fetched && ['untrusted_chain', weak ? 'its chain is signed with an outdated algorithm that browsers refuse' : error === 'CERT_HAS_EXPIRED' && dated ? 'a certificate above it in the chain has expired' : `its chain does not lead to a trusted root${unreachable ? '; its issuer could not be asked for a certificate the server may have left out' : ''}`],
    !chain_trusted && fetched && ['incomplete_chain', 'the server leaves out an intermediate certificate; most browsers fetch it themselves and open the site, but other clients refuse the connection'],
    !hostname_matches && ['name_mismatch', `it is not issued for ${host}${names[0] ? ` but for ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` : ''}`]
  ].filter(Boolean)
  const org = plain(leaf.issuer?.match(/^O=(.*)$/m)?.[1]), cn = plain(leaf.issuer?.match(/^CN=(.*)$/m)?.[1]), by = org && cn && org !== cn ? `${org} (${cn})` : cn ?? org ?? 'an unnamed issuer'
  const valid = !faults.length, found = { host, leaf, org, cn, by, from, to, now, valid, days_left, expired: now > to, self_signed: own, chain_trusted, hostname_matches, revocation: checked?.says ?? 'not_checked' }
  const replies = claims.filter(c => agreed || !general(c)).map(c => reply(c, found)).filter(Boolean), first = agreed && replies.length && !claims.some(c => c.about === 'valid')
  const sound = [dated && 'its dates', hostname_matches && 'the name', chain_trusted && 'its chain'].filter(Boolean).join(' and ')
  const facts = valid
    ? `the certificate of ${place} is valid: ${by} issued it, its chain is trusted, the name matches and it runs from ${day(from)} to ${day(to)} (${days_left} days left).${checked ? ` It is not revoked, according to ${checked.how}.` : ' Whether it has been revoked could not be checked.'}`
    : `the certificate of ${place} is not valid: ${faults.map(f => f[1]).join('; also, ')}. ${own ? '' : `${by} issued it. `}Its dates are ${day(from)} to ${day(to)}.${sound ? ` In order: ${sound}.` : ''}${revoked ? '' : checked ? ` It is not revoked, according to ${checked.how}.` : ' Whether it has been revoked was not checked.'}`
  const verdict = !agreed ? [facts.replace(/^t/, 'T'), ...replies].join(' ') : first ? [...replies, facts.replace(/^t/, 'T')].join(' ') : [`${valid ? 'Yes' : 'No'}, ${facts}`, ...replies].join(' ')
  const old = protocol === 'TLSv1' || protocol === 'TLSv1.1' ? ` The server offers only ${protocol}, which current browsers refuse whatever the certificate.` : ''
  return answered(verdict + old, {
    certificate_valid: valid, host, port: at, subject: one(leaf.subject) ?? names[0] ?? null, issuer: one(leaf.issuer), valid_from: new Date(from).toISOString(), valid_to: new Date(to).toISOString(), days_left,
    hostname_matches, chain_trusted, revocation: found.revocation, reason: faults[0]?.[0] ?? 'ok', protocol
  }, new Date(now).toISOString(), `TLS connection to ${host} port ${at} at ${r.address}, judged against the Mozilla root list in Node.js ${process.versions.node}`)
}

async function run(f) {
  const { topic, hosts, port, claims, more, note } = f, readings = named.get(f), agreed = !(readings?.parts.size > 1)
  pending.delete(readings?.question)
  if (topic === 'other') return invalid('This service checks whether the TLS certificate a host presents now is valid and trusted; the question is about something else.')
  if (!hosts.length) return unknown('No host name was given, so there is no certificate to check.', ['the host name'])
  const targets = [...new Map(hosts.map(h => { const t = hostOf(h, port ?? undefined); return [typeof t === 'string' ? t : `${t.host}:${t.port}`, t] })).values()]
  if (targets.length > 5) return unknown(`The question names ${targets.length} hosts; up to five can be checked at a time.`, ['five host names or fewer'])
  const until = Date.now() + io.limit, each = await Promise.all(targets.map(t => typeof t === 'string' ? invalid(t, ['a public host name']) : check(t.host, t.port, claims, agreed, until)))
  const rest = (more ? ' The rest of the question is outside this service, which only reads the certificate a host presents now.' : '') + (note ?? '')
  const best = each.find(r => r.status === 'answered') ?? each.find(r => r.status === 'cannot_determine') ?? each[0]
  if (each.length === 1) return { ...best, answer: best.answer + rest }
  const done = each.filter(r => r.status === 'answered'), good = done.filter(r => r.certificate_valid).length
  return { ...best, answer: `${done.length ? `${good} of the ${done.length} certificates read ${good === 1 ? 'is' : 'are'} valid${each.length > done.length ? `; ${each.length - done.length} could not be checked` : ''}. ` : ''}${each.map(r => r.answer).join(' ')}${rest}`, missing: each.flatMap(r => r.missing), checked: done.map(r => ({ host: r.host, port: r.port, certificate_valid: r.certificate_valid, reason: r.reason, valid_to: r.valid_to, days_left: r.days_left })) }
}

export const fields = ['certificate_valid', 'host', 'port', 'subject', 'issuer', 'valid_from', 'valid_to', 'days_left', 'hostname_matches', 'chain_trusted', 'revocation', 'reason', 'protocol']

const text = x => typeof x === 'number' ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
// Whether a question is nothing but a host, host:port or URL. Other scripts are left to the readers, as they may put a whole sentence without a space.
const onlyHost = q => !!q && q.length <= LONGEST && /^[\p{Script=Latin}\d.:/?#=&%~+_-]+$/u.test(q) && typeof hostOf(q) === 'object'
// The host sent as a field. If the question sent beside it could not be read, the answer says that only the host was used.
export function direct(b) {
  const host = text(b.host) ?? (onlyHost(text(b.query)) ? text(b.query) : null); if (!host) return null
  const port = text(b.port)
  return { topic: 'certificate_check', hosts: [host], port: port && Number(port.slice(0, 20)), claims: [], more: false, note: text(b.query) && text(b.query) !== host ? ' Only the host was used here, not the question sent beside it.' : '' }
}

const ABOUT = ['valid', 'expired', 'self_signed', 'trusted', 'name_matches', 'revoked', 'issuer', 'valid_from', 'valid_to', 'days_left']
export const cert = {
  effort: 'low',
  schema: S.obj({ topic: S.one('certificate_check', 'other'), hosts: S.list(S.text), port: S.maybeNumber, claims: S.list(S.obj({ about: S.one(...ABOUT), value: S.maybeText, compare: S.one('is', 'before', 'by', 'after', 'from') })), more: { type: 'boolean' } }),
  guide: `Service: connects to a host and says whether the TLS/SSL certificate it presents now is valid and trusted, who issued it and until when it runs.
- topic: "certificate_check" if any part of the question asks about the certificate a host presents now: valid, trusted, expired, when it expires, days left, self-signed, right name, issuer, chain, revoked, or whether HTTPS on it is properly set up. Also if the host is missing or malformed. "other" if no part does: whether a site is safe, honest or online, DNS records, a certificate as it was in the past, how to buy, install or renew one, general explanations.
- hosts: every host whose certificate is asked about, exactly as written, with its port or as the full URL if written so. Malformed ones, IP addresses and localhost included. Not a host that is only mentioned as an example, a source or a link.
- port: the port number if it is written apart from the host ("on port 8443"), else null.
- claims: one entry for each thing the question asks to have confirmed or denied, or states as a fact to check. Empty for an open question ("who issued it?", "when does it expire?", "how many days are left?"). about is the thing:
  "valid" (valid, in order, working HTTPS), "expired", "self_signed", "trusted" (its chain or issuer is trusted), "name_matches" (it covers the host name), "revoked": the positive form even if the question states the opposite; value null, compare "is".
  "issuer": value is the issuer's name as written, compare "is".
  "valid_to": it expires or runs until a date; "valid_from": it starts or was issued on a date. value is the date as YYYY-MM-DD, YYYY-MM or YYYY, or MM for a month without a year ("in March" is "03"). compare: "is" (on, in), "before", "by" (on or before), "after", "from" (on or after; "still valid on 1 May" is valid_to "from" that date).
  "days_left": value is a plain number of days (two weeks is "14", a month "30"). compare: "by" for "expires within 30 days", "from" for "good for at least 30 days", "after" for more than, "before" for less than, "is" for exactly. If the question asks whether it expires soon, is about to expire or needs renewing, without a number: value null, compare "by".
- more: true if the question also asks for something that is not about the certificate, else false.`,
  check: (f, q) => {
    if (onlyHost(q.trim())) { Object.assign(f, { topic: 'certificate_check', hosts: [q.trim()], port: null, claims: [], more: false }); return null }
    if (f.hosts.some(x => x.length > LONGEST)) return 'a host name is too long'
    const h = f.hosts.find(x => !inText(x, q)); if (h) return `"${h}" is not in the question`
    if (f.port !== null && !numberInText(f.port, q)) return `port ${f.port} is not in the question`
    for (const { about, value } of f.claims) {
      if (value === null) continue
      if (about === 'issuer' && !inText(value, q)) return `issuer ${value} is not in the question`
      if ((about === 'valid_to' || about === 'valid_from') && !(DATE.test(value) && (value.length === 2 || q.includes(value.slice(2, 4))))) return `date ${value} is not in the question`
      if (about === 'days_left' && !/^\d{1,5}$/.test(value)) return `${value} is not a number of days`
    }
    remember(f, q)
    return null
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [f.hosts.map(h => { const t = hostOf(h, f.port ?? undefined); return typeof t === 'string' ? h.toLowerCase() : `${t.host}:${t.port}` }).sort(), f.claims.filter(c => !general(c)).map(c => [c.about, c.value?.toLowerCase(), c.value === null || c.compare].join(' ')).sort(), f.more]),
  run
}
