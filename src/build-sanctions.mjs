// Turns the official OFAC, UN and EU files in data/raw into data/sanctions.json.
import fs from 'node:fs'
import { DATA, sizes, fault } from './lib.mjs'
const RAW = new URL('raw/', DATA), read = f => fs.readFileSync(new URL(f, RAW), 'utf8')
const ent = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim()
const all = (s, re) => [...s.matchAll(re)]
const ymd = s => { const g = t => s.match(new RegExp(`<${t}>(\\d+)<`))?.[1]; return g('Year') ? [g('Year'), g('Month') ?? '1', g('Day') ?? '1'].map((x, i) => x.padStart(i ? 2 : 4, '0')).join('-') : null }

function ofac(file, sdn) {
  const s = read(file), issued = ymd(s.slice(0, 3000))
  const lists = new Map(all(s, /<List ID="(\d+)">([^<]*)</g).map(m => [m[1], ent(m[2])]))
  const features = new Map(all(s, /<FeatureType ID="(\d+)"[^>]*>([^<]*)</g).map(m => [m[1], ent(m[2])]))
  const subtype = new Map(all(s, /<PartySubType ID="(\d+)" PartyTypeID="(\d+)">([^<]*)</g).map(m => [m[1], m[2] === '1' ? 'individual' : m[2] === '2' ? 'entity' : ent(m[3]).toLowerCase()]))
  const entries = new Map()
  for (const m of all(s, /<SanctionsEntry ID="\d+" ProfileID="(\d+)" ListID="(\d+)">([\s\S]*?)<\/SanctionsEntry>/g)) {
    const dates = all(m[3], /<EntryEvent [\s\S]*?<\/EntryEvent>/g).map(e => ymd(e[0])).filter(Boolean).sort()
    const programs = all(m[3], /<SanctionsMeasure [\s\S]*?<\/SanctionsMeasure>/g).map(x => x[0].match(/<Comment>([^<]*)</)?.[1]).filter(Boolean).map(ent)
    const e = entries.get(m[1]) ?? { dates: [], programs: [], lists: [] }
    e.dates.push(...dates.slice(0, 1)); e.programs.push(...programs); e.lists.push(lists.get(m[2])); entries.set(m[1], e)
  }
  const out = []
  for (const m of all(s, /<DistinctParty [\s\S]*?<\/DistinctParty>/g)) {
    const p = m[0], uid = p.match(/<Profile ID="(\d+)"/)[1], e = entries.get(uid)
    if (!e) continue
    const names = []
    for (const a of all(p, /<Alias [^>]*Primary="(\w+)" LowQuality="(\w+)"[^>]*>([\s\S]*?)<\/Alias>/g))
      for (const d of all(a[3], /<DocumentedName [\s\S]*?<\/DocumentedName>/g)) {
        const parts = all(d[0], /<NamePartValue [^>]*>([^<]*)</g).map(x => ent(x[1]))
        if (parts.length) names.push({ n: parts.join(' '), p: a[1] === 'true' ? 1 : 0, w: a[2] === 'true' ? 1 : 0 })
      }
    names.sort((a, b) => b.p - a.p)
    const dob = [], ids = []
    for (const f of all(p, /<Feature [^>]*FeatureTypeID="(\d+)"[^>]*>([\s\S]*?)<\/Feature>/g)) {
      const type = features.get(f[1]) ?? ''
      if (type === 'Birthdate') for (const d of all(f[2], /<DatePeriod [\s\S]*?<\/DatePeriod>/g)) {
        const from = ymd(d[0].match(/<Start[\s\S]*?<From>([\s\S]*?)<\/From>/)[1]), to = ymd((d[0].match(/<End[\s\S]*?<To>([\s\S]*?)<\/To>/) ?? d[0].match(/<Start[\s\S]*?<To>([\s\S]*?)<\/To>/))[1])
        dob.push([from, to])
      }
      if (/Digital Currency|Vessel Registration|^Registration ID|Aircraft (?:Tail|Construction|Manufacturer.*Serial)/i.test(type)) for (const v of all(f[2], /<VersionDetail [^>]*>([^<]+)</g)) ids.push(ent(v[1]))
    }
    out.push({ uid, type: subtype.get(p.match(/PartySubTypeID="(\d+)"/)?.[1]) ?? 'entity', list: sdn ? 'OFAC SDN' : 'OFAC Consolidated', lists: [...new Set(e.lists)], programs: [...new Set(e.programs)], date: e.dates.sort()[0] ?? null, names, dob, ids })
  }
  return { out, issued, s }
}

function idDocs(src, out) {
  const by = new Map(out.map(o => [o.uid, o])), owner = new Map()
  for (const m of all(src, /<Identity ID="(\d+)" FixedRef="(\d+)"/g)) owner.set(m[1], m[2])
  for (const m of all(src, /<IDRegDocument [^>]*IdentityID="(\d+)"[^>]*>[\s\S]*?<IDRegistrationNo>([^<]*)</g)) {
    const o = by.get(owner.get(m[1])), v = ent(m[2])
    if (o && v.replace(/\W/g, '').length >= 6) o.ids.push(v)
  }
}

function un() {
  const s = read('un.xml'), issued = s.match(/dateGenerated="(\d{4}-\d\d-\d\d)/)[1], out = []
  const tag = (x, t) => ent(x.match(new RegExp(`<${t}>([^<]*)<`))?.[1] ?? '')
  for (const m of all(s, /<(INDIVIDUAL|ENTITY)>([\s\S]*?)<\/\1>/g)) {
    const x = m[2], head = ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME'].map(t => tag(x, t)).filter(Boolean).join(' ')
    const names = [{ n: head, p: 1, w: 0 }]
    const orig = tag(x, 'NAME_ORIGINAL_SCRIPT'); if (orig) names.push({ n: orig, p: 0, w: 0 })
    for (const a of all(x, /<(?:INDIVIDUAL|ENTITY)_ALIAS>([\s\S]*?)<\/(?:INDIVIDUAL|ENTITY)_ALIAS>/g)) { const n = tag(a[1], 'ALIAS_NAME'); if (n) names.push({ n, p: 0, w: /low/i.test(tag(a[1], 'QUALITY')) ? 1 : 0 }) }
    const dob = []
    for (const d of all(x, /<INDIVIDUAL_DATE_OF_BIRTH>([\s\S]*?)<\/INDIVIDUAL_DATE_OF_BIRTH>/g)) {
      const full = tag(d[1], 'DATE').slice(0, 10), y = tag(d[1], 'YEAR'), f = tag(d[1], 'FROM_YEAR'), t = tag(d[1], 'TO_YEAR')
      if (/^\d{4}-/.test(full)) dob.push([full, full]); else if (y) dob.push([`${y}-01-01`, `${y}-12-31`]); else if (f) dob.push([`${f}-01-01`, `${t || f}-12-31`])
    }
    out.push({ uid: tag(x, 'REFERENCE_NUMBER') || tag(x, 'DATAID'), type: m[1].toLowerCase(), list: 'UN Security Council', lists: ['UN Security Council'], programs: [tag(x, 'UN_LIST_TYPE')], date: tag(x, 'LISTED_ON').slice(0, 10) || null, names, dob, ids: [] })
  }
  return { out, issued }
}

// Rows of a semicolon CSV whose fields may be quoted and hold line breaks.
function* csv(s) {
  let row = [], from = 0, quoted = false
  const cell = to => { const c = s.slice(from, to); return c[0] === '"' ? c.slice(1, -1).replace(/""/g, '"') : c }
  for (let i = 0; i <= s.length; i++) {
    const c = s[i]
    if (c === '"') quoted = !quoted
    else if (!quoted && (c === ';' || c === '\n' || i === s.length)) {
      row.push(cell(c === '\n' && s[i - 1] === '\r' ? i - 1 : i)); from = i + 1
      if (c !== ';') { if (row.length > 1) yield row; row = [] }
    }
  }
}

function eu() {
  const rows = csv(read('eu.csv').replace(/^\uFEFF/, '')), head = rows.next().value, by = new Map()
  let issued
  for (const r of rows) {
    const get = k => (r[head.indexOf(k)] ?? '').trim(), id = get('Entity_LogicalId')
    issued ??= get('fileGenerationDate').split('/').reverse().join('-')
    if (!by.has(id)) by.set(id, { uid: get('Entity_EU_ReferenceNumber') || id, type: get('Entity_SubjectType_ClassificationCode') === 'person' ? 'individual' : 'entity', list: 'EU Consolidated', lists: ['EU Consolidated'], programs: [], date: get('Entity_DesignationDate') || null, names: [], dob: [], ids: [] })
    const o = by.get(id), n = get('NameAlias_WholeName'), program = get('Entity_Regulation_Programme'), number = get('Identification_Number').split(' (')[0].trim()
    if (n && !o.names.some(x => x.n === n)) o.names.push({ n, p: 0, w: /low quality/i.test(get('NameAlias_Remark')) ? 1 : 0 })
    if (program && !o.programs.includes(program)) o.programs.push(program)
    const d = get('BirthDate_BirthDate'), y = get('BirthDate_Year'), a = get('BirthDate_YearRangeFrom'), b = get('BirthDate_YearRangeTo')
    if (/^\d{4}-/.test(d)) o.dob.push([d, d]); else if (/^[12]\d{3}$/.test(y)) o.dob.push([`${y}-01-01`, `${y}-12-31`]); else if (/^[12]\d{3}$/.test(a)) o.dob.push([`${a}-01-01`, `${b || a}-12-31`])
    if (number.replace(/\W/g, '').length >= 6 && !o.ids.includes(number)) o.ids.push(number)
  }
  // The main name is the first one in Latin letters that is not a weak alias.
  for (const { names } of by.values()) { const main = names.find(x => !x.w && !/[^\p{Script=Latin}\P{L}]/u.test(x.n)) ?? names[0]; main.p = 1; names.sort((x, y) => y.p - x.p) }
  return { out: [...by.values()], issued }
}

const a = ofac('sdn_advanced.xml', true), b = ofac('cons_advanced.xml', false), c = un(), d = eu()
idDocs(a.s, a.out); idDocs(b.s, b.out)
const seen = new Set(a.out.map(o => o.uid)), cons = b.out.filter(o => !seen.has(o.uid))
const next = { issued: { ofac: a.issued, un: c.issued, eu: d.issued }, parties: [...a.out, ...cons, ...c.out, ...d.out] }, FILE = new URL('sanctions.json', DATA)
const wrong = fs.existsSync(FILE) ? fault(JSON.parse(fs.readFileSync(FILE, 'utf8')), next) : null
if (wrong) throw new Error(`sanctions list not replaced: ${wrong}`)
fs.writeFileSync(new URL('sanctions.json.part', DATA), JSON.stringify(next))
fs.renameSync(new URL('sanctions.json.part', DATA), FILE)
console.log(JSON.stringify(sizes(next.parties)), a.issued, c.issued, d.issued)
