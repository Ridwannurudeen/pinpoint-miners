import fs from 'node:fs'
import { invalid, unknown, answered, DATA } from './lib.mjs'
import { S, inText } from './reader.mjs'
import { sameEntry } from './ofac-removals.mjs'

const SUFFIX = new Set('ltd llc co company inc corp corporation limited jsc ooo oao zao pao pjsc ojsc sa ag gmbh plc bv nv fze fzco sarl pte pvt private the of and for mr mrs ms dr'.split(' '))
export const tokens = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’`ʿʾ]/g, '').replace(/ł/g, 'l').replace(/ı/g, 'i').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
// Limited, joint-stock and similar forms: "X Pte Ltd" and "X LLC" are two companies.
const FORM = { ltd: 'ltd', limited: 'ltd', pte: 'ltd', pvt: 'ltd', llc: 'llc', ooo: 'llc', gmbh: 'llc', jsc: 'jsc', pjsc: 'jsc', ojsc: 'jsc', oao: 'jsc', pao: 'jsc', zao: 'jsc' }
// One more word in the listed name usually means another company (Golden Bank, Golden Triangle Bank), except for these at its start or end.
const GENERIC = new Set('group holding holdings corps organization organisation enterprise enterprises joint stock public'.split(' '))
const forms = s => tokens(s).map(t => FORM[t]).filter(Boolean)
const otherForm = (a, b) => { const x = forms(a), y = forms(b); return x.length > 0 && y.length > 0 && !x.some(f => y.includes(f)) }
const core = t => { const c = t.filter(x => !SUFFIX.has(x)); return c.length ? c : t }
// Folds common transliteration differences: Mohammed/Muhammad, Yousef/Yusuf, Aleksandr/Alexander, Qadhafi/Gaddafi.
const fold = t => t.replace(/ks|x/g, 'ks').replace(/dh|th/g, 'd').replace(/kh|gh|q/g, 'k').replace(/g/g, 'k').replace(/ph/g, 'f').replace(/ou|oo|u|w/g, 'o').replace(/v/g, 'f').replace(/ij|iy|yy|ii|ee|y|j/g, 'i').replace(/e/g, 'a').replace(/z/g, 's').replace(/c(?!h)/g, 'k').replace(/(.)\1+/g, '$1').replace(/(?<=.)[aio](?=.)/g, '')

// "KOREA KWANGSON BANKING CORPORATION (KKBC)" is also asked for without its initials.
function plain(name) {
  const [, full, short] = name.match(/^(.+?)\s*\(([A-Z]{2,10})\)$/) ?? []
  return full && short === full.split(/[\s-]+/).filter(w => !/^(?:of|and|the|for)$/i.test(w)).map(w => w[0]).join('').toUpperCase() ? full : name
}

const idKey = id => id.replace(/^(?:IMO|MMSI)\s*/i, '').replace(/\s/g, '').toLowerCase()
// The name of a removed entry has to agree in full. A name of one word counts only with its legal form.
const goneKey = n => { const all = tokens(n), c = core(all); return c.length > 1 ? [...c].sort().join(' ') : all.length > 1 ? `= ${all.map(t => FORM[t] ?? t).sort().join(' ')}` : null }

// Without the removals the lists of today can still be checked.
function readRemovals(file) {
  try {
    const removed = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(removed.parties)) throw new Error('it has no parties')
    return removed
  } catch (e) { console.error(`removals.json: ${e.message}`); return { issued: null, parties: [] } }
}

let db
function load() {
  const file = new URL('sanctions.json', DATA), gone = new URL('removals.json', DATA), version = `${fs.statSync(file).mtimeMs} ${fs.statSync(gone, { throwIfNoEntry: false })?.mtimeMs}`
  if (db?.version === version) return db
  db = null // so that a refresh never holds two copies in memory
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  const names = [], ids = new Map(), exact = new Map()
  for (const party of raw.parties) {
    for (const [n, x] of party.names.flatMap(n => [...new Set([n.n, plain(n.n)])].map(x => [n, x]))) {
      const t = core(tokens(x)); if (!t.length) continue
      const rec = { party, n: n.n, weak: n.w, t, f: t.map(fold) }
      names.push(rec)
      const key = [...t].sort().join(' '); exact.set(key, [...(exact.get(key) ?? []), rec])
    }
    for (const id of party.ids) { const k = id.replace(/^IMO\s*/i, '').replace(/\s/g, ''); ids.set(k.toLowerCase(), [...(ids.get(k.toLowerCase()) ?? []), party]) }
  }
  // Who OFAC took off its list, by identifier and by name, the oldest removal first.
  const removed = readRemovals(gone), goneIds = new Map(), goneNames = new Map(), add = (map, k, x) => map.set(k, [...(map.get(k) ?? []), x])
  for (const party of removed.parties.sort((a, b) => a.removed < b.removed ? -1 : 1)) {
    for (const id of party.ids) if (idKey(id).length > 4) add(goneIds, idKey(id), party)
    for (const n of party.names) if (!n.w && goneKey(n.n)) add(goneNames, goneKey(n.n), { party, n: n.n })
  }
  return db = { ...raw, version, names, ids, exact, goneIds, goneNames, goneThrough: removed.issued }
}

// Entries of different lists for one party: they share a full name, or for a person the birth date and two name parts, and no birth date speaks against it.
const family = p => p.list.split(' ')[0]
function sameParty(a, b) {
  if (family(a) === family(b) || a.type === 'individual' !== (b.type === 'individual')) return false
  const born = a.dob.some(([f, t]) => b.dob.some(([g, u]) => f <= u && g <= t)), full = a.dob.some(([f, t]) => f === t && b.dob.some(([g, u]) => f === g && t === u))
  if (a.dob.length && b.dob.length && !born) return false
  const keys = p => p.names.map(n => core(tokens(n.n))).filter(t => t.length > 1).map(t => [...t].sort().join(' ')), k = new Set(keys(b))
  if (keys(a).some(x => k.has(x))) return true
  const parts = p => new Set(p.names.flatMap(n => core(tokens(n.n)).map(fold)).filter(t => t.length > 1)), q = parts(b)
  return full && [...parts(a)].filter(t => q.has(t)).length > 1
}

function similarity(a, b) {
  if (a === b) return 1
  const m = a.length, n = b.length
  if (Math.abs(m - n) > 3) return 0
  let row = Array.from({ length: n + 1 }, (_, j) => j), prev2
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(row[j] + 1, cur[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1)
    }
    prev2 = row; row = cur
  }
  return 1 - row[n] / Math.max(m, n)
}

// `sv` is the folded name with a leading W read as V, as in Wiktor for Viktor.
function pairScore(st, sf, sv, rec) {
  const [n, long] = st.length <= rec.t.length ? [st.length, rec.t.length] : [rec.t.length, st.length]
  if (long - n > 2) return null
  const used = new Set(); let sum = 0, worst = 1, hit = 0
  for (let i = 0; i < st.length; i++) {
    let best = 0, at = -1
    for (let j = 0; j < rec.t.length; j++) {
      if (used.has(j)) continue
      let s = similarity(st[i], rec.t[j])
      if (s >= 0.6 && s < 0.95 && sf[i].length > 1 && (sf[i] === rec.f[j] || sv[i] === rec.f[j])) s = Math.max(s, 0.94)
      if (s > best) { best = s; at = j }
    }
    if (best >= 0.7) { used.add(at); sum += best; hit++; worst = Math.min(worst, best) }
  }
  if (hit < n) return null
  return { score: 2 * sum / (st.length + rec.t.length), full: st.length === rec.t.length, subjectCovered: hit === st.length, worst }
}

// "1968" or "1968-07-10" -> year and, if known, the full date.
const dateOf = s => s && { y: Number(s.slice(0, 4)), d: s.length === 10 ? s : null }
function dobCheck(want, dob) {
  if (!want || !dob.length) return null
  if (dob.some(([a, b]) => want.d ? want.d >= a && want.d <= b : want.y >= +a.slice(0, 4) && want.y <= +b.slice(0, 4))) return 'same'
  return dob.some(([a, b]) => want.y >= +a.slice(0, 4) - 1 && want.y <= +b.slice(0, 4) + 1) ? 'near' : 'different'
}

const BASE58 = '[1-9A-HJ-NP-Za-km-z]'
// A wallet address that cannot exist: wrong length or characters for its chain.
function badWallet(x) {
  if (/^0x/i.test(x)) return !/^0x[0-9a-f]{40}$/i.test(x)
  if (/^T/.test(x)) return !new RegExp(`^T${BASE58}{33}$`).test(x)
  if (/^[13]/.test(x)) return !new RegExp(`^${BASE58}{25,64}$`).test(x)
  if (/^bc1/i.test(x)) return !/^bc1[02-9ac-hj-np-z]{11,71}$/i.test(x)
  return !/^(?:[a-z]+:)?[A-Za-z0-9]{25,110}$/.test(x)
}

const ORDER = { match: 4, partial: 3, possible_match: 2, no_match: 1 }
const RANK = { match: 3, possible_match: 2, no_match: 1 }
const strongest = all => all.reduce((a, b) => RANK[b.verdict] > RANK[a.verdict] ? b : a)

function run({ other_parties, other_birth_date, ...f }) {
  const first = screen(f)
  if (first.status !== 'answered' || !other_parties.length && !other_birth_date) return first
  const all = [first, ...other_parties.map(n => screen({ ...f, names: [n], identifiers: [], birth_date: null }))]
  if (other_birth_date) {
    const second = screen({ ...f, birth_date: other_birth_date }), top = all[0] = strongest([first, second])
    const fits = [[f.birth_date, first], [other_birth_date, second]].filter(([, r]) => r.matches[0]?.date_of_birth === 'same').map(([d]) => d)
    top.answer += ` The question gives two dates of birth, ${f.birth_date} and ${other_birth_date}: ${fits.length === 1 ? `the listed one fits ${fits[0]}, so the other needs checking` : 'that needs checking'}.`
  }
  if (all.length === 1) return all[0]
  return { ...strongest(all), answer: all.map(r => r.answer).join(' '), matches: all.flatMap(r => r.matches), parties: all.map(r => ({ name: r.name, verdict: r.verdict, match_score: r.match_score })) }
}

const imoOf = s => s.match(/^(?:IMO)?\D{0,3}(\d{7})$/i)?.[1]

function screen({ topic, names, identifiers: given, birth_date, as_of, today, lists, other_lists }) {
  const uncovered = other_lists.map(x => x.replace(/(?:\s+sanctions)?\s+lists?$/i, '')), open = `${uncovered.join(' and ')} list${uncovered.length > 1 ? 's are' : ' is'} not covered`
  const identifiers = given.map(g => g.value)
  if (topic === 'other') return invalid('This service screens a name or wallet against sanctions lists; the question is about something else.')
  const wantOfac = lists.includes('OFAC'), wantUn = lists.includes('UN'), wantEu = lists.includes('EU'), wantAll = !lists.length
  const db = load(), covered = `OFAC lists issued ${db.issued.ofac}; UN list generated ${db.issued.un}; EU list generated ${db.issued.eu}; ${db.goneThrough ? `OFAC removals from 2005 through ${db.goneThrough}` : 'OFAC removals not available'}`
  const source = 'OFAC Sanctions List Service (SDN and Consolidated, and removals from the SDN list since 2005), UN Security Council Consolidated List and EU consolidated list of financial sanctions (European Commission)'
  if (uncovered.length && wantAll) return unknown(`The ${open}. Lists covered: OFAC SDN, OFAC Consolidated, UN Security Council and EU Consolidated.`, uncovered.map(x => `${x} sanctions data`))
  const inScope = p => wantAll || (wantEu && p.list.startsWith('EU')) || (wantOfac && p.list.startsWith('OFAC')) || (wantUn && p.list.startsWith('UN'))
  const uncheckedNote = uncovered.length ? ` The ${open}.` : ''

  const dob = dateOf(birth_date), imo = given.filter(g => g.kind === 'imo').map(g => imoOf(g.value))[0]
  // The time asked about: a day, a month or a year, from its first to its last day.
  const asOf = as_of && { from: as_of + '-01-01'.slice(as_of.length - 4), day: as_of + '-12-31'.slice(as_of.length - 4) }, during = as_of && `${as_of.length === 10 ? 'on' : 'in'} ${as_of}`

  const row = (p, name, score, extra = {}) => ({ name: p.names[0].n, matched_name: name, list: p.list, uid: p.uid, type: p.type, programs: p.programs, listing_date: p.date, match_score: Math.round(score * 100) / 100, ...extra })
  // An IMO number belongs to a ship or a shipping company: another document can have the same digits.
  const holds = (g, p) => g.kind !== 'imo' && !/^IMO/i.test(g.value) || p.type === 'vessel' || p.ids.some(id => /^IMO/i.test(id) && idKey(id) === idKey(g.value))
  const fits = p => !['different', 'near'].includes(dobCheck(dob, p.dob)), parts = n => core(tokens(n)).map(fold)
  // A document number of a person or company given by name needs that name too: two words of it, or the only one if the listed name is one word.
  const named = p => names.some(n => p.names.some(m => { const x = parts(n), y = parts(m.n); return x.filter(t => y.includes(t)).length >= Math.min(2, x.length, parts(p.names[0].n).length) }))
  // Entries OFAC has removed, the last one at the end: found by the exact identifier, or by the full name unless the birth date, legal form or IMO number speaks against it.
  const removals = () => {
    if (!wantAll && !wantOfac) return { all: [] }
    for (const g of given) {
      const all = (db.goneIds.get(idKey(g.value)) ?? []).filter(p => holds(g, p) && (g.kind !== 'other' || !names.length || fits(p) && named(p)))
      if (all.length) return { all, sure: true, by: g.value, others: 0 }
    }
    for (const n of names) {
      const hits = (db.goneNames.get(goneKey(n)) ?? []).filter(({ party: p, n: m }) => fits(p) && !otherForm(n, m) && !(imo && p.type === 'vessel' && p.ids.some(imoOf) && !p.ids.some(id => imoOf(id) === imo)))
      const found = [...new Set(hits.map(h => h.party))], all = found.filter(p => sameEntry(p, found.at(-1)))
      if (all.length) return { all, sure: Boolean(dob?.d) && all.some(p => dobCheck(dob, p.dob) === 'same'), others: found.length - all.length }
    }
    return { all: [] }
  }
  // Whether a removed entry was on the list in the time asked about. OFAC's own dates are those of the removal and, in the change records (with an entry number), of the listing; that one stays the first when OFAC removes an entry and lists it again.
  const state = (q, all) => {
    if (q.removed <= asOf.from || q.date && q.date > asOf.day) return 'out'
    if (q.removed <= asOf.day) return 'in'
    const gap = q.date && all.find(r => r !== q && r.removed > q.date && r.removed <= asOf.from && !(r.again <= asOf.day))
    return gap?.again ? 'out' : q.uid && q.date && !gap ? 'in' : 'maybe'
  }
  const then = all => {
    for (const want of asOf ? ['in', 'maybe'] : []) { const q = all.findLast(q => state(q, all) === want); if (q) return { q, state: want } }
    return null
  }
  // When OFAC took a current entry off its list before the end of the time asked about, whatever name or number the question uses. `gap` if it was off all that time, `cut` if for a part of it.
  const breaks = r => {
    const party = r.list === 'OFAC SDN' && db.parties.find(p => p.uid === r.uid && p.list === r.list); if (!party) return {}
    const found = [...party.ids.flatMap(id => db.goneIds.get(idKey(id)) ?? []), ...party.names.filter(n => !n.w).flatMap(n => (db.goneNames.get(goneKey(n.n)) ?? []).filter(h => !otherForm(n.n, h.n)).map(h => h.party))]
    const all = found.filter(q => sameEntry(party, q) && (!q.uid || q.uid === party.uid) && q.removed > r.listing_date && q.removed <= asOf.day && !(q.again <= asOf.from))
    const gap = all.find(q => q.removed <= asOf.from && !(q.again <= asOf.day))
    return gap ? { gap } : { cut: all[0] }
  }
  const off = q => `removed ${q.removed}${q.again ? `, added again ${q.again}` : ''}`
  const finish = (verdict, rows, subject, why = '') => {
    const { all, sure, by, others } = verdict === 'match' ? { all: [] } : removals(), p = all.at(-1), past = then(all), who = by ?? subject
    const more = others ? ` ${others} other removed ${others === 1 ? 'entry has' : 'entries have'} this name.` : ''
    const about = q => { const x = [q.programs.length && `programme ${q.programs.join(', ')}`, q.date && (q.uid ? `listed ${q.date}` : `added ${q.date} by OFAC's yearly files`)].filter(Boolean).join(', '); return x && ` (${x})` }
    const rest = { missing: uncovered.map(x => `${x} sanctions data`), removed: all.map(q => ({ name: q.names[0].n, list: q.list, uid: q.uid, programs: q.programs, listing_date: q.uid ? q.date : null, removal_date: q.removed })) }
    if (past && !today && verdict === 'no_match') {
      const { q, state } = past, name = q.names[0].n, one = [row(q, who, 1, { listing_date: q.uid ? q.date : null, removal_date: q.removed })]
      const listedNow = why.includes('listed now') ? why : ` It is not on the lists checked now.${why}`
      const alone = sure ? '' : ` This rests on the name alone; confirm it with ${q.type === 'individual' ? 'a date of birth' : 'an address or registration number'}.`
      if (state === 'in') return answered(`Match ${during}: "${who}" was ${name} on the ${q.list} list${about(q)}.${q.date > asOf.from ? ` That listing began within the time asked about, on ${q.date}.` : ''} OFAC removed it on ${q.removed}.${listedNow}${alone}${more}${uncheckedNote}`, { verdict: 'match', matched: true, matches: one, name: who, lists: ['OFAC SDN'], match_score: 1, ...rest }, covered, source)
      if (q.date) return answered(`Possible match ${during}, needs review: OFAC's yearly files show ${sure ? '' : 'an entry of this name, '}${name}${sure ? '' : ','} added on ${q.date} and removed on ${q.removed}. The two notices are linked here by the name only.${listedNow}${more}${uncheckedNote}`, { verdict: 'possible_match', matched: false, matches: one, name: who, lists: ['OFAC SDN'], match_score: 1, ...rest }, covered, source)
      return unknown(`OFAC removed ${sure ? `"${who}"` : 'an entry of this name'}, ${name}, from the ${q.list} list on ${q.removed}, but since when it was listed is not known here, so it cannot be told whether it was listed ${during}.${listedNow}${uncheckedNote}`, ['the date of listing'])
    }
    if (p) {
      why += ` ${sure ? by ? `"${by}"` : 'It' : `An entry of this name, ${p.names[0].n},`} was on the ${p.list} list${sure ? ` as ${p.names[0].n}` : ''}${about(p)} and was removed on ${p.removed}.`
      if (!sure && p.type === 'individual') why += ' The name alone does not show that it is the same person.'
      why += more
      if (past) why += past.state === 'in' ? ` It was listed ${during}.` : ` Whether it was listed ${during} needs checking.`
    } else if (asOf && verdict === 'no_match' && !why.includes('OFAC removed it')) {
      const limits = [(wantAll || wantOfac) && (!db.goneThrough ? "OFAC's removals could not be checked" : !identifiers.length && names.every(n => !goneKey(n)) ? "OFAC's removals are not checked for a name of one word" : "OFAC's removals are checked from 2005 on, by exact name or number only"), (wantAll || wantUn || wantEu) && 'removals by the UN and the EU are not covered'].filter(Boolean).join(', and ')
      why += ` ${limits[0].toUpperCase()}${limits.slice(1)}, so an entry removed since ${as_of} may be missing.`
    }
    if (verdict === 'match' && asOf && !today && rows.every(r => r.listing_date > asOf.from)) why = ` The listing began within the time asked about, on ${rows.map(r => r.listing_date).sort()[0]}.${why}`
    if (verdict === 'match' && asOf && !today) {
      const cuts = rows.map(r => breaks(r).cut).find(Boolean); if (cuts) why = ` It was not on the OFAC SDN list all that time: ${off(cuts)}.${why}`
      if (given.some(g => g.kind === 'wallet')) why += " The listing date is the entry's; OFAC may have added this address to it later."
    }
    const top = rows[0]
    const text = verdict === 'match' ? `Match: "${subject}" is ${top.name} on the ${[...new Set(rows.map(r => r.list))].join(' and ')} list (programme ${top.programs.join(', ') || 'not stated'}, listed ${top.listing_date ?? 'date not given'}, entry ${top.uid}).`
      : verdict === 'possible_match' && rows === other ? `Possible match, needs review: the number ${top.matched_name} belongs to ${top.name} on the ${top.list} list (listed ${top.listing_date ?? 'date not given'}), but the question gives it for "${subject}". The name, the number or the date of birth needs checking.`
      : verdict === 'possible_match' ? `Possible match, needs review: "${subject}" resembles ${top.matched_name}${top.matched_name === top.name ? '' : ` (${top.name})`} on the ${top.list} list (${Math.round(top.match_score * 100)}% similar, listed ${top.listing_date ?? 'date not given'}).`
        : `No match for "${subject}" on the lists checked.`
    return answered(text + why + uncheckedNote, { verdict, matched: verdict === 'match', matches: rows, name: subject, lists: ['OFAC SDN', 'OFAC Consolidated', 'UN Security Council', 'EU Consolidated'].filter(list => inScope({ list })), match_score: top?.match_score ?? 0, ...rest }, covered, source)
  }

  // A current match, for a question about a past time: the rows that were listed then, or the answer if there were none.
  const onDay = (rows, subject) => {
    const listed = rows.filter(r => r.listing_date && r.listing_date <= asOf.day), kept = listed.filter(r => !breaks(r).gap), q = listed.map(r => breaks(r).gap).find(Boolean)
    if (kept.length) return { rows: kept }
    if (q?.again) return { answer: finish('no_match', [], subject, ` The name is listed now, but not ${during}: OFAC removed it on ${q.removed} and added it again on ${q.again}.`) }
    if (q) return { answer: unknown(`"${subject}" is listed now, but OFAC removed an entry of the same name, ${q.names[0].n}, on ${q.removed}, and since when it is listed again is not known here, so it cannot be told whether it was listed ${during}.`, ['the date of listing']) }
    if (rows.some(r => !r.listing_date)) return { answer: unknown(`"${subject}" is listed now, but the ${rows.find(r => !r.listing_date).list} list does not say since when, so it cannot be told whether it was listed ${during}.`, ['the date of listing']) }
    return { answer: finish('no_match', [], subject, ` The name is listed now, but only since ${rows[0].listing_date}, after ${as_of}.`) }
  }

  let other // the holder of a number that is listed under another name than the one given
  for (const g of given) {
    const id = g.value
    const hit = db.ids.get(id.replace(/^(?:IMO|MMSI)\s*/i, '').replace(/\s/g, '').toLowerCase())?.filter(p => inScope(p) && holds(g, p))
    if (hit?.length && g.kind === 'other' && names.length && !hit.some(p => named(p) && fits(p))) { other ??= hit.map(p => row(p, id, 1)).filter(r => !asOf || today || r.listing_date && r.listing_date <= asOf.day); continue }
    if (hit?.length) {
      const all = hit.map(p => row(p, id, 1)), { rows, answer } = asOf && !today ? onDay(all, id) : { rows: all }
      return answer ?? finish('match', rows, id)
    }
  }
  // "TW5NEa...oiZ2F5": an address shortened for display.
  const short = given.map(g => g.value.match(/^([A-Za-z0-9]{4,})(?:\.{2,}|…)([A-Za-z0-9]{4,})$/)).find(Boolean)
  if (short) {
    const like = [...db.ids].filter(([id]) => id.length > 20 && id.startsWith(short[1].toLowerCase()) && id.endsWith(short[2].toLowerCase())).flatMap(([id, ps]) => ps.filter(inScope).map(p => row(p, id, 0.9)))
    return like.length ? finish('possible_match', like, short[0], ' Only the start and end of the address are given and both agree; the full address is needed to be sure.')
      : unknown(`"${short[0]}" is shortened. No listed address starts and ends like that, but the full address is needed for a firm answer.`, ['the full wallet address'])
  }
  const wrong = given.find(g => g.kind === 'wallet' && badWallet(g.value))
  if (wrong) return invalid(`"${wrong.value}" is not a valid wallet address.`, ['a valid wallet address'])
  const ship = given.find(g => g.kind === 'imo' && !/^(?:IMO)?\D*\d{7}$/i.test(g.value))
  if (ship && !names.length) return invalid(`"${ship.value}" is not a valid IMO number: it needs seven digits.`, ['a valid IMO number'])
  if (!names.length && identifiers.length) return finish('no_match', [], identifiers[0], ' Only the exact identifier was checked, not who controls it.')
  if (!names.length) return unknown('No name or wallet to screen was given.', ['the name or wallet address to screen'])

  // "Bank Sepah of Iran" is also tried as "Bank Sepah", and "Kim Jong Un, DPRK leader" as "Kim Jong Un". It counts as the same party only if it is a person or the listing mentions one of the added words.
  const tries = names.flatMap(subject => {
    const m = subject.match(/^(.+?)(?:\s+of\s+|\s*,\s*|\s*\(\s*)(\p{L}[\p{L} ]+?)\s*\)?$/u)
    return [{ subject }, ...(m && forms(m[1]).length ? [{ subject: m[1] }] : m && core(tokens(m[1])).length > 1 ? [{ subject: m[1], place: m[2].toUpperCase().split(' ').filter(w => w.length > 3) }] : [])]
  })
  let best = null
  for (const { subject, place } of tries) {
    const st = core(tokens(subject)), sf = st.map(fold), sv = st.map(t => fold(t.replace(/^w/, 'v'))); if (!st.length) continue
    const found = new Map()
    for (const rec of db.names) {
      if (!inScope(rec.party)) continue
      if (rec.t.length === 1 && st.length > 1) continue
      const r = pairScore(st, sf, sv, rec); if (!r) continue
      const exact = r.score === 1, person = rec.party.type === 'individual'
      let v = null
      if (exact) v = st.length === 1 && (person || rec.weak || rec.party.type === 'vessel') || otherForm(subject, rec.n) ? 'possible_match' : 'match'
      else if (r.subjectCovered && r.worst === 1 && st.length >= 2 && rec.t.length - st.length === 1) v = !person && (otherForm(subject, rec.n) || ![rec.t[0], rec.t.at(-1)].some(t => GENERIC.has(t) && !st.includes(t))) ? 'possible_match' : 'partial'
      else if (r.score >= 0.86 && r.full && st.length >= 2) v = 'possible_match'
      else if (r.subjectCovered && r.worst >= 0.88 && st.length >= 2 && rec.t.length - st.length === 1) v = 'possible_match'
      else if (r.score >= 0.86 && st.length === 1 && !person && st[0].length > 5) v = 'possible_match'
      const d = dobCheck(dob, rec.party.dob), old = found.get(rec.party)
      // The full date of birth agreeing supports a looser spelling of the name.
      if (!v && d === 'same' && dob.d && r.subjectCovered && st.length >= 2 && r.score >= 0.75) v = 'possible_match'
      if (!v) continue
      // Another ship of the same name: the IMO number stays with one hull.
      const hull = imo && rec.party.type === 'vessel' && rec.party.ids.map(imoOf).find(Boolean)
      if (hull) { found.set(rec.party, { v: 'no_match', score: r.score, rec, hull }); continue }
      if (d === 'different') { found.set(rec.party, { v: 'no_match', score: r.score, rec, d }); continue }
      if (d === 'same' && v !== 'match' && (r.score >= 0.78 || dob.d && r.subjectCovered && st.length >= 2 && r.worst >= 0.9)) v = 'match'
      const above = (ORDER[v] - ORDER[old?.v]) || (r.score - old?.score)
      if (!old || above > 0) found.set(rec.party, { v, score: r.score, rec, d })
    }
    const partial = [...found].filter(([, x]) => x.v === 'partial').map(([p]) => p), others = partial.filter(p => p !== partial[0] && !sameParty(p, partial[0]) && [...core(tokens(p.names[0].n))].sort().join(' ') !== [...core(tokens(partial[0].names[0].n))].sort().join(' '))
    const sole = !others.length && ![...found.values()].some(y => y.v === 'match')
    for (const x of found.values()) if (x.v === 'partial') x.v = sole ? 'match' : 'possible_match'
    // The same party on another list, found there only by a weaker alias or a looser spelling.
    const sure = [...found].filter(([, x]) => x.v === 'match').map(([p]) => p)
    for (const [p, x] of found) if (x.v === 'possible_match' && sure.some(q => sameParty(p, q))) x.v = 'match'
    // A name that several people on one list have cannot tell which of them is meant, or whether it is any.
    const people = [...found].filter(([p, x]) => x.v === 'match' && p.type === 'individual')
    const shared = !dob && people.some(([p], i) => people.some(([q], j) => j > i && family(p) === family(q)))
    if (shared) for (const [, x] of people) x.v = 'possible_match'
    const live = [...found].filter(([, x]) => x.v !== 'no_match'), clash = [...found].filter(([, x]) => x.v === 'no_match')
    const verdict = live.some(([, x]) => x.v === 'match') ? 'match' : live.length ? 'possible_match' : 'no_match'
    const pick = live.filter(([, x]) => x.v === verdict).sort((a, b) => b[1].score - a[1].score || (b[0].names[0].n === b[1].rec.n) - (a[0].names[0].n === a[1].rec.n)).slice(0, 10)
    if (place && verdict !== 'match') continue
    const tied = !place || pick.some(([p]) => p.type === 'individual' || place.some(w => p.programs.some(x => x.includes(w)) || p.names.some(n => n.n.toUpperCase().includes(w))))
    const cand = { verdict: tied ? verdict : 'possible_match', subject, rows: pick.map(([p, x]) => row(p, x.rec.n, x.score, x.d && { date_of_birth: x.d })), clash, shared, found: pick.map(([p, x]) => [p, { match_score: x.score }]) }
    if (!best || RANK[cand.verdict] > RANK[best.verdict]) best = cand
  }
  if (!best) return unknown('No name or wallet to screen was given.', ['the name or wallet address to screen'])
  let before = ''
  if (asOf && today && best.verdict === 'match') {
    const first = [...new Map(best.rows.map(r => [r.list, r])).values()], { all } = removals(), past = then(all)
    before = ` ${during[0].toUpperCase()}${during.slice(1)}: ${first.map(r => {
      if (!r.listing_date) return `not known for the ${r.list} list (it gives no listing date)`
      if (r.listing_date <= asOf.day) {
        const { gap, cut } = breaks(r)
        return gap?.again ? `not on the ${r.list} list (${off(gap)})` : gap ? `not certain for the ${r.list} list (an entry of this name was removed on ${gap.removed}; listed ${r.listing_date})` : `already on the ${r.list} list (listed ${r.listing_date}${cut ? `; ${off(cut)}` : ''})`
      }
      const q = r.list === 'OFAC SDN' && past?.q
      if (q && past.state === 'in') return `on the ${r.list} list (removed ${q.removed}, listed again ${r.listing_date})`
      return q ? `not certain for the ${r.list} list (an entry of this name was removed on ${q.removed}; listed ${r.listing_date})` : `not yet on the ${r.list} list (listed ${r.listing_date})`
    }).join(', ')}.`
  } else if (asOf && best.verdict === 'match') {
    const { rows, answer } = onDay(best.rows, best.subject)
    if (answer) return answer
    best.rows = rows
  }
  // The same party's entries on the other lists, which may spell or write the name another way.
  if (best.verdict === 'match') for (const [p, r] of best.found) for (const n of p.names) for (const { party } of db.exact.get([...core(tokens(n.n))].sort().join(' ')) ?? [])
    if (inScope(party) && !best.rows.some(x => family(x) === family(party)) && (!asOf || today || party.date && party.date <= asOf.day) && sameParty(party, p)) best.rows.push(row(party, n.n, r.match_score))
  const top = best.rows[0]
  const why = best.verdict === 'possible_match' && best.shared ? ' More than one listed person has this name, so a date of birth or another detail is needed.' : best.verdict === 'possible_match' && top.type === 'vessel' && !imo ? ' Ships often share a name, so the IMO number is needed.'
    : best.verdict === 'no_match' && best.clash[0]?.[1].hull ? ` The listed ship ${best.clash[0][0].names[0].n} is another one: its IMO number is ${best.clash[0][1].hull}.`
    : best.verdict === 'no_match' && best.clash.length ? ` The name resembles ${best.clash[0][0].names[0].n}, but the listed date of birth (${best.clash[0][0].dob.map(d => d[0] === d[1] ? d[0] : d[0].slice(0, 4)).join(', ')}) does not fit.` : ''
  const notSdn = wantOfac && best.verdict === 'match' && best.rows.every(r => r.list !== 'OFAC SDN') ? ' It is not on the OFAC SDN list.' : ''
  if (best.verdict !== 'match' && other?.length) return finish('possible_match', other, best.subject)
  const byName = best.verdict === 'match' && !identifiers.length && !best.rows.some(r => r.date_of_birth) ? ` This rests on the name alone; confirm it with ${top.type === 'individual' ? 'a date of birth' : 'an address or registration number'}.` : ''
  return finish(best.verdict, best.rows, best.subject, why + before + notSdn + byName)
}

export const sanctions = {
  effort: 'low',
  schema: S.obj({ topic: S.one('screening', 'other'), names: S.list(S.text), identifiers: S.list(S.obj({ kind: S.one('wallet', 'imo', 'other'), value: S.text })), birth_date: S.maybeText, other_birth_date: S.maybeText, other_parties: S.list(S.text), as_of: S.maybeText, today: { type: 'boolean' }, lists: S.list(S.one('OFAC', 'UN', 'EU')), other_lists: S.list(S.text) }),
  guide: `Service: screens a person, organisation, vessel or wallet against the OFAC (SDN and Consolidated), UN Security Council and EU consolidated sanctions lists.
- topic: "screening" if the question asks whether someone or something is sanctioned, listed, blocked or designated, or asks for a list entry's details, even if no name is given; also when a party is only named to be checked or looked at, or is given as bare data such as JSON, even if sanctions are not mentioned; "other" for anything else.
- names: the party to screen, or the first one if there are several different parties, spelled as written, without titles, birth details, nationality or address. If the question gives aliases or a second spelling of the same party, add each. Write "SURNAME, Given" as written. A sentence, note or instruction is never a name, and neither is a list, authority or the person asking.
- other_parties: every further, different party to screen, spelled as written, its legal form included; never an alias of the first one, nor a party mentioned only as background. Else empty.
- identifiers: wallet addresses, IMO, passport, registration or tax numbers of that party, malformed ones included. value is copied exactly as written; kind is "wallet" for a crypto address on any chain, "imo" for a ship number, else "other".
- birth_date: YYYY-MM-DD if the full date is given, else YYYY, else null. Use a stated day/month order.
- other_birth_date: a second, different date of birth the question gives for the same person, in the same form, else null.
- as_of: the past date the question asks about ("was X listed as of ..."), YYYY-MM-DD, YYYY-MM if only the month is given, or YYYY, else null.
- today: true if the question asks whether the party is listed now, also when it asks about a past date as well; false if it asks about a past date only.
- lists: "OFAC" if the question names OFAC, the SDN list, the US Treasury or US sanctions; "UN" if it names the UN or Security Council; "EU" if it names the EU, the European Union or its consolidated list. All three if the question asks about sanctions or lists in general and only adds another list ("is X sanctioned? Check the UK list too"). Empty if it names no list, or only others.
- other_lists: any other list the question asks for, as written (UK, OFSI, SECO, Interpol), else empty.`,
  check: (f, q) => {
    const s = [...f.names, ...f.other_parties, ...f.identifiers.map(i => i.value), ...f.other_lists].find(x => !inText(x, q)); if (s) return `"${s}" is not in the question`
    for (const d of [f.birth_date, f.other_birth_date, f.as_of]) if (d !== null && !(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(d) && (q.includes(d.slice(0, 4)) || q.includes(d.slice(2, 4))))) return `date ${d} is not in the question`
    return null
  },
  key: f => { const { status, verdict, matches, parties, missing } = run(f); return JSON.stringify([status, verdict, matches?.map(m => m.uid).sort(), parties?.map(p => [p.name.toLowerCase(), p.verdict].join()).sort(), missing?.length > 0]) },
  run
}
