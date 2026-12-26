import { getJson, limiter, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText } from './reader.mjs'

const ID = /^CVE[-\s_–‑]?(\d{4})[-\s_–‑](\d{4,})$/i
// Records change, and one that is missing today may exist later, so a lookup is kept for an hour only.
const HOUR = 3600000
const nvdLimit = limiter({ max: 5, windowMs: 31000 })
const nvd = memo(id => nvdLimit(() => getJson(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`, { timeout: 25000 })), 2000, HOUR)
const program = memo(id => getJson(`https://cveawg.mitre.org/api/cve/${id}`, { timeout: 25000 }), 2000, HOUR)

const severityOf = (score, version) => {
  if (version.startsWith('2')) return score >= 7 ? 'HIGH' : score >= 4 ? 'MEDIUM' : 'LOW'
  return score === 0 ? 'NONE' : score >= 9 ? 'CRITICAL' : score >= 7 ? 'HIGH' : score >= 4 ? 'MEDIUM' : 'LOW'
}

function scoresFromNvd(cve) {
  return Object.entries(cve.metrics ?? {}).filter(([k]) => k.startsWith('cvssMetric')).flatMap(([, list]) => list)
    .map(m => ({ version: m.cvssData.version, score: m.cvssData.baseScore, vector: m.cvssData.vectorString, by: m.source, nvd: m.source === 'nvd@nist.gov' }))
}
function scoresFromProgram(rec) {
  const of = (c, by) => (c?.metrics ?? []).flatMap(m => Object.entries(m).filter(([k]) => k.startsWith('cvssV')).map(([, d]) =>
    ({ version: d.version, score: d.baseScore, vector: d.vectorString, by, nvd: false })))
  const cna = of(rec.containers?.cna, rec.cveMetadata?.assignerShortName ?? 'CNA')
  return cna.length ? cna : (rec.containers?.adp ?? []).flatMap(a => of(a, a.providerMetadata?.shortName ?? 'ADP'))
}

// "5.6.0", "10.2.0 before 10.2.9-h1": the affected versions of each product, from the CVE Program record or else from NVD's.
function affectedIn(rec, prog) {
  const known = x => x && !/^(n\/a|unspecified|unknown|0|\*|-)$/i.test(x) ? x : ''
  const range = (from, before, through, after) => [known(from), after && `after ${after}`, known(before) && `before ${before}`, through && `through ${through}`, known(from) && before && !known(before) && 'and later'].filter(Boolean).join(' ')
  const cna = (prog?.containers?.cna?.affected ?? []).map(a => {
    // Some records give a range that ends where it starts, which says nothing.
    const hit = (a.versions ?? []).filter(v => v.status === 'affected' && v.version !== v.lessThan).map(v => range(v.version, v.lessThan, known(v.lessThanOrEqual))).filter(Boolean)
    const product = [...new Set([a.vendor, a.product ?? a.packageName])].filter(known).join(' ')
    return product && hit.length ? `${product} ${hit.join(', ')}` : product && a.defaultStatus === 'affected' ? `${product} (all versions not listed as fixed)` : ''
  }).filter(Boolean)
  if (cna.length) return cna
  const by = new Map()
  for (const m of (rec?.configurations ?? []).flatMap(c => c.nodes).flatMap(n => n.cpeMatch).filter(m => m.vulnerable)) {
    const [, , , vendor, product, version] = m.criteria.split(/(?<!\\):/), name = `${vendor} ${product}`.replace(/_/g, ' ').replace(/\\/g, '')
    by.set(name, [...(by.get(name) ?? []), range(m.versionStartIncluding ?? version, m.versionEndExcluding, m.versionEndIncluding, m.versionStartExcluding)])
  }
  return [...by].map(([name, v]) => `${name} ${v.filter(Boolean).join(', ')}`.trim())
}

async function run({ topic, cve_ids, cvss_version: want, claim, versions, details }) {
  if (topic === 'other') return invalid('This service looks up CVSS scores for a CVE identifier; the question is about something else.')
  const ids = [...new Set(cve_ids.map(x => { const m = x.match(ID); return m ? `CVE-${m[1]}-${m[2]}` : x }))], bad = ids.find(x => !ID.test(x))
  if (!ids.length) return unknown('No CVE identifier was given, so no score can be looked up.', ['the CVE identifier'])
  if (bad) return invalid(`"${bad}" is not a valid CVE identifier. The form is CVE-YYYY-NNNN with at least four digits at the end.`, ['a valid CVE identifier'])
  if (ids.length > 5) return unknown(`The question names ${ids.length} CVEs; up to five can be compared at a time.`, ['five CVE identifiers or fewer'])
  if (ids.length > 1) {
    const each = (await Promise.all(ids.map(id => run({ topic, cve_ids: [id], cvss_version: want, claim: null, versions, details })))).sort((a, b) => (b.cvss_score ?? -1) - (a.cvss_score ?? -1))
    return { ...each[0], answer: `${each[1].status === 'answered' ? each[0].cvss_score === each[1].cvss_score ? 'The same highest score: ' : 'Highest first: ' : ''}${each.map(r => r.answer).join(' ')}`, compared: each.filter(r => r.cve_id).map(r => ({ cve_id: r.cve_id, cvss_score: r.cvss_score, cvss_version: r.cvss_version })) }
  }
  const id = ids[0], year = Number(id.slice(4, 8))
  if (year < 1999 || year > new Date().getUTCFullYear() + 1) return invalid(`${id} has an impossible year; CVE identifiers start at 1999.`, ['a valid CVE identifier'])

  const [n, p] = await Promise.allSettled([nvd(id), program(id)])
  if (n.status === 'rejected' && p.status === 'rejected') throw new SourceError(`${n.reason.message}; ${p.reason.message}`)
  const rec = n.value?.vulnerabilities?.[0]?.cve, prog = p.value
  if (!rec && !prog) return unknown(`${id} has no record in NVD or the CVE Program, so it has no score.`, ['a published CVE record'])
  if (rec?.vulnStatus === 'Rejected' || prog?.cveMetadata?.state === 'REJECTED') return unknown(`${id} was rejected or withdrawn, so it has no valid score.`, ['an active CVE record'])

  let all = rec ? scoresFromNvd(rec) : []
  if (prog) for (const s of scoresFromProgram(prog)) if (!all.some(a => a.version === s.version)) all.push(s)
  const pool = want ? all.filter(s => want.includes('.') ? s.version === want : s.version.startsWith(want)) : all.some(s => s.version.startsWith('3')) ? all.filter(s => s.version.startsWith('3')) : all
  const has = [...new Set(all.map(s => s.version))].sort().join(', ')
  if (!pool.length) return want && all.length
    ? unknown(`${id} has no CVSS ${want} score on record. Versions available: ${has}.`, [`a published CVSS ${want} score`])
    : unknown(`${id} is on record but no CVSS score has been published for it.`, ['a published CVSS score'])
  pool.sort((a, b) => b.version.localeCompare(a.version) || b.nvd - a.nvd)
  const s = pool[0], severity = severityOf(s.score, s.version)
  const published = (rec?.published ?? prog?.cveMetadata?.datePublished ?? '').slice(0, 10) || null
  const note = n.status === 'rejected' ? ' NVD could not be reached, so this is the CVE Program record.' : ''
  const affected = affectedIn(rec, prog), rest = [...new Map(all.filter(x => x.score !== s.score && (!want || x.version === s.version)).map(x => [`${x.version} ${x.score}`, x])).values()]
  const also = !rest.length ? '' : ` Also on record: ${rest.map(x => `${x.score} under CVSS ${x.version}${x.version === s.version ? ` by ${/^[0-9a-f-]{36}$/.test(x.by) ? 'another source' : x.by}` : ''}`).join(', ')}.`
  const which = !versions ? '' : affected.length ? ` Affected: ${affected.slice(0, 5).join('; ')}${affected.length > 5 ? `; and ${affected.length - 5} more` : ''}.` : ' The records do not state the affected versions.'
  return answered(`${claim ? judge(claim, s.score) : ''}${s.score} (${severity}) under CVSS ${s.version} for ${id}, scored by ${s.nvd ? 'NVD' : s.by}.${details ? ` Vector ${s.vector}${published ? `, published ${published}` : ''}.` : ''}${also}${which}${note}`,
    { cve_id: id, cvss_score: s.score, severity, cvss_version: s.version, vector: s.vector, published, affected: affected.slice(0, 20), other_scores: all.filter(x => x !== s).map(({ version, score, by }) => ({ version, score, by })) },
    (rec?.lastModified ?? prog?.cveMetadata?.dateUpdated ?? '').slice(0, 10) || null, rec ? `https://nvd.nist.gov/vuln/detail/${id}` : `https://www.cve.org/CVERecord?id=${id}`)
}

export const cve = {
  effort: 'low',
  schema: S.obj({ topic: S.one('cvss_lookup', 'other'), cve_ids: S.list(S.text), cvss_version: S.maybeText, claim: CLAIM, versions: { type: 'boolean' }, details: { type: 'boolean' } }),
  guide: `Service: looks up the CVSS score, severity, vector and affected versions of named vulnerabilities.
- topic: "cvss_lookup" if the question asks for the score, severity, vector, publication date or affected versions of a particular vulnerability, or compares several named ones, even if an identifier is missing or malformed; "other" for anything else, such as finding vulnerabilities, advice or general explanations.
- cve_ids: each CVE identifier the question asks about, exactly as written, malformed ones included. Do not supply an identifier from memory for a vulnerability that is only described or nicknamed. Leave out an identifier that is only mentioned as not wanted.
- cvss_version: the CVSS version the question asks for, as digits ("2", "3", "3.0", "3.1", "4.0"), else null.
- claim: about the score. ${CLAIM_GUIDE}
- versions: true if the question asks which products or versions are affected, or whether a given version is.
- details: true if the question asks for the vector or the publication date.`,
  check: (f, q) => {
    const id = f.cve_ids.find(x => !inText(x, q)); if (id) return `"${id}" is not in the question`
    if (f.claim && !numberInText(f.claim.figure, q)) return `${f.claim.figure} is not in the question`
    return f.cvss_version === null || (/^[234](\.[01])?$/.test(f.cvss_version) && q.includes(f.cvss_version[0])) ? null : `version ${f.cvss_version} is not in the question`
  },
  key: f => JSON.stringify([f.topic, f.topic === 'other' ? [] : f.cve_ids.map(x => x.toUpperCase().replace(/[\s_–‑]/g, '-')).sort(), f.topic === 'other' ? null : f.cvss_version, f.topic === 'other' ? null : f.claim]),
  run
}
