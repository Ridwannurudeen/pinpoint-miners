// Reads who OFAC took off the SDN list: from the change records since September 2022 (XML) and from the yearly text files of 2005 to 2022, whose headings are uniform.
const ent = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim()
const tag = (x, t) => ent(x.match(new RegExp(`<${t}(?: [^>]*)?>([^<]*)<`))?.[1] ?? '')
const uniq = a => [...new Set(a)]

// `known` holds the entries seen so far by number: a record can take an entry off by its number alone.
export function fromChanges(xml, known) {
  // The record's own date: older changes were loaded into the service months later.
  const removed = xml.match(/<datePublished>(\d{4}-\d\d-\d\d)/)[1], out = []
  for (const m of xml.matchAll(/<entity id="(\d+)"([^>]*)>([\s\S]*?)<\/entity>/g)) {
    const x = m[3], sdn = [...x.matchAll(/<sanctionsList ([^>]*)>SDN List</g)].map(l => l[1])[0]
    if (!sdn) continue
    const names = [...x.matchAll(/<name id="\d+"[^>]*>([\s\S]*?)<\/name>/g)].flatMap(n => [...n[1].matchAll(/<formattedFullName[^>]*>([^<]*)</g)].map(f => ({ n: ent(f[1]), p: /<isPrimary>true/.test(n[1].split('<translations>')[0]) ? 1 : 0, w: /<isLowQuality>true/.test(n[1]) ? 1 : 0 })))
    const features = [...x.matchAll(/<feature id[^>]*>([\s\S]*?)<\/feature>/g)].map(f => [tag(f[1], 'type'), f[1]])
    const dob = features.filter(([t]) => t === 'Birthdate').map(([, f]) => [tag(f, 'fromDateBegin'), tag(f, 'toDateEnd')])
    const ids = features.filter(([t]) => /Digital Currency|Aircraft (?:Tail|Construction|Manufacturer.*Serial)/i.test(t)).map(([, f]) => tag(f, 'value'))
    const papers = [...x.matchAll(/<documentNumber[^>]*>([^<]*)</g)].map(d => ent(d[1])).filter(v => v.replace(/\W/g, '').length >= 6)
    const party = { uid: m[1], type: tag(x, 'entityType').toLowerCase(), list: 'OFAC SDN', programs: uniq([...x.matchAll(/<sanctionsProgram [^>]*>([^<]*)</g)].map(p => ent(p[1]))), date: sdn.match(/datePublished="([\d-]+)"/)?.[1] ?? null, removed, names: names.sort((a, b) => b.p - a.p), dob, ids: uniq([...ids, ...papers]) }
    if (names.length) known.set(m[1], party)
    if (/action="remove"/.test(m[2] + sdn)) out.push(names.length ? party : { ...known.get(m[1]), uid: m[1], list: 'OFAC SDN', date: sdn.match(/datePublished="([\d-]+)"/)?.[1] ?? known.get(m[1])?.date ?? null, removed })
  }
  return out
}

// Whether two entries of one name can be the same party.
export function sameEntry(a, b) {
  if (a.type !== b.type) return false
  if (a.dob.length && b.dob.length && !a.dob.some(([f, t]) => b.dob.some(([g, u]) => f <= u && g <= t))) return false
  const imo = p => p.ids.map(id => id.match(/^(?:IMO\s*)?(\d{7})$/i)?.[1]).filter(Boolean), x = imo(a), y = imo(b)
  return a.type !== 'vessel' || !x.length || !y.length || x.some(n => y.includes(n))
}

const key = n => n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').sort().join(' ')

const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec'
function born(s) {
  const [, d, m, y] = s.match(/^(?:(\d{1,2}) )?(?:([A-Z][a-z]{2}) )?(\d{4})$/) ?? []
  if (!y) return null
  const day = m && d && `${y}-${String(MONTHS.indexOf(m) / 3 + 1).padStart(2, '0')}-${d.padStart(2, '0')}`
  return day ? [day, day] : [`${y}-01-01`, `${y}-12-31`]
}

// NAME (a.k.a. X; f.k.a. "Y"), address; DOB 30 Jun 1977; Cedula No. 94508327 (Colombia) (individual) [SDNTK].
function entry(text) {
  const s = text.replace(/\s+/g, ' ').trim().replace(/^(?:\(Linked To: .*?\)\.? (?=[^(]))+/, ''), programs = [...s.matchAll(/\[([A-Z][\w /-]*)\]/g)].map(m => m[1])
  const type = /\(individual\)|; DOB |, DOB /.test(s) ? 'individual' : /\(vessel\)|\bIMO \d{7}|Vessel Registration/i.test(s) ? 'vessel' : /\(aircraft\)/i.test(s) ? 'aircraft' : 'entity'
  const open = s.search(/ \((?:a\.k\.a\.|f\.k\.a\.|n\.k\.a\.)/), bare = s.replace(/[;[].*$/, '').replace(/ \((?:individual|vessel|aircraft|a\.k\.a\.|f\.k\.a\.|n\.k\.a\.).*$/, ''), parts = bare.split(', ')
  const legal = /^(?:LTD|LIMITED|INC|LLC|L\.L\.C|S\.?A|CORP|CO|GMBH|S\. ?EN C|LTDA|E\.U|S\.C\.S)\b/i
  let name = parts[0]
  if (open > 0 && open <= bare.length) name = bare.slice(0, open)
  else if (type === 'individual') name = parts.slice(0, 2).join(', ')
  else if (parts[1] && legal.test(parts[1])) name = parts.slice(0, 2).join(', ')
  if (type === 'vessel') name = name.replace(/ ?\((?:[A-Z0-9]{3,7}|N\/A)\).*$| [A-Z][a-z].*$/, '')
  const names = [{ n: name.replace(/[,.\s]+$/, ''), p: 1, w: 0 }]
  if (open > 0) {
    let depth = 0, end = open + 1
    for (; end < s.length; end++) { if (s[end] === '(') depth++; if (s[end] === ')' && --depth === 0) break }
    for (const a of s.slice(open + 2, end).split(/;\s*(?=(?:a|f|n)\.k\.a\.)/)) {
      const n = a.replace(/^(?:a|f|n)\.k\.a\.,?\s*/, '').trim(), plain = n.replace(/["']/g, '').replace(/[,.\s]+$/, '')
      if (plain) names.push({ n: plain, p: 0, w: /^"/.test(n) ? 1 : 0 })
    }
  }
  const dob = [...s.matchAll(/\bDOB (?:circa )?([\w ]+?)(?=[;,(.[]| \()/g)].map(m => born(m[1].trim())).filter(Boolean)
  const ids = [...s.matchAll(/Digital Currency Address - \w+ ([A-Za-z0-9:]{25,})/g), ...s.matchAll(/\bIMO (\d{7})\b/g), ...s.matchAll(/(?:\bNo\.|#|\bNumber|\bPassport|\bNIT|\bC\.U\.I\.T\.|\bR\.F\.C\.|\bC\.U\.R\.P\.)\s*#?\s*((?=[\w-]*\d{4})[A-Z0-9][A-Z0-9-]{5,})/g)].map(m => m[1])
  return { uid: null, type, list: 'OFAC SDN', programs: uniq(programs), date: null, removed: null, names, dob, ids: uniq(ids) }
}

// One yearly file: the entries added and removed, each with its day.
export function fromArchive(text) {
  const out = { added: [], removed: [] }
  let day = null, taking = null, head = null, held = []
  const close = () => { const t = held.join(' '); held = []; if (taking && /\[[A-Z]/.test(t) && !/^As announced/.test(t)) out[taking].push({ ...entry(t), [taking === 'added' ? 'date' : 'removed']: day }) }
  for (let line of text.replace(/\r/g, '').split('\n')) {
    const d = line.match(/^(\d\d)\/(\d\d)\/(\d{4}|\d\d)\b:?\s*/)
    if (d) { close(); taking = null; head = null; day = `${d[3].length === 4 ? d[3] : (d[3] > '90' ? '19' : '20') + d[3]}-${d[1]}-${d[2]}`; line = line.slice(d[0].length) }
    line = line.trimEnd()
    if (/^(?:The following|resulting in)\b/i.test(line)) { close(); taking = null; head = '' }
    if (head !== null) {
      head += ` ${line}`
      if (/:\s*$/.test(line)) { taking = /\bchanged|a\.k\.a/.test(head) ? null : /\b(?:removed|deleted)\b/.test(head) ? 'removed' : /\badded\b/.test(head) ? 'added' : null; head = null } else if (!line && head.trim()) head = null
      continue
    }
    if (!line.trim()) { if (/\[[A-Z]/.test(held.join(' '))) close(); continue }
    held.push(line)
    if (/\](?:\s*\(Linked To:.*\))*\.?\s*$/.test(held.join(' '))) close()
  }
  close()
  // Older files give one party an entry under each of its names.
  const by = new Map()
  for (const p of out.removed.filter(p => p.names[0].n)) { const k = p.removed + p.names.map(n => key(n.n)).sort().join('|'); if (!by.has(k)) by.set(k, p) }
  return { added: out.added.filter(p => p.names[0].n), removed: [...by.values()] }
}

// The files of all years in order. `date` is the first addition of such an entry under one of its names since an earlier removal, `again` the first one after the removal.
// Both are read from the names, so they are signs, not OFAC's own listing dates.
export function fromArchives(texts) {
  const years = texts.map(fromArchive), since = new Map(), ended = new Map()
  for (const p of years.flatMap(y => y.added)) for (const n of p.names) if (!n.w) since.set(key(n.n), [...(since.get(key(n.n)) ?? []), p])
  const added = (p, from, to) => p.names.filter(n => !n.w).flatMap(n => (since.get(key(n.n)) ?? []).filter(q => sameEntry(p, q) && (key(n.n).includes(' ') || p.ids.some(id => q.ids.includes(id))))).map(q => q.date).filter(d => d >= from && d < to).sort()[0] ?? null
  return years.flatMap(y => y.removed).sort((a, b) => a.removed < b.removed ? -1 : 1).map(p => {
    const main = key(p.names[0].n), from = ended.get(main) ?? ''
    ended.set(main, p.removed)
    return { ...p, date: added(p, from, p.removed), again: added(p, p.removed, '9') }
  })
}
