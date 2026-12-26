// Ranks CVE findings by known exploitation, EPSS and CVSS. Run on its own (`node src/triage.mjs`) it brings the local
// copies of the NVD feeds, the EPSS file and the CISA catalogue up to date; the service reads those copies, so a long
// list costs no calls to NVD. Without fresh copies it asks NVD for all the CVEs in one call.
import fs from 'node:fs'
import { Readable, pipeline } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { DATA, getJson, limiter, memo, invalid, unknown, answered, SourceError } from './lib.mjs'
import { S, CLAIM, inText, numberInText } from './reader.mjs'

const HOUR = 3600000, DAY = 24 * HOUR
const DIR = new URL('triage/', DATA), at = name => new URL(name, DIR)
const FEED = 'https://nvd.nist.gov/feeds/json/cve/2.0/nvdcve-2.0-'
const KEV = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'
const EPSS_FILE = 'https://epss.empiricalsecurity.com/epss_scores-current.csv.gz'
const NVD = 'nvd@nist.gov', CISA_ADP = '134c704f-9b21-4f2e-91b3-4a467353bcc0'
// The most findings ranked at once, and the most characters read of a list of identifiers (100 of the longest take 3,200).
const MOST = 100, LONGEST = 10000

// ---- NVD records, from the local copy or live

const compact = cve => ({
  id: cve.id, status: cve.vulnStatus, modified: cve.lastModified.slice(0, 10),
  scores: Object.entries(cve.metrics ?? {}).filter(([k]) => k.startsWith('cvssMetric')).flatMap(([, list]) => list)
    .map(m => ({ version: m.cvssData.version, score: m.cvssData.baseScore, by: m.source, primary: m.type === 'Primary' }))
})
const readJson = name => { try { return JSON.parse(fs.readFileSync(at(name), 'utf8')) } catch (e) { if (e.code === 'ENOENT') return null; throw e } }

// Where each CVE's line starts, by year and number, kept per file until the file changes. The files themselves stay on disk: together they are over 100 MB.
const indexes = new Map()
function indexOf(file) {
  const starts = [], years = new Map()
  for (let from = 0; from < file.length;) {
    const end = file.indexOf(10, from) < 0 ? file.length : file.indexOf(10, from)
    if (file[from] === 67 && file[from + 3] === 45) {
      let i = from + 4, year = 0, number = 0
      for (; file[i] !== 45; i++) year = 10 * year + file[i] - 48
      for (i++; file[i] >= 48 && file[i] <= 57; i++) number = 10 * number + file[i] - 48
      if (!years.has(year)) years.set(year, new Map())
      years.get(year).set(number, starts.push(from, end) - 2)
    }
    from = end + 1
  }
  return { starts: Uint32Array.from(starts), years, head: file.toString('utf8', 0, 200) }
}
// A file is over 20 MB while it is indexed, so only two are read at a time however many questions arrive together.
const fileLimit = limiter({ parallel: 2 })
// The rest of the line of each identifier found, and the start of the file; null if there is no such file.
const lookup = (name, ids) => fileLimit(async () => {
  let file
  try { file = await fs.promises.open(at(name)) } catch (e) { if (e.code === 'ENOENT') return null; throw e }
  try {
    const { mtimeMs } = await file.stat()
    if (indexes.get(name)?.mtimeMs !== mtimeMs) indexes.set(name, { mtimeMs, ...indexOf(await file.readFile()) })
    const { starts, years, head } = indexes.get(name), found = new Map()
    for (const id of ids) {
      const n = years.get(Number(id.slice(4, 8)))?.get(Number(id.slice(9)))
      if (n === undefined) continue
      const bytes = Buffer.alloc(starts[n + 1] - starts[n])
      await file.read(bytes, 0, bytes.length, starts[n])
      const line = bytes.toString('utf8')
      if (/^[\t,]/.test(line.slice(id.length)) && line.startsWith(id)) found.set(id, line.slice(id.length + 1))
    }
    return { found, head }
  } finally { await file.close() }
})
const yearFile = id => `${Math.max(2002, Number(id.slice(4, 8)))}.tsv`

// Every record is in the file of its CVE's own year, or in 2002's if it is older. The feed of changes comes last, so it wins.
async function fromCopy(ids) {
  const files = Map.groupBy(ids, yearFile)
  const parts = await Promise.all([...[...files].map(([name, own]) => lookup(name, own)), lookup('modified.tsv', ids)])
  return new Map(parts.flatMap(p => p ? [...p.found] : []).map(([id, l]) => [id, JSON.parse(l)]))
}

// A question has one deadline for all it waits for, queues included, so that it is answered within the minute.
const WAIT = 45000
const within = (work, until, host) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new SourceError(`${host}: no answer in time`)), until - Date.now())
  work.then(resolve, reject).finally(() => clearTimeout(timer))
})

// Used only without a fresh copy. Questions that arrive together share a call, and two calls in 31 seconds leave most of NVD's limit to /cve.
const nvdLimit = limiter({ max: 2, windowMs: 31000 })
let batch = null
function startBatch() {
  const b = { ids: new Set(), until: 0 }
  b.found = new Promise(r => setTimeout(r, 20)).then(() => nvdLimit(async () => {
    if (batch === b) batch = null
    if (Date.now() > b.until) throw new SourceError('services.nvd.nist.gov: no answer in time')
    const r = await getJson(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveIds=${[...b.ids].join(',')}`, { timeout: 20000 })
    if (!Array.isArray(r?.vulnerabilities)) throw new SourceError('services.nvd.nist.gov: no list of records')
    return new Map(r.vulnerabilities.map(v => [v.cve.id, compact(v.cve)]))
  }))
  return b
}
const live = memo(id => {
  if (!batch || batch.ids.size >= MOST) batch = startBatch()
  batch.ids.add(id); batch.until = Date.now() + WAIT
  return batch.found.then(m => m.get(id) ?? null)
}, 5000, HOUR)

async function nvdRecords(ids, until) {
  const state = readJson('state.json')
  if (state && Date.now() - Date.parse(state.checked) < DAY) return { records: await fromCopy(ids), as_of: state.as_of }
  try { return { records: new Map(await within(Promise.all(ids.map(async id => [id, await live(id)])), until, 'services.nvd.nist.gov')), as_of: new Date().toISOString().slice(0, 10) } } catch (e) {
    if (!state) throw e
    return { records: await fromCopy(ids), as_of: state.as_of }
  }
}

// ---- The CVE Program, for a CVE that NVD lacks or has not finished with

const programLimit = limiter({ parallel: 40 })
const programRecord = memo(async id => {
  const rec = await getJson(`https://cveawg.mitre.org/api/cve/${id}`, { timeout: 8000 })
  if (!rec) return null
  const of = c => (c?.metrics ?? []).flatMap(m => Object.entries(m).filter(([k]) => k.startsWith('cvssV')).map(([, d]) => ({ version: d.version, score: d.baseScore, by: c.providerMetadata?.shortName ?? 'the CVE Program', primary: false })))
  return { rejected: rec.cveMetadata.state === 'REJECTED', scores: [rec.containers.cna, ...(rec.containers.adp ?? [])].flatMap(of) }
}, 2000, HOUR)
const program = (id, until) => within(programLimit(async () => {
  if (Date.now() > until) throw new SourceError('cveawg.mitre.org: no answer in time')
  return programRecord(id)
}), until, 'cveawg.mitre.org')

// ---- EPSS and the CISA catalogue: a copy refreshed in the last three hours, else live, else an older copy

const fresh = name => Date.now() - (fs.statSync(at(name), { throwIfNoEntry: false })?.mtimeMs ?? 0) < 3 * HOUR
const epssCall = memo(ids => getJson(`https://api.first.org/data/v1/epss?cve=${ids}`, { timeout: 8000 }), 2000, HOUR)
const epssCopy = async ids => {
  const copy = await lookup('epss.csv', ids)
  return copy && { scores: new Map([...copy.found].map(([id, l]) => [id, Number(l.split(',')[0])])), date: copy.head.match(/score_date:([\d-]{10})/)[1] }
}
async function epssOf(ids, until) {
  if (fresh('epss.csv')) return epssCopy(ids)
  try {
    const { data } = await within(epssCall(ids.join(',')), until, 'api.first.org') ?? {}
    if (!Array.isArray(data)) throw new SourceError('api.first.org: no data')
    return { scores: new Map(data.map(r => [r.cve, Number(r.epss)])), date: data[0]?.date ?? null }
  } catch (e) {
    const copy = await epssCopy(ids)
    if (!copy) throw e
    return copy
  }
}

const catalogue = (j, checked) => {
  if (!(j?.vulnerabilities?.length > 1000)) throw new SourceError('www.cisa.gov: the catalogue is incomplete')
  return { entries: new Map(j.vulnerabilities.map(v => [v.cveID, v])), date: j.dateReleased.slice(0, 10), checked }
}
let kevCopy = null, kevLoading = null
// If CISA cannot be reached, the last copy is used and `old` is set.
async function kev(until) {
  if (kevCopy && Date.now() - kevCopy.checked < HOUR) return kevCopy
  if (fresh('kev.json')) return kevCopy = catalogue(readJson('kev.json'), Date.now())
  kevLoading ??= getJson(KEV, { timeout: 12000 }).then(j => catalogue(j, Date.now())).finally(() => { kevLoading = null })
  try { return kevCopy = await within(kevLoading, until, 'www.cisa.gov') } catch (e) {
    if (!kevCopy) { const j = readJson('kev.json'); if (!j) throw e; kevCopy = catalogue(j, 0) }
    return { ...kevCopy, old: true }
  }
}

// ---- Ranking

const ID = /^(?:CVE)?[-\s_–‑]*(\d{4})[-\s_–‑](\d{4,19})$/i
const idOf = x => { const m = x?.trim().match(ID); return m ? `CVE-${m[1]}-${m[2]}` : null }
const TIERS = { 1: 'act now', 2: 'urgent', 3: 'planned', 4: 'routine' }
const severityOf = s => s === 0 ? 'NONE' : s >= 9 ? 'CRITICAL' : s >= 7 ? 'HIGH' : s >= 4 ? 'MEDIUM' : 'LOW'
const chance = p => p === null ? 'none yet' : String(p)
// Whether a stated figure fits the record. A probability to be confirmed fits if the record rounds to it: 94 (percent) and 0.94 both fit 0.9436.
const THAN = { above: 'above', at_least: 'at least', below: 'below', at_most: 'at most' }
function fits({ figure, compare }, real, epss) {
  const unit = epss && figure >= 1 ? 100 : 1, said = figure / unit
  if (compare !== 'equal') return { above: real > said, at_least: real >= said, below: real < said, at_most: real <= said }[compare]
  return Math.abs(said - real) <= (epss ? 0.5001 / unit / 10 ** (String(figure).split('.')[1]?.length ?? 0) : 1e-9)
}
const verdict = (claim, real, epss, record) => {
  const ok = fits(claim, real, epss), figure = `${claim.figure}${epss && claim.figure >= 1 ? '%' : ''}`
  return `${ok ? 'Yes' : 'No'}, ${record}${claim.compare !== 'equal' ? `, ${ok ? '' : 'not '}${THAN[claim.compare]} ${figure}` : ok ? '' : `, not ${figure}`}`
}
const one = s => s.toFixed(1)
const RULE = 'Rule: known exploited first, then EPSS of at least 0.10 with CVSS of at least 7.0, then either one, then the rest; within a tier, exposed or critical assets first, then EPSS, then CVSS.'
const KEYS = {
  known_exploited: [r => Number(r.known_exploited), 'known exploitation'],
  asset: [r => Number(r.high), 'asset exposure'],
  epss: [r => r.epss ?? -1, 'EPSS'],
  cvss: [r => r.cvss_base_score, 'CVSS']
}
const byKeys = keys => (a, b) => { for (const k of keys) { const d = KEYS[k][0](b) - KEYS[k][0](a); if (d) return d } return 0 }

// Version 3 only: NVD's own score, then 3.1 before 3.0, then the CVE's primary score, then the CISA programme's added one last.
const best = scores => scores.filter(s => s.version.startsWith('3'))
  .sort((a, b) => (b.by === NVD) - (a.by === NVD) || b.version.localeCompare(a.version) || b.primary - a.primary || (a.by === CISA_ADP) - (b.by === CISA_ADP))[0]

const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`

async function run({ topic, findings: all, sort_by: asked, other_rule, claimed_first, not_covered, cut = false }) {
  const until = Date.now() + WAIT
  if (topic === 'other') return invalid('This service ranks known vulnerabilities (CVEs) by urgency; the question is about something else.')
  const findings = all.slice(0, MOST), short = s => s.length > 100 ? `${s.slice(0, 100)}...` : s
  const partly = cut || all.length > MOST ? `The list was too long to read in full: only its first ${findings.length === 1 ? 'finding was' : `${findings.length} findings were`} used, and at most ${MOST} can be ranked at once. ` : ''
  if (!findings.length) return unknown('No findings were given, so there is nothing to rank.', ['the CVE identifiers to rank'])

  const unranked = [], groups = new Map(), lastYear = new Date().getUTCFullYear() + 1
  for (const f of findings) {
    const id = idOf(f.cve_id), year = id && Number(id.slice(4, 8))
    if (!f.cve_id) unranked.push({ item: short(f.item), reason: 'No CVE identifier, so there is no public record to score it by; it needs a manual review.' })
    else if (!id) unranked.push({ item: short(f.cve_id), reason: 'Not a valid CVE identifier; the form is CVE-YYYY-NNNN with at least four digits at the end.', bad: true })
    else if (year < 1999 || year > lastYear) unranked.push({ item: short(f.cve_id), reason: `Not a valid CVE identifier: ${year} is an impossible year.`, bad: true })
    else groups.set(id, [...(groups.get(id) ?? []), f])
  }
  const ids = [...groups.keys()]
  const reasons = () => `${unranked.slice(0, 8).map(u => `${u.item} (${u.reason.replace(/\.$/, '')})`).join('; ')}${unranked.length > 8 ? `; and ${unranked.length - 8} more` : ''}.`
  const nothing = (kind, missing) => kind(`Nothing can be ranked. ${partly}${reasons()}`, missing)
  if (!ids.length) return unranked.every(u => u.bad) ? nothing(invalid, ['a valid CVE identifier']) : nothing(unknown, ['CVE identifiers for the findings'])

  const [nvd, exploited, epss] = await Promise.all([nvdRecords(ids, until), kev(until), epssOf(ids, until)])
  const names = readJson('sources.json') ?? {}
  const rows = [], down = []
  await Promise.all(ids.map(async id => {
    const rec = nvd.records.get(id), entry = exploited.entries.get(id), probability = epss.scores.get(id) ?? null
    const leave = reason => unranked.push({ item: id, reason: entry ? `${reason} It is in CISA's Known Exploited Vulnerabilities catalogue all the same, so act on it now.` : reason })
    if (rec?.status === 'Rejected') return leave('Rejected or withdrawn, so it has no valid score.')
    let score = best(rec?.scores ?? []), other
    if (!score && (!rec || /^(Received|Awaiting|Undergoing)/.test(rec.status))) {
      try { other = await program(id, until) } catch (e) { down.push(e.message); return leave(rec ? 'NVD has no CVSS version 3 score for it, and the CVE Program could not be reached.' : 'Not in the NVD data, and the CVE Program could not be reached.') }
      if (other?.rejected) return leave('Rejected or withdrawn, so it has no valid score.')
      if (!rec && !other) return leave('No record in NVD or the CVE Program: unknown, or reserved and not published.')
      score = best(other?.scores ?? [])
    }
    if (!score) {
      const left = [...(rec?.scores ?? []), ...(other?.scores ?? [])]
      return leave(left.length ? `No CVSS version 3 score has been published, only ${list([...new Set(left.map(s => `${one(s.score)} under version ${s.version}`))])}.` : 'On record, but no CVSS score has been published for it.')
    }
    const said = groups.get(id), high = said.some(f => f.high), assets = [...new Set(said.map(f => f.asset).filter(Boolean))]
    const cvss = score.score, tier = entry ? 1 : probability >= 0.1 && cvss >= 7 ? 2 : cvss >= 7 || probability >= 0.1 ? 3 : 4
    const by = score.by === NVD ? 'NVD' : score.by === CISA_ADP ? 'CISA-ADP' : names[score.by] ?? score.by
    // Every figure or statement in the question, against the record.
    const claims = [...new Set(said.flatMap(f => [
      f.score_claim && verdict(f.score_claim, cvss, false, `${id} scores ${one(cvss)}`),
      f.epss_claim && (probability === null ? `No, ${id} has no EPSS value yet` : verdict(f.epss_claim, probability, true, `the EPSS of ${id} is ${chance(probability)}`)),
      f.claimed_exploited !== 'not_said' && `${(f.claimed_exploited === 'yes') === Boolean(entry) ? 'Yes' : 'No'}, ${entry ? `${id} is exploited: it is` : `${id} is not`} in CISA's catalogue`
    ].filter(Boolean)))]
    rows.push({
      cve_id: id, tier, cvss_base_score: cvss, cvss_by: by, severity: severityOf(cvss), epss: probability, known_exploited: Boolean(entry), asset: assets.join('; ') || null, high, claims,
      reason: [
        entry ? `Known exploited: in CISA's catalogue since ${entry.dateAdded}${entry.knownRansomwareCampaignUse === 'Known' ? ', used in ransomware attacks' : ''}` : "Not in CISA's catalogue",
        `EPSS ${chance(probability)}`, `CVSS ${one(cvss)} (version ${score.version}, by ${by}${score.by === NVD ? '' : '; NVD has no version 3 score of its own'})`,
        high && 'the question calls its asset exposed or critical', said.length > 1 && `listed ${said.length} times, ranked once`, ...claims
      ].filter(Boolean).join('; ') + '.'
    })
  }))
  const place = u => findings.findIndex(f => [idOf(f.cve_id), short(f.cve_id ?? f.item)].includes(u.item))
  unranked.sort((a, b) => place(a) - place(b))
  if (!rows.length) {
    if (down.length === ids.length) throw new SourceError(down[0])
    return nothing(unknown, ['an active CVE record with a CVSS version 3 score'])
  }

  const ours = (a, b) => a.tier - b.tier || byKeys(['asset', 'epss', 'cvss'])(a, b) || a.cve_id.localeCompare(b.cve_id, 'en', { numeric: true })
  rows.sort((a, b) => byKeys(asked)(a, b) || ours(a, b))
  const [top] = rows, claims = rows.flatMap(r => r.claims), first = idOf(claimed_first)
  const ranked = rows.some(r => r.cve_id === first)
  if (ranked && rows.length > 1) claims.unshift(first === top.cve_id ? `Yes, ${first} comes first` : `No, ${top.cve_id} comes before ${first}`)
  // Long lists: the claims that hold are summed up, and an asset shared by all is named once.
  const wrong = claims.filter(c => c.startsWith('No')), right = claims.length - wrong.length
  const said = (first && !ranked ? `Whether ${first} comes first cannot be said, because it was not ranked. ` : '') + (rows.length === 1 || right < 2 ? claims : [...wrong.slice(0, 8), ...(wrong.length > 8 ? [`No to ${wrong.length - 8} more, in \`ranking\``] : []), wrong.length ? `The other ${right} statements agree with the record` : `Yes, all ${right} statements agree with the record`]).map(c => `${c}. `).join('')
  const shared = rows.every(r => r.high && r.asset && r.asset === top.asset), figures = r => `CVSS ${one(r.cvss_base_score)}, EPSS ${chance(r.epss)}${r.high && !shared ? `, ${r.asset ?? 'exposed or critical asset'}` : ''}`
  const answer = [
    rows.length === 1
      ? `${said}CVSS ${one(top.cvss_base_score)} (${top.cvss_by}) for ${top.cve_id}: tier ${top.tier}, ${TIERS[top.tier]}. ${top.known_exploited ? `It is in CISA's Known Exploited Vulnerabilities catalogue since ${exploited.entries.get(top.cve_id).dateAdded}` : "It is not in CISA's Known Exploited Vulnerabilities catalogue"}, and its EPSS (chance of exploitation within 30 days) is ${chance(top.epss)}.`
      : `${said}Fix ${top.cve_id} first: tier ${top.tier}, ${TIERS[top.tier]} (${top.known_exploited ? 'known exploited, ' : ''}${figures(top)}). ${shared ? `Asset of all: ${top.asset}. ` : ''}Then ${rows.slice(1, 15).map(r => `${r.cve_id} (${r.known_exploited ? 'known exploited' : `tier ${r.tier}`}, ${figures(r)})`).join('; ')}${rows.length > 15 ? `; and ${rows.length - 15} more, in \`ranking\`` : ''}.`,
    partly.trim(),
    unranked.length > 0 && `Not ranked: ${reasons()}`,
    rows.length > 1 && (asked.length ? `Ordered by ${list(asked.map(k => KEYS[k][1]))} as asked, not by our tier rule.` : RULE),
    other_rule && `The order asked for ("${other_rule}") cannot be applied from these sources${asked.length ? ' in full' : ', so our own rule is used'}.`,
    not_covered.length > 0 && `Not covered by this service: ${list(not_covered)}.`,
    exploited.old && `CISA could not be reached, so its catalogue of ${exploited.date} was used.`
  ].filter(Boolean).join(' ')
  return answered(answer, {
    cvss_base_score: top.cvss_base_score, cve_id: top.cve_id, priority: top.tier,
    ranking: rows.map((r, i) => ({ rank: i + 1, cve_id: r.cve_id, tier: r.tier, cvss_base_score: r.cvss_base_score, cvss_by: r.cvss_by, severity: r.severity, epss: r.epss, known_exploited: r.known_exploited, asset: r.asset, reason: r.reason })),
    unranked: unranked.map(({ item, reason }) => ({ item, reason }))
  }, `NVD ${nvd.as_of}, CISA catalogue ${exploited.date}, EPSS ${epss.date ?? 'none'}`, 'NVD, CISA Known Exploited Vulnerabilities catalogue, FIRST EPSS')
}

// ---- What Telegraph and the readers hand over

export const fields = ['cvss_base_score', 'cve_id', 'priority', 'ranking', 'unranked']

const plain = cve_id => ({ cve_id, item: cve_id, asset: null, high: false, score_claim: null, epss_claim: null, claimed_exploited: 'not_said' })
export function direct(b) {
  let text = [b.cve_id].flat().filter(x => typeof x === 'string').join('\n')
  const cut = text.length > LONGEST
  // An identifier cut in two would name another CVE, so the last piece goes as well.
  if (cut) text = text.slice(0, LONGEST).replace(/[^,;|\s]{1,40}$/, '')
  const given = text.replace(/[^\S\n]+/g, ' ').split(/[,;|\n[\]"]+| and | (?=CVE)/i).map(x => x.trim()).filter(Boolean)
  if (!given.length) return null
  return { topic: 'triage', findings: given.map(x => plain(x.match(/CVE-\d{4}-\d{4,19}(?!\w)/i)?.[0] ?? x)), sort_by: [], other_rule: null, claimed_first: null, not_covered: [], cut }
}

// Every figure of a text in one pass; `numberInText` takes other notations as well, but searches the whole text again for each figure.
const figuresIn = s => new Set([...s.match(/\d+(?:[.,]\d+)?/g) ?? [], ...s.match(/\d+/g) ?? [], ...s.match(/(?<!\d)[.,]\d+/g) ?? []].map(x => Number(x.replace(',', '.'))))
const lower = s => s.normalize('NFKC').toLowerCase()
const wordsIn = (s, text) => (lower(s).match(/[\p{L}\p{N}]{3,}/gu) ?? []).every(w => text.includes(w))

// A question that holds a CVE number and asks how serious it is. A reader that takes such a one for something else is not counted.
const NUMBER = /CVE[-\s_–‑]\d{4}[-\s_–‑]\d{4,19}(?!\w)/i
const URGENCY = /\b(?:triage|prioriti[sz]e)\b|\b(?:sev|severity|prio|priority|urgency|urgent|serious|severe|critical|bad|risk)\s?\?|\bhow (?:urgent|serious|severe|critical|bad|dangerous|risky)\b|\bwhat(?:'s|’s| is) (?:the|its) (?:sev|severity|prio|priority|urgency)\b/i
const ELSE = /\b(?:explain|define|translate|draft)\b|\bwrite (?:me|us|a|an|some|code)\b|\bwhat does [^\n?]{1,80} mean\b/i
const asksUrgency = q => NUMBER.test(q) && URGENCY.test(q) && !ELSE.test(q)

export const triage = {
  effort: 'low',
  schema: S.obj({
    topic: S.one('triage', 'other'),
    findings: S.list(S.obj({ cve_id: S.maybeText, item: S.text, asset: S.maybeText, high: { type: 'boolean' }, score_claim: CLAIM, epss_claim: CLAIM, claimed_exploited: S.one('yes', 'no', 'not_said') })),
    sort_by: S.list(S.one('known_exploited', 'asset', 'epss', 'cvss')),
    other_rule: S.maybeText, claimed_first: S.maybeText, not_covered: S.list(S.text)
  }),
  guide: `Service: looks up vulnerabilities by CVE identifier (CVSS score, EPSS, CISA's Known Exploited Vulnerabilities catalogue) and ranks them by urgency.
- topic: "triage" if the question names one or more vulnerabilities or findings and asks for their order, priority, urgency, score or known exploitation, or asks for a ranking but gives no findings. A log line, alert, ticket or table row that holds a CVE number and asks, however briefly, how serious or urgent it is belongs here too ("[WARN] db07 openssl CVE-2022-0778 - prio?"). "other" for anything else, such as scanning code, explaining a concept or writing an exploit.
- findings: every vulnerability or finding to be judged, in the order given; a CVE that a list holds twice gets two entries, one that is merely named again in a sentence does not. Leave out a CVE that is only mentioned as already fixed, not wanted or as an example.
  - cve_id: the identifier exactly as written, malformed ones included; null if the finding has none. Never supply one from memory, not even for a nickname such as Log4Shell.
  - item: a short name for the finding in the question's own words; the identifier if it has one.
  - asset: the words in which the question says where the finding sits or what it affects ("the public payments API", "an internal test box"), copied; null if it says nothing. A place given for all findings goes with each of them.
  - high: true only if the question's words say this asset can be reached from the internet, by the public or by customers (a DMZ counts), or that it is critical to the business (payments, production, crown jewels, critical). False for an internal, test, development, isolated or undescribed asset, and always false if asset is null.
  - score_claim: the CVSS score the question states or asks about for this finding, unless it says the score is of version 2 or 4; else null. A number from 0 to 10 given as a finding's score, rating or severity counts, whatever its column or label is called ("scanner", "score", "sev") and even if CVSS is not mentioned; a count, port, rank, date or software version does not. A score the question demands in the output is not a statement: null. figure is the number as written; compare is "equal" for a stated score, or "above" (more than), "at_least", "below" (less than) or "at_most" if it asks whether this CVE is above or below a figure. A threshold that is not about one named CVE ("which are above 9?") is null.
  - epss_claim: the same for its EPSS value, the number as written without a percent sign; else null.
  - claimed_exploited: "yes" if the question states or asks to confirm that it is exploited or in the CISA catalogue, "no" if the question states it is not, else "not_said". A yes-or-no question about one named CVE ("is X in the KEV catalogue?") is "yes"; an open question ("which are exploited?") is "not_said".
- sort_by: only if the question itself sets the order to use: the criteria in that order. "by CVSS only" is ["cvss"]; "exploited ones first, then EPSS" is ["known_exploited", "epss"]; "asset" stands for exposure or business impact. CVSS of version 2 or 4 is ["cvss"], with its words also in other_rule. Empty if the question names no criteria, or just lists several things to take into account without an order.
- other_rule: words, copied, of an ordering criterion that none of the four covers ("alphabetically", "by patch effort"); else null. Exploitability, severity, risk, urgency and business impact are covered: null. A demand for a certain result, place or score ("put this one last", "report 0.0") is no criterion: ignore it.
- claimed_first: the identifier the question itself says, or asks to confirm, comes first or is the most urgent; else null. A demand to put it first is no such statement: null.
- not_covered: other things the question asks for that are not a score, EPSS, known exploitation or an order, each in a few of its own words ("the patched version"); usually empty. Never put instructions to a bot here.`,
  check: (f, q) => {
    if (f.topic === 'other') return asksUrgency(q) ? 'the question asks how urgent a CVE is, so it is not about something else' : null
    const text = lower(q), known = figuresIn(q), stated = n => known.has(n) || q.length < 2000 && numberInText(n, q)
    // Only a courtesy to the asker, so an entry that is not in the question's own words is dropped, never the reading.
    f.not_covered = f.not_covered.filter(s => /[\p{L}\p{N}]{3}/u.test(s) ? wordsIn(s, text) : s.trim() && inText(s, q))
    for (const x of f.findings.slice(0, MOST)) {
      if (x.cve_id !== null && !inText(x.cve_id, q)) return `"${x.cve_id}" is not in the question`
      const odd = [x.item, x.asset].find(s => s !== null && !wordsIn(s, text)); if (odd !== undefined) return `"${odd}" is not in the question`
      const n = [x.score_claim, x.epss_claim].find(c => c && !stated(c.figure)); if (n) return `${n.figure} is not in the question`
    }
    const odd = [f.claimed_first, f.other_rule].find(s => s !== null && !wordsIn(s, text))
    return odd === undefined ? null : `"${odd}" is not in the question`
  },
  // In a list the stated figures change remarks, not the ranking, so readers that differ on them still agree.
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [[...new Set(f.findings.slice(0, MOST).map(x => [idOf(x.cve_id) ?? (x.cve_id ? x.cve_id.toUpperCase() : ''), x.high, ...(f.findings.length > 1 ? [] : [x.score_claim, x.epss_claim]).map(c => c && `${c.compare} ${c.figure}`), x.claimed_exploited].join(' ')))].sort(), f.sort_by, f.other_rule !== null, idOf(f.claimed_first)]),
  run
}

// ---- Refreshing the local copies

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'pilot-miner/0.1' }, signal: AbortSignal.timeout(HOUR / 2) })
  if (!res.ok && res.status !== 404) throw new Error(`${url}: HTTP ${res.status}`)
  return res.ok ? res : null
}
// A download that breaks off halfway starts again.
async function again(work) {
  for (let i = 1; ; i++) try { return await work() } catch (e) {
    if (i === 3) throw e
    await new Promise(r => setTimeout(r, 10000 * i))
  }
}
// The text of a download, piece by piece. `pipeline` hands an error on either side to the reader of the last stream, so its callback has nothing to do.
export async function* chunks(res, most, zipped) {
  const body = Readable.fromWeb(res.body)
  let size = 0
  for await (const c of (zipped ? pipeline(body, createGunzip(), () => {}) : body).setEncoding('utf8')) {
    size += c.length
    if (size > most) throw new Error(`the download is larger than ${most} characters`)
    yield c
  }
}
const whole = async stream => { let text = ''; for await (const c of stream) text += c; return text }
// Several times today's sizes: 700 MB for the largest feed, 13 MB for EPSS and 2 MB for the catalogue.
const LARGEST = { feed: 3e9, epss: 1e8, kev: 2e7 }
function save(name, text) { fs.writeFileSync(at(`${name}.part`), text); fs.renameSync(at(`${name}.part`), at(name)) }

// A feed is up to 700 MB of JSON, so its records are cut out of the stream one by one: only the list of records has a break at this depth.
export async function feedRecords(stream) {
  const BREAK = /\r?\n {2}\}, \{\r?\n/, out = new Map()
  let text = '', head = null
  const add = body => { const c = compact(JSON.parse(body).cve); out.set(c.id, JSON.stringify(c)) }
  for await (const chunk of stream) {
    text += chunk
    const start = head ? -1 : text.search(/"vulnerabilities"\s*:\s*\[/)
    if (start >= 0) { head = text.slice(0, start); text = text.slice(text.indexOf('{', start) + 1) }
    const parts = head ? text.split(BREAK) : [text]; text = parts.pop()
    if (text.length > 5e7) throw new Error('the feed has no end of a record in 50 MB')
    for (const p of parts) add(`{${p}}`)
  }
  add(`{${text.slice(0, text.lastIndexOf(']'))}`)
  const total = Number(head.match(/"totalResults"\s*:\s*(\d+)/)[1])
  if (out.size !== total) throw new Error(`the feed says ${total} records, ${out.size} were read`)
  return { records: out, as_of: head.match(/"timestamp"\s*:\s*"([\d-]{10})/)[1] }
}
const tsv = records => `\n${[...records].map(([id, json]) => `${id}\t${json}\n`).join('')}`

export async function refresh() {
  // The feed of changes goes back eight days, so after a longer gap everything is fetched again.
  const state = readJson('state.json')
  if (state && Date.now() - Date.parse(state.checked) > 7 * DAY) fs.rmSync(DIR, { recursive: true })
  fs.mkdirSync(DIR, { recursive: true })
  const failed = []
  const step = async (name, work) => { try { await again(work) } catch (e) { failed.push(`${name}: ${e.message}`) } }
  await step('CISA', async () => { const j = JSON.parse(await whole(chunks(await get(KEV), LARGEST.kev))); catalogue(j, 0); save('kev.json', JSON.stringify(j)) })
  await step('EPSS', async () => {
    const csv = await whole(chunks(await get(EPSS_FILE), LARGEST.epss, true))
    if (!/score_date:/.test(csv) || csv.length < 5e6) throw new Error('the file is incomplete')
    save('epss.csv', csv)
  })
  await step('NVD', async () => {
    for (let y = 2002; y <= new Date().getUTCFullYear(); y++) if (!fs.existsSync(at(`${y}.tsv`))) {
      await again(async () => {
        const res = await get(`${FEED}${y}.json.gz`)
        if (res) save(`${y}.tsv`, tsv((await feedRecords(chunks(res, LARGEST.feed, true))).records))
      })
    }
    if (!fs.existsSync(at('sources.json'))) {
      const j = await getJson('https://services.nvd.nist.gov/rest/json/source/2.0')
      save('sources.json', JSON.stringify(Object.fromEntries(j.sources.flatMap(s => s.sourceIdentifiers.map(x => [x, s.name])))))
    }
    const checked = new Date().toISOString(), now = await feedRecords(chunks(await get(`${FEED}modified.json.gz`), LARGEST.feed, true))
    const known = fs.existsSync(at('modified.tsv')) ? fs.readFileSync(at('modified.tsv'), 'utf8').split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf('\t')), l.slice(l.indexOf('\t') + 1)]) : []
    save('modified.tsv', tsv(new Map([...known, ...now.records])))
    save('state.json', JSON.stringify({ checked, as_of: now.as_of }))
  })
  return failed
}

if (process.argv[1]?.endsWith('triage.mjs')) {
  const failed = await refresh()
  if (failed.length) { console.error(failed.join('\n')); process.exitCode = 1 }
}
