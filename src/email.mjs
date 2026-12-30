import net from 'node:net'
import { SourceError, limiter, invalid, unknown, answered } from './lib.mjs'
import { S, blockNumber, inText, numberInText } from './reader.mjs'
import { LONGEST, hostName, inPieces, lookup, quick, prepare, list, short, shown, tight, unquoted } from './dns.mjs'

const isSpf = t => /^v=spf1(?: |$)/i.test(t), isDmarc = t => /^v\s*=\s*DMARC1\s*(?:;|$)/.test(t)
const texts = r => r.texts ?? r.raw.map(x => x.text)

// Secondary lookups are kept for a minute, and only what is used of them: how many records, and the SPF and DMARC texts.
export const cache = new Map()
const KEPT = 500, KEEP_MS = 60000, LONGEST_RECORD = 8000
function kept(key) {
  const now = Date.now()
  for (const [k, v] of cache) { if (v.until > now) break; cache.delete(k) }
  if (cache.has(key)) return cache.get(key).p
  if (cache.size >= KEPT) cache.delete(cache.keys().next().value)
  const [name, type] = key.split(' '), entry = { until: now + KEEP_MS }
  entry.p = quick(name, type).then(r => {
    const mine = type === 'TXT' ? r.records.map(x => x.text).filter(t => isSpf(t) || isDmarc(t)).slice(0, 3) : []
    if (mine.some(t => t.length > LONGEST_RECORD)) throw new SourceError(`the record of ${name} is too long to check`)
    return { count: r.records.length, texts: mine }
  })
  entry.p.catch(() => { if (cache.get(key) === entry) cache.delete(key) })
  cache.set(key, entry)
  return entry.p
}

// Gives up on a lookup when the time for the whole question is over; one that is under way still fills the cache.
async function inTime(p, until) {
  let timer
  try { return await Promise.race([p, new Promise((_, no) => { timer = setTimeout(no, Math.max(0, until - Date.now()), new SourceError('time is up')) })]) } finally { clearTimeout(timer) }
}

// ---- SPF (RFC 7208) ----

const MACRO = /%\{[slodiphcrtv]\d*r?[.\-+,/_=]*\}|%%|%_|%-/gi
// The name a mechanism points to: null if it depends on the message (a macro such as %{i}), undefined if it is malformed.
function target(spec, domain) {
  if (spec === undefined) return domain
  const s = spec.replace(/%\{d\}/gi, domain)
  if (s.replace(MACRO, '').includes('%') || /[^\x21-\x7e]/.test(s)) return undefined
  if (s !== s.replace(MACRO, '')) return null
  const { name } = hostName(s)
  return name?.includes('.') ? name : undefined
}

// The terms of one record, or its first syntax error.
export function parseSpf(record, domain) {
  const terms = [], modifiers = {}
  for (const word of record.trim().split(/ +/).slice(1)) {
    const mod = word.match(/^([a-z][a-z0-9_.-]*)=(.*)$/i), mech = word.match(/^([+?~-]?)(all|include|a|mx|ptr|ip4|ip6|exists)((?:[:/].*)?)$/i)
    if (mod) {
      const key = mod[1].toLowerCase()
      if (key !== 'redirect' && key !== 'exp') continue
      if (key in modifiers) return { error: `"${key}=" appears twice` }
      modifiers[key] = target(mod[2], domain)
      if (!mod[2] || modifiers[key] === undefined) return { error: `"${short(word)}" has no valid domain` }
      continue
    }
    if (!mech) return { error: `"${short(word)}" is not a valid SPF term` }
    const [, sign, what, rest] = mech, kind = what.toLowerCase(), term = { kind, sign: sign || '+', word: short(word) }
    if (kind === 'all') { if (rest) return { error: `"${short(word)}" is malformed` } }
    else if (kind === 'ip4' || kind === 'ip6') {
      const m = rest.match(/^:([^/]+)(?:\/(\d{1,3}))?$/), v4 = kind === 'ip4'
      if (!m || !(v4 ? net.isIPv4(m[1]) : net.isIPv6(m[1])) || Number(m[2] ?? 0) > (v4 ? 32 : 128)) return { error: `"${short(word)}" is not a valid address or range` }
    } else {
      const m = kind === 'a' || kind === 'mx' ? rest.match(/^(?::((?:%\{[^}]*\}|[^/%]|%(?!\{))+))?(?:\/(\d{1,2}))?(?:\/\/(\d{1,3}))?$/) : rest.match(/^:(.+)$/) ?? (kind === 'ptr' && !rest ? [] : null)
      if (!m || Number(m[2] ?? 0) > 32 || Number(m[3] ?? 0) > 128) return { error: `"${short(word)}" is malformed` }
      term.target = target(m[1], domain)
      if (term.target === undefined) return { error: `"${short(word)}" has no valid domain` }
    }
    terms.push(term)
  }
  // Nothing after "all" is ever looked at, and "all" makes a redirect void.
  const end = terms.findIndex(t => t.kind === 'all')
  return end < 0 ? { terms, redirect: modifiers.redirect } : { terms: terms.slice(0, end), all: terms[end].sign }
}

// Counts every lookup the record can cause, includes and redirects followed, and returns the sign of the "all" that applies.
async function followSpf(domain, record, st, path) {
  const p = parseSpf(record, domain)
  if (p.error) { st.errors.push(path.length ? `the record of ${domain} is faulty: ${p.error}` : p.error); return null }
  // Counts one lookup; false once there are too many to go on.
  const more = () => { if (Date.now() > st.until) throw new SourceError('time is up'); return ++st.lookups <= 60 }
  const once = key => st.slot(() => inTime(kept(key), st.until))
  const into = async (name, word) => {
    if (name === null) { st.open = true; return null }
    if (name === domain || path.includes(name)) { st.errors.push(`${word} leads back to itself`); return null }
    const found = texts(await once(`${name} TXT`)).filter(isSpf)
    if (found.length !== 1) { st.errors.push(`${word} points to a domain with ${found.length ? 'more than one SPF record' : 'no SPF record'}`); return null }
    return followSpf(name, found[0], st, [...path, domain])
  }
  const guard = async (word, job) => { try { return await job() } catch (e) { if (!(e instanceof SourceError)) throw e; st.unsure.push(`${word} could not be looked up`); return null } }
  await Promise.all(p.terms.filter(t => !t.kind.startsWith('ip')).map(async t => {
    await guard(t.word, async () => {
      if (!more()) return
      if (t.kind === 'include') return into(t.target, t.word)
      if (t.target === null || t.kind === 'ptr') return
      const r = await once(`${t.target} ${t.kind === 'mx' ? 'MX' : 'A'}`)
      if (t.kind === 'mx' && r.count > 10) st.errors.push(`${t.word} names more than 10 mail servers`)
      if (!r.count && (t.kind !== 'a' || !(await once(`${t.target} AAAA`)).count)) st.voids.push(t.word)
    })
  }))
  if (p.all) return p.all
  if (p.redirect === undefined) return '?'
  return guard('redirect', () => more() ? into(p.redirect, `redirect=${p.redirect ?? '(macro)'}`) : null)
}

async function spfOf(domain, txt, until) {
  const found = texts(txt).filter(isSpf)
  if (found.length !== 1) return { text: found.join('\n') || null, valid: false, lookups: 0, all: null, problem: found.length ? `it has ${found.length} SPF records, and only one is allowed` : texts(txt).some(t => /^\W*v\s*=\s*spf/i.test(t)) ? 'it has a record that resembles SPF but does not start with exactly "v=spf1"' : null, notes: [] }
  const st = { lookups: 0, errors: [], voids: [], unsure: [], open: false, until, slot: limiter({ parallel: 12 }) }
  const all = await followSpf(domain, found[0], st, [])
  if (st.lookups > 10) st.errors.unshift(`it needs ${st.lookups > 60 ? 'more than 60' : st.lookups} DNS lookups and the limit is 10`)
  // A part that could not be read may need more lookups than were counted.
  const notes = [], partial = st.unsure.length > 0
  if (st.open) notes.push('one of its includes depends on each message (a macro), so the lookup count is a minimum')
  if (st.voids.length > 2) notes.push(`${st.voids.length} of its lookups find nothing, and receivers may reject a record with more than 2 of those`)
  if (st.unsure.length && !st.errors.length) return { text: found[0], valid: null, lookups: st.lookups, partial, all: null, problem: st.unsure[0], notes }
  return { text: found[0], valid: !st.errors.length, lookups: st.lookups, partial, all, problem: st.errors[0] ?? null, notes }
}

// ---- DMARC ----

const tags = t => Object.fromEntries(t.split(';').map(x => x.split('=')).filter(x => x.length > 1).map(([k, ...v]) => [k.trim().toLowerCase(), v.join('=').trim()]))

// The record at the domain itself, else the one of the organisation: the highest parent with a record.
async function dmarcOf(domain, mx, until) {
  const labels = domain.split('.'), names = labels.map((_, i) => labels.slice(i).join('.')).filter((_, i) => i === 0 || labels.length - i <= 7)
  const read = async (name, i) => {
    if (name.length > 246) return { name, found: [] }
    const r = i ? await kept(`_dmarc.${name} TXT`) : await lookup(`_dmarc.${name}`, 'TXT')
    if (r.failed) throw new SourceError(`the DMARC lookup failed (${r.failed})`)
    return { name, found: texts(r).filter(isDmarc) }
  }
  let own, parents = []
  // A record of its own settles it, whatever becomes of the lookups higher up.
  try { const [first, ...rest] = names.map((n, i) => inTime(read(n, i), until)), others = Promise.all(rest); others.catch(() => {}); own = await first; if (!own.found.length) parents = await others } catch (e) { if (!(e instanceof SourceError)) throw e; return { text: null, policy: null, unsure: true, problem: 'its DMARC record could not be looked up' } }
  if (own.found.length > 1) return { text: null, policy: null, problem: `it has ${own.found.length} DMARC records, so receivers ignore them` }
  const good = parents.filter(p => p.found.length === 1), top = good.at(-1)
  // A record marked psd=y belongs to a registry; an organisation right below it comes first.
  const source = own.found.length ? own : top && tags(top.found[0]).psd === 'y' ? good.find(p => p.name.split('.').length === top.name.split('.').length + 1) ?? top : top
  if (!source) return { text: null, policy: null, problem: null }
  const record = source.found[0], t = tags(record), inherited = source !== own, exists = (await mx).status !== 'NXDOMAIN', level = v => ['none', 'quarantine', 'reject'].find(x => x === v?.toLowerCase())
  const main = level(t.p) ?? (t.rua ? 'none' : null), policy = inherited ? (!exists && level(t.np)) || level(t.sp) || main : main
  const pct = /^\d{1,3}$/.test(t.pct ?? '') ? Math.min(100, Number(t.pct)) : 100
  return { text: record, policy, pct, test: t.t?.toLowerCase() === 'y', from: inherited ? source.name : null, problem: policy ? null : 'its DMARC record has no valid policy, so receivers ignore it' }
}

// ---- Message headers ----

const RESULTS = ['pass', 'fail', 'softfail', 'neutral', 'none', 'temperror', 'permerror']
const REGISTRY = /^(?:(?:co|com|net|org|gov|gob|gouv|gub|edu|ac|or|ne|go|mil|nom|sch|ltd|plc|me|nhs|police|gen|web|info|biz|id|k12)\.[a-z]{2}|github\.io|gitlab\.io|herokuapp\.com|onmicrosoft\.com|blogspot\.com|pages\.dev|workers\.dev|netlify\.app|vercel\.app|web\.app|firebaseapp\.com|azurewebsites\.net|cloudfront\.net|amazonaws\.com|uk\.com|us\.com|eu\.org)$/
const org = d => { const l = d.split('.'); return l.slice(REGISTRY.test(l.slice(-2).join('.')) ? -3 : -2).join('.') }
const sameOrg = (a, b) => org(a) === org(b)
const domainIn = s => { const m = s?.match(/@\[?([^\s<>()"',;:\]@]+)[^@]*$/); return hostName(m ? m[1] : s ?? '').name || null }
const look = s => s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[1i|]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's').replace(/3/g, 'e').replace(/-/g, '')
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0; while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i), y = b.slice(i)
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
}

// Judges only what the supplied text says. `site` holds what DNS says about the asked domain, `asked` the domain the question names.
export function headerCheck(h, asked, site) {
  const from = h.header_from && domainIn(h.header_from), back = h.header_return_path && domainIn(h.header_return_path), reply = h.header_reply_to && domainIn(h.header_reply_to), signer = h.dkim_domain && domainIn(h.dkim_domain)
  const { spf_result: spf, dkim_result: dkim, dmarc_result: dmarc } = h, given = x => x !== 'not_given'
  if (![from, back, reply, signer].some(Boolean) && ![spf, dkim, dmarc].some(given)) return null
  const strong = [], weak = [], apart = d => d && from && !sameOrg(d, from)
  const spfGood = spf === 'pass' && !apart(back), dkimGood = dkim === 'pass' && !apart(signer), proven = dmarc === 'pass' && (spf === 'pass' || dkim === 'pass' || !(given(spf) && given(dkim))), fine = proven || spfGood || (dkimGood && dmarc !== 'fail')
  const add = (bad, s) => (bad ? strong : weak).push(s)

  if (dmarc === 'fail') add(true, `DMARC failed, so nothing ties the message to ${from ?? 'the domain in the From address'}.`)
  else if (dmarc === 'pass') add(!proven, proven ? `DMARC passed${from ? ` for ${from}` : ''}, so the From address is authenticated.` : 'DMARC is shown as passed although SPF and DKIM both did not, which contradicts itself.')
  else if (given(dmarc)) add(false, `The DMARC result is ${dmarc}, so it proves nothing.`)
  if (spf === 'pass') add(false, apart(back) ? `SPF passed, but for ${back} and not for ${from}.` : 'SPF passed.')
  else if (given(spf)) add(!fine && ['fail', 'softfail', 'permerror'].includes(spf), ['fail', 'softfail'].includes(spf) ? `SPF result ${spf}: the sending server is not one the domain allows${fine ? '; forwarding can cause this' : ''}.` : `The SPF result is ${spf}, so it does not confirm the sender.`)
  if (dkim === 'pass') add(!fine && !!apart(signer), apart(signer) ? `DKIM passed, but the signature is from ${signer} and not from ${from}.` : 'DKIM passed.')
  else if (given(dkim)) add(!fine && ['fail', 'permerror'].includes(dkim), dkim === 'fail' ? 'DKIM failed: the signature does not fit the message, which was altered or forged.' : dkim === 'none' ? 'The message has no DKIM signature.' : `The DKIM result is ${dkim}, so it does not confirm the sender.`)
  if (back && from) add(!fine && apart(back), apart(back) ? `The Return-Path domain ${back} differs from the From domain ${from}${fine ? ', which is common for a mailing service' : ''}.` : `The Return-Path and From domains match (${from}).`)
  if (reply && from) add(!fine && apart(reply), apart(reply) ? `Replies go to ${reply}, not to the From domain ${from}${fine ? '; check that before replying' : ''}.` : `The Reply-To and From domains match (${from}).`)
  const shownName = h.header_from?.includes('<') ? h.header_from.slice(0, h.header_from.lastIndexOf('<')) : '', inName = shownName.includes('@') && domainIn(shownName)
  if (inName && apart(inName)) add(true, `The displayed name shows an address at ${inName}, but the message is from ${from}.`)
  if (asked && from && !sameOrg(asked, from)) {
    const brand = org(asked).split('.')[0], other = org(from).split('.')[0], flat = s => look(s.toLowerCase())
    const posing = oneEdit(brand, other) || flat(brand) === flat(other) || (brand.length > 3 && (flat(other).includes(flat(brand)) || flat(shownName).includes(flat(brand)) || flat(from).includes(flat(brand))))
    add(posing, posing ? `The From domain ${from} is not ${asked}, but the sender poses as it.` : `The From domain is ${from}, not ${asked}.`)
  } else if (site && from && !proven) {
    if (site.missing) add(true, `The From domain ${from} does not exist in DNS.`)
    else if (/^v=spf1\s+-all$/i.test(site.spf?.trim() ?? '')) add(true, `${from} publishes that it sends no mail at all (SPF "v=spf1 -all").`)
  }
  if (![spf, dkim, dmarc].some(given)) add(false, 'No SPF, DKIM or DMARC result was supplied, so the sender cannot be confirmed.')
  return { findings: [...strong, ...weak], suspected: strong.length > 0 }
}

// ---- Service ----

const SIGN = { '-': 'ends in -all', '~': 'ends in ~all', '?': 'no rule against other senders', '+': 'ends in +all, which lets anyone send' }
const spfText = s => s.valid === null ? `SPF could not be fully checked: ${s.problem}` : s.valid ? `SPF is valid (${s.lookups} of 10 lookups, ${SIGN[s.all] ?? 'its ending depends on the message'}: "${short(s.text)}")` : s.text ? `SPF is not valid: ${s.problem} ("${short(s.text)}")` : `there is no SPF record${s.problem ? `: ${s.problem}` : ''}`
const dmarcText = d => !d.policy ? d.problem ?? 'there is no DMARC record' : `DMARC is p=${d.policy}${d.policy === 'none' ? ' (reports only, blocks nothing)' : ''}${d.pct < 100 ? ` for only ${d.pct} percent of mail` : ''}${d.test ? ' in test mode' : ''}${d.from ? `, taken from ${d.from}` : ''}`

async function dkimOf(domain, selector) {
  const { name } = hostName(`${selector}._domainkey.${domain}`)
  if (!name) return { found: false, text: `"${selector}" is not a valid DKIM selector` }
  const r = await lookup(name, 'TXT')
  if (r.failed) return { found: null, text: `the DKIM key for selector ${selector} could not be looked up (${r.failed})` }
  const keys = texts(r).map(tags).filter(t => 'p' in t && (!t.v || t.v === 'DKIM1'))
  if (keys.some(t => t.p)) return { found: true, text: `a DKIM key is published for selector ${selector}` }
  return { found: false, text: keys.length ? `the DKIM key for selector ${selector} has been withdrawn (empty p=)` : `there is no DKIM key for selector ${selector}` }
}

const tidy = v => v ? tight(unquoted(v.toLowerCase())).replace(/;$/, '').trim() || null : null
// The three policies as questions write them, bent or in another language.
const POLICY_WORDS = { none: /\bnone\b|\bkeine\b|ningun|\baucun|\bnessun|\bnenhum|monitor/i, quarantine: /quarant|quarent|cuarent|karant|карант|隔離|隔离|격리/i, reject: /reject|rejet|rechaz|rejei|rifiut|ablehn|abgelehn|abweis|abgewies|zurückweis|zurückgewies|weiger|avvis|afvis|отклон|拒/i }
const policyIn = v => Object.keys(POLICY_WORDS).find(k => new RegExp(`\\b${k}\\b`).test(v)) ?? Object.keys(POLICY_WORDS).find(k => POLICY_WORDS[k].test(v)) ?? null
// A policy is one of three words, so the question need not hold it letter by letter: it may use a form or language not listed above, but not name another policy instead.
const policyFits = (p, q) => { const said = Object.keys(POLICY_WORDS).filter(k => POLICY_WORDS[k].test(q)); return said.length ? said.includes(p) : /dmarc/i.test(q) }
// "All mail" or "100 percent", as questions say that a DMARC policy covers everything (pct).
const EVERY = '(?<!\\p{L})(?:all|every|each|alle[nrs]?|jede[nrsm]?|sämtliche[nr]?|gesamte[nr]?|tous|toutes?|chaque|tod[oa]s?|tutt[eiao]|ogni|elke?|iedere?|wszystki\\p{L}*|każd\\p{L}*|все|всех|всем|всю|кажд\\p{L}*|alla|samtliga|varje|hver)(?!\\p{L})'
const ALL_MAIL = new RegExp(`${EVERY}[^.?!;]{0,30}?(?:mail|messag|nachricht|courriel|courrier|mensaj|mensag|corre[oi]|posta(?!\\p{L})|bericht|wiadomo|poczt|пис[ье]м|сообщен|почт|besked|meddelande|melding)|(?:すべて|全て|全)の?(?:メール|メッセージ)|(?:所有|全部)的?(?:邮件|郵件|信)|(?<![\\d.,])100 ?(?:%|per ?cent|prozent|pour ?cent|por ?cien|por ?cento|procent|процент)`, 'iu')
const allMail = v => ALL_MAIL.test(v) || new RegExp(`^${EVERY}$`, 'iu').test(v)
// Words about a record that none can hold as its content.
const NO_VALUE = /^(?:pass(?:ed|es)?|neutral|none|valid|invalid|yes|no|true|false|present|missing|correct|active|strict|records?)$/
// The claims in one form, however the reading writes them. Empty if the value is nothing that a record could hold.
function settleClaim({ about, value, denied }) {
  let v = tidy(value)
  const claim = (about, value) => ({ about, value, denied })
  if (v && about.startsWith('dmarc')) {
    const policy = about === 'dmarc_policy' || /^p=\w+$/.test(v) || /^(?:none|quarantine|reject)$/.test(v) ? policyIn(v) : null, all = allMail(v)
    if (policy || all) return [policy && claim('dmarc_policy', policy), all && claim('dmarc_record', 'pct=100')].filter(Boolean)
    if (about === 'dmarc_policy') return /enforc/.test(v) ? [claim(about, null)] : []
    if (v === 'v=dmarc1') v = null
    else if (/^\d+\s*%?$/.test(v)) v = `pct=${parseInt(v)}`
    else if (!/[=@.]|^(?:rua|ruf|sp|np|pct|adkim|aspf|fo|psd)$/.test(v)) return []
  } else if (about === 'spf_record' && v) {
    v = v === 'v=spf1' ? null : /^(?:hard[\s-]?)?fail$/.test(v) ? '-all' : /^soft[\s-]?fail$/.test(v) ? '~all' : v
    // One word may be the name of a provider; several must each be a part of a record.
    if (v && (NO_VALUE.test(v) || (/ /.test(v) && !v.split(' ').every(w => /[.:=]|^[+?~-]?(?:all|a|mx|ptr)$/.test(w))))) return []
  } else if (about === 'spf_lookups') { v = v?.match(/\d+/)?.[0] ?? String(blockNumber(v ?? '')); if (v === 'NaN') return [] }
  else if (about === 'mx' && v) {
    const words = v.replace(/\b(?:preference|priority)\b/g, ' ').split(/[\s,]+/).map(x => x.replace(/(?<=.)\.$/, '')).filter(Boolean)
    if (words.some(w => NO_VALUE.test(w)) || words.filter(w => !/^\d+$|\./.test(w)).length > 1) return []
    v = words.sort().join(' ')
  } else if (about === 'protection') v = ['partial', 'none'].includes(v) ? v : null
  else if (!about.startsWith('dmarc')) v = null
  return [claim(about, v)]
}
// The whole reading in one form. A record type that is not named follows from what is asked.
function settle(f) {
  const placed = f.claims.map(settleClaim), all = placed.flat(), says = (about, valued) => all.some(c => c.about === about && !c.denied && (!valued || c.value))
  const claims = all.filter((c, i) => all.findIndex(o => JSON.stringify(o) === JSON.stringify(c)) === i && !(!c.value && !c.denied && ((c.about === 'dmarc_record' && says('dmarc_policy', true)) || (c.about === 'spf_record' && (says('spf_valid') || says('spf_record', true))))))
  const type = f.record_type?.toUpperCase().replace(/\s*RECORDS?$/, '').trim()
  const signer = f.dkim_domain?.replace(/^\s*(?:d|header\.[di])\s*=\s*/i, '') ?? null, signedBy = domainIn(signer), about = [...f.domains, f.header_from].map(domainIn).filter(Boolean)
  // The selector in a signature belongs to the signer. It says nothing of the domain asked about if that is another one.
  const foreign = f.asks_about_message && signedBy && about.length > 0 && !about.some(d => sameOrg(d, signedBy)) && !all.some(c => c.about === 'dkim')
  return {
    claims, unplaced: placed.some((p, i) => f.claims[i].value && !p.length), type: !type ? (all.some(c => c.about === 'mx') ? 'MX' : 'TXT') : /^(?:SPF|DMARC|DKIM|BIMI)\b/.test(type) ? 'TXT' : type,
    selector: foreign ? null : f.dkim_selector?.trim().replace(/\._domainkey.*$/i, '').replace(/^s=/i, '') || null, signer
  }
}

// The readings of one question that `key` found to agree, so that the answer can tell what all of them claim from what only some do.
const questions = new Map(), readings = new WeakMap()
function groupsOf(q) {
  const now = Date.now(), known = questions.get(q), groups = known?.until > now ? known.groups : new Map()
  questions.delete(q)
  for (const [k, v] of questions) { if (v.until > now && questions.size < 500) break; questions.delete(k) }
  questions.set(q, { groups, until: now + 60000 })
  return groups
}
// True if two readings make claims that cannot both be meant. A claim that only one of them has is no contradiction.
function contradict(a, b) {
  const [x, y] = [a, b].map(f => settle(f).claims), id = c => `${c.about} ${c.value}`, has = (list, c) => list.some(o => id(o) === id(c) && o.denied === c.denied)
  if (x.some(c => y.some(o => id(o) === id(c) && o.denied !== c.denied) && !has(y, c))) return true
  // What a claim is about, where only one value can be right, and that value.
  const slots = list => Map.groupBy(list.filter(c => c.value).flatMap(({ about, value: v }) => {
    if (about === 'dmarc_policy' || about === 'spf_lookups' || about === 'protection') return [[about, v]]
    if (about === 'spf_record') return v.split(' ').filter(w => /^[+?~-]?all$/.test(w)).map(w => ['ending', w])
    if (about === 'dmarc_record') return Object.entries(tags(v))
    const numbers = v.split(' ').filter(w => /^\d+$/.test(w)); return numbers.length ? [[v.split(' ').filter(w => !/^\d+$/.test(w)).join(' '), numbers.join()]] : []
  }), e => e[0])
  const [p, r] = [slots(x), slots(y)]
  return [...p].some(([k, es]) => r.has(k) && !es.some(e => r.get(k).some(o => o[1] === e[1])))
}

// Whether the question asks if a DMARC policy covers all mail or is really enforced, by its own words.
const ENFORCED = /enforc|(?<!\p{L})(?:really|actually|truly|fully|completely|entirely|percent|pct|wirklich|tatsächlich|vollständig|durchgesetzt|durchsetz\p{L}*|réellement|vraiment|entièrement|totalement|appliquée?s?|realmente|totalmente|completamente|de verdad|davvero|effettivamente|applicat[aoei]|aplicad[ao]s?|echt|daadwerkelijk|volledig|afgedwongen|gehandhaafd|naprawdę|rzeczywiście|w pełni|egzekwowan\p{L}*|действительно|полностью|применяется|соблюдается|verkligen|faktisk|faktiskt|fullt|håndhæv\p{L}*|håndhev\p{L}*|tillämpas)(?!\p{L})|実際|本当に|強制|完全に|实际|真正|强制|完全/iu
const asksCoverage = q => /dmarc|polic|polit|polít|richtlin|beleid|полит|ポリシー|策略|政策/i.test(q) && (ENFORCED.test(q) || allMail(q))
const coverage = d => `${d.pct === 100 ? 'its DMARC policy covers all mail' : `its DMARC policy covers only ${d.pct} percent of mail`}${d.test ? ', but it is in test mode, which asks receivers not to act on it' : ''}`

function inSpf(text, v) {
  const record = text.toLowerCase(), words = record.split(/ +/).map(w => w.replace(/^\+/, ''))
  return words.includes(v) || (/ /.test(v) ? record.includes(v) : !/[:=]|all$/.test(v) && record.includes(v))
}
function inDmarc(text, v) {
  const t = tags(text.toLowerCase())
  return v.includes('=') ? Object.entries(tags(v)).every(([k, x]) => t[k] !== undefined && (k.startsWith('ru') ? t[k].includes(x) : t[k] === x)) : text.toLowerCase().includes(v)
}

// A claim or yes/no question about the domain, checked: whether it holds (null if that cannot be said) and the fact.
function weigh({ about, value, denied }, x) {
  const { spf, dmarc, mx, dkim } = x, v = value
  const [ok, fact] = (() => {
    if (about === 'mx') {
      if (!mx) return [null, 'its MX records could not be looked up']
      if (v) { const has = mx.some(m => v.split(' ').every(w => /^\d+$/.test(w) ? m.split(' ')[0] === w : w === '.' ? m.endsWith(' .') : m.includes(w))); return [has, `${value} is ${has ? '' : 'not '}among its mail servers`] }
      const real = mx.filter(m => m !== '0 .'); return [real.length > 0, real.length ? `it accepts mail at ${shown(real)}` : mx.length ? 'its null MX says it accepts no mail' : 'it has no MX record']
    }
    if (about === 'dkim') return dkim ? [dkim.found, dkim.text] : [null, 'whether it uses DKIM cannot be said without the selector, because DNS does not list the keys']
    if (about.startsWith('dmarc')) {
      if (dmarc.unsure) return [null, dmarc.problem]
      if (about === 'dmarc_policy') { const want = v; return [want ? dmarc.policy === want : ['quarantine', 'reject'].includes(dmarc.policy), dmarc.policy ? `its DMARC policy is ${dmarc.policy}${want && want !== dmarc.policy ? `, not ${want}` : ''}` : dmarc.problem ?? 'it has no DMARC record'] }
      if (!dmarc.text) return [false, dmarc.problem ?? 'it has no DMARC record']
      if (v === 'pct=100') return [dmarc.pct === 100, coverage(dmarc)]
      return v ? [inDmarc(dmarc.text, v), `its DMARC record ${inDmarc(dmarc.text, v) ? 'contains' : 'does not contain'} "${value}"`] : [!!dmarc.policy, dmarc.problem ?? `it has a valid DMARC record${dmarc.from ? ` through ${dmarc.from}` : ''}`]
    }
    if (about === 'protection') return x.protection ? [x.protection === (v ?? 'strong'), `its protection against spoofing is ${x.protection === 'none' ? 'absent' : x.protection}`] : [null, 'its protection could not be fully checked']
    if (!spf) return [null, 'its SPF record could not be looked up']
    if (!spf.text) return [false, 'it has no SPF record']
    if (about === 'spf_record') { const has = !v || inSpf(spf.text, v); return [has, v ? `its SPF record ${has ? 'contains' : 'does not contain'} "${value}"` : 'it has an SPF record'] }
    if (about === 'spf_valid') return [spf.valid, spf.valid ? 'its SPF record is valid' : `its SPF record ${spf.valid === null ? 'could not be fully checked' : 'is not valid'}: ${spf.problem}`]
    const over = about === 'spf_over_limit'
    if (spf.partial && spf.lookups <= (over ? 10 : Number(v))) return [null, `its SPF record needs at least ${spf.lookups} DNS lookups, but a part of it could not be read`]
    return [over ? spf.lookups > 10 : spf.lookups === Number(v), `its SPF record needs ${spf.lookups} DNS lookups${over ? ' and the limit is 10' : ''}`]
  })()
  return { ok: ok === null ? null : ok !== denied, fact }
}

async function examine(ask, selector) {
  // Everything together has to fit in about half a minute.
  const until = Date.now() + 28000
  const { type, shownAs } = ask, inner = ask.name.match(/^(?:_dmarc|(.+)\._domainkey)\.(.+)$/), base = inner?.[2] ?? ask.name
  selector ??= inner?.[1] ?? null
  // The other lookups run at once; one that fails leaves only its own part open.
  const soft = p => p.catch(e => { if (!(e instanceof SourceError)) throw e; return { failed: e.message } })
  const at = t => t === type && base === ask.name ? main : soft(lookup(base, t)), main = lookup(ask.name, type)
  const spfPart = at('TXT').then(r => r.failed ? null : spfOf(base, r, until)), mxPart = at('MX')
  // One quick reading of the record already fetches its includes, which saves a second or two. The full check below meets any error again.
  kept(`${base} TXT`).then(r => spfOf(base, r, until)).catch(() => {})
  const dmarcPart = dmarcOf(base, mxPart, until), dkimPart = selector ? soft(dkimOf(base, selector)) : null
  for (const p of [spfPart, mxPart, dmarcPart]) p.catch(() => {})
  const r = await main
  if (r.failed) return { ask, r }
  const [spf, mx, dmarc, dkim] = await Promise.all([spfPart, mxPart, dmarcPart, dkimPart])
  const firm = spf?.valid && ['-', '~'].includes(spf.all) && ['quarantine', 'reject'].includes(dmarc.policy) && dmarc.pct === 100 && !dmarc.test
  const protection = !spf || spf.valid === null || dmarc.unsure ? null : firm ? 'strong' : !spf.valid && !dmarc.text ? 'none' : 'partial'
  return { ask, r, base, shownAs, mx: mx.failed ? null : mx.records, spf, dmarc, dkim: dkim?.failed ? { found: null, text: `the DKIM key could not be looked up` } : dkim, protection }
}

function summary(x, askedDkim) {
  const parts = [`${x.base === x.ask.name ? x.shownAs : x.base} has ${x.protection === 'none' ? 'no protection' : x.protection ? `${x.protection} protection` : 'protection that could not be fully checked'} against spoofing: ${x.spf ? spfText(x.spf) : 'SPF could not be looked up'}, and ${dmarcText(x.dmarc)}.`]
  if (x.spf?.notes.length) parts.push(`On SPF: ${list(x.spf.notes)}.`)
  if (x.mx?.length === 1 && x.mx[0] === '0 .') parts.push('Its null MX says it accepts no mail.')
  // A claim about DKIM has been answered already.
  if (!askedDkim) parts.push(x.dkim ? `${x.dkim.text[0].toUpperCase()}${x.dkim.text.slice(1)}.` : 'DKIM was not checked: that needs a selector.')
  return parts.join(' ')
}

const NONE = { header_from: null, header_return_path: null, header_reply_to: null, dkim_domain: null, spf_result: 'not_given', dkim_result: 'not_given', dmarc_result: 'not_given' }

// True if a field is longer, or a list has more entries, than any real question needs.
const oversized = f => [f.record_type, f.dkim_selector, f.header_from, f.header_return_path, f.header_reply_to, f.dkim_domain, ...f.domains, ...f.claims.map(c => c.value)].some(x => x?.length > LONGEST) || f.domains.length > 20 || f.claims.length > 20

async function run(f) {
  if (oversized(f)) return invalid('A field is too long to be a domain, a record type or a header value.', ['shorter fields'])
  const { topic, domains, record_type, asks_about_message, not_covered } = f, { q = '', group = [f] } = readings.get(f) ?? {}, claimed = group.map(r => settle(r).claims)
  const { claims, unplaced, type, selector: dkim_selector, signer } = settle({ ...f, claims: group.flatMap(r => r.claims) }), headers = { ...f, dkim_domain: signer }
  if (topic === 'other') return invalid('This service checks the mail security of a domain (MX, SPF, DKIM, DMARC) and the headers of a message; the question is about something else.')
  // The domain that the message claims to come from is looked at last if the question names another one.
  const from = domainIn(headers.header_from), foreign = d => !from || !sameOrg(domainIn(d) ?? d, from)
  const names = domains.length ? domains.toSorted((a, b) => foreign(b) - foreign(a)) : from ? [from] : [], left = [...not_covered]
  const asks = names.slice(0, 4).map(raw => {
    const name = raw.trim().replace(/^.*@/, '').replace(/>$/, ''), { ip } = hostName(name)
    return ip ? { no: invalid(`"${name}" is an IP address, not a mail domain.`, ['a domain name']) } : prepare({ name, record_type: type })
  })
  const usable = asks.filter(a => !a.no), h0 = usable.length ? null : headerCheck(headers, null, null)
  if (!usable.length && !h0) return asks[0]?.no ?? unknown('No domain and no message headers were given, so nothing can be checked.', ['the domain name'])
  const seen = await Promise.all(usable.map((a, i) => examine(a, i ? null : dkim_selector))), [x] = seen
  if (x?.r.failed === 'disagreement') return unknown(`The ${x.ask.type} lookup of ${x.ask.shownAs} is not settled: ${x.r.why}.`, ['agreement between DNS resolvers'])
  // What DNS says of the asked domain counts for the sender only if that is the same domain.
  const h = h0 ?? headerCheck(headers, domains.length ? x.base ?? x.ask.name : null, x.r.failed || x.base !== from ? null : { missing: x.ask.name === from && x.r.status === 'NXDOMAIN', spf: x.spf?.text })

  const parts = [], askedDkim = claims.some(c => c.about === 'dkim'), gone = x && (x.r.failed || x.r.status === 'NXDOMAIN')
  const said = h && `The supplied headers ${h.suspected ? 'suggest' : 'do not by themselves suggest'} spoofing: ${h.findings.slice(0, 5).join(' ')} This rests only on the text supplied, which was not verified.`
  if (h && asks_about_message && !claims.length) parts.push(said)
  if (gone) parts.push(x.r.failed ? `No, the ${x.ask.type} lookup of ${x.ask.shownAs} failed with ${x.r.failed}: ${x.r.why}. Its mail security cannot be judged from that.` : `No, ${x.ask.shownAs} does not exist in public DNS (NXDOMAIN), so the ${x.ask.type} lookup failed.`)
  else if (x) {
    const { ask, r } = x, ok = `the ${ask.type} lookup of ${ask.shownAs} succeeded (NOERROR)`
    // The TXT records of a domain are mostly proofs of ownership for other services. The SPF record among them is quoted with the verdict.
    const looked = `${ok} with ${r.records.length ? `${r.records.length} ${ask.type} record${r.records.length > 1 ? 's' : ''}${ask.type === 'TXT' && x.base === ask.name ? '' : `: ${shown(r.records)}`}` : `no ${ask.type} record`}.`
    // The verdict on what one reading claims. It opens the answer only if every reading leads to the same.
    const verdict = list => { const oks = list.map(c => weigh(c, x).ok); return !oks.length ? null : oks.every(o => o) ? 'Yes' : oks.every(o => o === false) ? 'No' : oks.every(o => o === null) ? 'Not known' : 'In part' }
    const covers = x.dmarc.policy && asksCoverage(q), partly = covers && (x.dmarc.pct < 100 || x.dmarc.test)
    const facts = [...new Set([...claims.map(c => weigh(c, x).fact), ...(covers ? [coverage(x.dmarc)] : [])])]
    const dkimFirst = x.dkim && !facts.length && !asks_about_message
    if (facts.length) {
      const [first, ...others] = claimed.map(verdict), lead = others.some(o => o !== first) ? null : first === 'Yes' && partly ? 'In part' : first
      parts.push(`${lead ? `${lead}, for` : 'For'} ${ask.shownAs}: ${facts.join('; ')}.`)
    } else if (!asks_about_message) {
      if (dkimFirst) parts.push(`For ${ask.shownAs}, ${x.dkim.text}.`)
      if (record_type) parts.push(record_type.toUpperCase() === 'DMARC' && x.dmarc.policy ? `Yes, the DMARC record that applies to ${ask.shownAs} is "${x.dmarc.text}".` : `Yes, ${looked}`)
    }
    if (h && !parts.includes(said)) parts.push(said)
    parts.push(summary(x, askedDkim || dkimFirst))
    if (!record_type && ask.type !== 'MX' && x.mx) parts.push(x.mx.length ? `Its MX records are ${shown(x.mx)}.` : 'It has no MX record.')
    if (facts.length || asks_about_message || !record_type) parts.push(`T${(ask.type === 'TXT' ? `${ok}.` : looked).slice(1)}`)
  }
  if (h && !parts.includes(said)) parts.push(said)
  if (!h && asks_about_message) { parts.push('No message headers were supplied, so spoofing of a message was not judged.'); left.push('the message headers') }
  for (const o of seen.slice(1)) parts.push(o.r.failed || o.r.status === 'NXDOMAIN' ? `${o.ask.shownAs} ${o.r.failed ? `could not be looked up (${o.r.failed})` : 'does not exist (NXDOMAIN)'}.` : summary(o, askedDkim))
  for (const a of asks.filter(a => a.no)) { parts.push(a.no.answer); left.push(...a.no.missing) }
  if (names.length > 4) { parts.push(`Only the first 4 of ${names.length} domains were checked.`); left.push('a second question for the other domains') }
  if (askedDkim && x && !x.dkim && !x.r.failed) left.push('the DKIM selector')
  if (unplaced) parts.push('One statement in the question is nothing that a mail record can hold, so it was not judged.')
  if (not_covered.length) parts.push(`Not covered by this service: ${list(not_covered.slice(0, 8).map(short))}.`)

  return answered(parts.join(' '), {
    lookup_ok: x ? !x.r.failed && x.r.status === 'NOERROR' : null, domain: x?.ask.given ?? null, record_type: x?.ask.type ?? null,
    spf: x?.spf?.text ?? null, spf_valid: x?.spf?.valid ?? null, spf_lookups: x?.spf?.partial && x.spf.lookups <= 10 ? null : x?.spf?.lookups ?? null, dmarc: x?.dmarc?.text ?? null, dmarc_policy: x?.dmarc?.policy ?? null,
    dkim_selector: x?.dkim ? dkim_selector ?? x.ask.name.match(/^(.+)\._domainkey\./)?.[1] ?? null : null, dkim_found: x?.dkim?.found ?? null,
    protection: x?.protection ?? null, header_findings: h?.findings ?? null, spoofing_suspected: h?.suspected ?? null, mx: x?.mx ?? null, records: x?.r.records ?? null, missing: left
  }, new Date().toISOString(), x ? (x.r.failed ? 'DNS lookup at public resolvers' : `DNS lookup at ${list(x.r.by)}`) : 'the supplied headers')
}

const text = x => typeof x === 'number' ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
export function direct(b) {
  const domain = text(b.domain)
  return domain && { topic: 'mail_security', domains: [domain], record_type: text(b.record_type), dkim_selector: text(b.dkim_selector), claims: [], asks_about_message: false, not_covered: [], ...NONE }
}

export const fields = ['lookup_ok', 'domain', 'record_type', 'records', 'mx', 'spf', 'spf_valid', 'spf_lookups', 'dmarc', 'dmarc_policy', 'dkim_selector', 'dkim_found', 'protection', 'header_findings', 'spoofing_suspected']

const RESULT = S.one(...RESULTS, 'not_given')
const ABOUT = ['mx', 'spf_record', 'spf_valid', 'spf_lookups', 'spf_over_limit', 'dmarc_record', 'dmarc_policy', 'dkim', 'protection']
export const email = {
  effort: 'low',
  schema: S.obj({
    topic: S.one('mail_security', 'other'), domains: S.list(S.text), record_type: S.maybeText, dkim_selector: S.maybeText,
    claims: S.list(S.obj({ about: S.one(...ABOUT), value: S.maybeText, denied: { type: 'boolean' } })),
    asks_about_message: { type: 'boolean' }, header_from: S.maybeText, header_return_path: S.maybeText, header_reply_to: S.maybeText, dkim_domain: S.maybeText, spf_result: RESULT, dkim_result: RESULT, dmarc_result: RESULT, not_covered: S.list(S.text)
  }),
  guide: `Service: checks the mail security of a domain in DNS (MX, SPF, DKIM, DMARC) and judges the headers of one message.
- topic: "mail_security" if the question asks about any of that, even if the domain is missing or malformed or the question also asks for other things; "other" for anything else.
- domains: each domain whose mail security is asked about, exactly as written, malformed ones included; the domain part only if a mail address is asked about. A domain that appears only inside message headers does not go here, unless the question itself asks about it. Empty if none is named.
- record_type: the DNS record type the question asks to look up (MX, TXT, A and so on) if it names one; "MX" if it asks which servers receive the domain's mail; "TXT" if it asks only about SPF, DMARC or DKIM; else null.
- dkim_selector: the DKIM selector the question gives (also s= in a DKIM signature of the domain asked about), else null.
- claims: one entry for each thing about the domain that the question states, or asks yes or no about. A request to check SPF, DKIM or DMARC counts as asking whether it is there. Empty for open questions such as "what is the DMARC policy".
  - about: "mx" for accepting mail or a mail server; "spf_record" for having an SPF record or something in it; "spf_valid" for a valid, correct or working SPF record; "spf_lookups" for an exact number of SPF lookups; "spf_over_limit" for needing too many lookups, more than 10; "dmarc_record" for having a valid DMARC record or something in it; "dmarc_policy" for a certain policy or for enforcing DMARC; "dkim" for a DKIM record; "protection" for being protected against spoofing.
  - value: the stated value, exactly as written ("reject", "-all", "include:_spf.google.com", a mail host, a number), else null. Two exceptions, written in this form whatever form or language the question uses: a DMARC policy as none, quarantine or reject, and a number of lookups in digits.
  - denied: true if the question states or asks about the opposite, so that "yes" means it is not so ("has no SPF record", "can this domain be spoofed", "is it unprotected"), else false.
- asks_about_message: true if the question asks whether a message, sender or header is genuine, spoofed or suspicious, even if no headers are given.
- header_from, header_return_path, header_reply_to: the value of that header of the message, exactly as written, with the displayed name if there is one. The envelope sender or smtp.mailfrom counts as Return-Path if there is no Return-Path. Null if not given.
- dkim_domain: the domain that signed the message (d=, header.d or header.i), exactly as written, else null.
- spf_result, dkim_result, dmarc_result: the outcome that the headers or the question report for the message: pass, fail (also "failed", "hardfail", "bad signature"), softfail, neutral, none (also "not signed"), temperror, permerror; "not_given" if there is none. Never work it out yourself. These are about a message, not about whether the domain has a record. With several results of one kind, use the topmost header; for several DKIM signatures "pass" if one of them passed.
- not_covered: each separate thing the question also asks for that is not mail security of a domain or its headers, such as whether an attachment is malicious or a link is safe, in a few of its own words. Usually empty.`,
  check: (f, q) => {
    if (oversized(f)) return 'a field is too long'
    if (readings.get(f)?.q !== q) readings.set(f, { q })
    const text = tight(q), has = v => inPieces(v, q) || inPieces(v, text) || numberInText(Number(v), q)
    // A claim may carry a tag the question leaves out, as in "p=reject" for "a policy of reject".
    const claimed = v => has(v) || (/^-all$/.test(v) && /fail/i.test(q)) || (/^~all$/.test(v) && /soft/i.test(q)) || (ws => ws.length <= 12 && ws.every(w => (/^(?:s?p=)?(?:none|quarantine|reject)$/i.test(w) && policyFits(w.replace(/^s?p=/i, '').toLowerCase(), q)) || /^v=(?:spf1|dmarc1)$/i.test(w) || has(w) || has(w.replace(/^[a-z0-9]+[=:]/i, ''))))(tight(v).split(/[\s;]+/).filter(Boolean))
    const { claims, selector, signer } = settle(f)
    const stated = ({ about, value: v }) => v === null || (about === 'dmarc_policy' ? policyFits(v, q) : v === 'pct=100' && allMail(q) ? true : about === 'spf_lookups' && Number(v) <= 20 && !/(?:^|\s)\d+(?!\S*\.\S)/.test(q) ? true : claimed(v))
    const copied = [...f.domains, selector, f.header_from, f.header_return_path, f.header_reply_to, signer].find(x => x !== null && !has(x)) ?? claims.find(c => !stated(c))?.value
    if (copied !== undefined) return `"${copied}" is not in the question`
    const r = ['spf', 'dkim', 'dmarc'].find(k => f[`${k}_result`] !== 'not_given' && !(k === 'dkim' ? /dkim|sign/i : new RegExp(k, 'i')).test(q)); if (r) return `no ${r} result is in the question`
    return f.record_type === null || inText(f.record_type, q) || ['MX', 'TXT'].includes(settle(f).type) ? null : `type ${f.record_type} is not in the question`
  },
  key: f => {
    if (f.topic === 'other') return '["other"]'
    const { claims, type, selector, signer } = settle(f), from = domainIn(f.header_from), named = [...new Set(f.domains.map(d => hostName(d.trim().replace(/^.*@/, '').replace(/>$/, '')).name ?? d))].sort()
    // The sender's own domain may or may not be listed beside the domain asked about.
    const others = named.filter(d => d !== from)
    // Of the headers only what they lead to counts. A Return-Path or Reply-To at the sender's own domain leads to nothing.
    const h = headerCheck({ ...f, dkim_domain: signer }, others[0] ?? from, null)
    // A plain "is it there" changes which fact comes first, not the facts: every answer gives SPF, DMARC and DKIM.
    const form = list => JSON.stringify([
      others.length ? others : [from ?? null], type, selector?.toLowerCase() ?? null, list,
      from ?? null, h && h.findings.filter(x => !/ and From domains match /.test(x))
    ])
    const full = form(claims.filter(c => c.value !== 'pct=100' && (c.value || (c.denied && (c.about !== 'dkim' || selector)))).map(c => [c.about, c.value?.replace(/^(?:include|ip4|ip6):/, '') ?? null, c.denied].join()).sort())
    const reading = readings.get(f)
    if (!reading) return full
    // A claim that only one reading has does not part them, because the answer states the fact. A contradiction does.
    if (!reading.key) {
      const groups = groupsOf(reading.q), open = form(null)
      reading.key = groups.get(open)?.some(o => contradict(o, f)) ? full : open
      if (!groups.has(reading.key)) groups.set(reading.key, [])
      reading.group = groups.get(reading.key); reading.group.push(f)
    }
    return reading.key
  },
  run
}
