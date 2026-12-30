import { getJson, memo, invalid, unknown, answered, SourceError } from './lib.mjs'
import { S, inText } from './reader.mjs'

// A company's registration from the GLEIF LEI records (https://api.gleif.org/api/v1, keyless). GLEIF publishes its
// LEI data under the CC0 licence (https://www.gleif.org/en/meta/lei-data-terms-of-use). GLEIF records hold the legal
// name, LEI, registry number, jurisdiction, addresses, entity and registration status and creation date; they do not
// hold directors or owners. No other register or source is used.
const API = 'https://api.gleif.org/api/v1'
const HOUR = 3600000
const MAX_CANDIDATES = 20

const fold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’'`]/g, ' ').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
// Legal names compared without case, accents, dots, commas or other punctuation: "Apple Inc." is "apple inc".
const nfold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[.'’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

// Common legal forms: every spelling in one entry is the same form, so "Siemens AG" and "Siemens Aktiengesellschaft"
// compare equal. `alts` lists the short spelling first and the long spelling last; `nameVariants` searches GLEIF under
// all of them, because GLEIF's legal-name filter matches words as written and misses the other form.
const LEGAL_FORMS = [
  { canonical: 'ag', long: 'Aktiengesellschaft', alts: ['AG', 'Aktiengesellschaft'] },
  { canonical: 'gmbh', long: 'Gesellschaft mit beschränkter Haftung', alts: ['GmbH', 'mbH', 'Gesellschaft mit beschränkter Haftung'] },
  { canonical: 'se', long: 'Societas Europaea', alts: ['SE', 'Societas Europaea'] },
  { canonical: 'plc', long: 'Public Limited Company', alts: ['PLC', 'P.L.C.', 'Public Limited Company'] },
  { canonical: 'ltd', long: 'Limited', alts: ['Ltd', 'Ltd.', 'Limited'] },
  { canonical: 'inc', long: 'Incorporated', alts: ['Inc', 'Inc.', 'Incorporated'] },
  { canonical: 'corp', long: 'Corporation', alts: ['Corp', 'Corp.', 'Corporation'] },
  { canonical: 'co', long: 'Company', alts: ['Co', 'Co.', 'Company'] },
  { canonical: 'sa', long: 'Société Anonyme', alts: ['SA', 'S.A.', 'Société Anonyme'] },
  { canonical: 'nv', long: 'Naamloze Vennootschap', alts: ['NV', 'N.V.', 'Naamloze Vennootschap'] },
  { canonical: 'bv', long: 'Besloten Vennootschap', alts: ['BV', 'B.V.', 'Besloten Vennootschap'] },
  { canonical: 'ab', long: 'Aktiebolag', alts: ['AB', 'Aktiebolag', 'Aktiebolaget'] },
  { canonical: 'as', long: 'Aktieselskab', alts: ['A/S', 'AS', 'Aktieselskab', 'Aksjeselskap'] },
  { canonical: 'asa', long: 'Allmennaksjeselskap', alts: ['ASA', 'Allmennaksjeselskap'] },
  { canonical: 'oyj', long: 'Julkinen osakeyhtiö', alts: ['Oyj', 'Julkinen osakeyhtiö'] },
  { canonical: 'oy', long: 'Osakeyhtiö', alts: ['Oy', 'Osakeyhtiö'] },
  { canonical: 'aps', long: 'Anpartsselskab', alts: ['ApS', 'Anpartsselskab'] },
  { canonical: 'spa', long: 'Società per Azioni', alts: ['SpA', 'S.p.A.', 'Società per Azioni'] },
  { canonical: 'srl', long: 'Società a responsabilità limitata', alts: ['Srl', 'S.r.l.', 'Società a responsabilità limitata'] },
  { canonical: 'sarl', long: 'Société à responsabilité limitée', alts: ['SARL', 'S.A.R.L.', 'Société à responsabilité limitée'] },
  { canonical: 'kk', long: 'Kabushiki Kaisha', alts: ['KK', 'K.K.', 'Kabushiki Kaisha'] },
  { canonical: 'llc', long: 'Limited Liability Company', alts: ['LLC', 'L.L.C.', 'Limited Liability Company'] }
]
const FORM_PATTERNS = []
const FORM_BY_TOKEN = new Map()
for (const cls of LEGAL_FORMS) for (const raw of cls.alts) {
  const tokens = nfold(raw).split(' ').filter(Boolean)
  const key = tokens.join(' ')
  if (!FORM_BY_TOKEN.has(key)) { FORM_BY_TOKEN.set(key, { cls, tokens }); FORM_PATTERNS.push({ cls, tokens }) }
}
FORM_PATTERNS.sort((a, b) => b.tokens.length - a.tokens.length)

// Split a name into its words, find the legal form written at the end (one or more words, e.g. "Co., Ltd."), and
// write each form as its canonical token. AB is also accepted before the name ("AB Volvo", "Aktiebolaget Volvo")
// and always put last, so "Volvo AB", "AB Volvo" and "Aktiebolaget Volvo" compare equal.
function analyzeName(raw) {
  const text = String(raw ?? '').trim()
  const chunks = text ? text.split(/\s+/) : []
  const tokens = [], tokChunk = []
  for (let ci = 0; ci < chunks.length; ci++) for (const t of nfold(chunks[ci]).split(' ').filter(Boolean)) { tokens.push(t); tokChunk.push(ci) }
  const atChunkStart = i => i === 0 || tokChunk[i] !== tokChunk[i - 1]
  const atChunkEnd = i => i === tokens.length - 1 || tokChunk[i] !== tokChunk[i + 1]
  const units = []
  let end = tokens.length
  while (end > 0) {
    let hit = null
    for (const p of FORM_PATTERNS) {
      const start = end - p.tokens.length
      if (start < 0 || !atChunkStart(start) || !atChunkEnd(end - 1)) continue
      let ok = true
      for (let i = 0; i < p.tokens.length; i++) if (tokens[start + i] !== p.tokens[i]) { ok = false; break }
      if (ok) { hit = { p, start }; break }
    }
    if (!hit) break
    units.unshift({ cls: hit.p.cls, startChunk: tokChunk[hit.start], endChunk: tokChunk[end - 1] })
    end = hit.start
  }
  let prefix = tokens.slice(0, end)
  let ab = units.find(u => u.cls.canonical === 'ab') || null
  if (!ab && prefix.length > 1 && atChunkEnd(0)) {
    const leading = FORM_BY_TOKEN.get(prefix[0])
    if (leading?.cls.canonical === 'ab') { ab = { cls: leading.cls, startChunk: tokChunk[0], endChunk: 0, leading: true }; prefix = prefix.slice(1) }
  }
  const key = [...prefix, ...units.filter(u => u.cls.canonical !== 'ab').map(u => u.cls.canonical), ...(ab ? ['ab'] : [])].join(' ')
  return { text, chunks, units, ab, key }
}
const nameKey = s => analyzeName(s).key
const MAX_VARIANTS = 10
// The name as written plus the same name with its legal form spelled the other ways, for GLEIF's search.
function nameVariants(raw) {
  const a = analyzeName(raw), out = []
  const add = v => { const n = v.trim().replace(/\s+/g, ' '); if (n && !out.includes(n)) out.push(n) }
  add(a.text)
  if (!a.units.length && !a.ab) return out
  const { chunks, units, ab } = a
  // AB may stand before or after the name; try both positions with every spelling.
  if (ab && units.filter(u => u !== ab).length === 0) {
    const base = chunks.filter((_, i) => i < ab.startChunk || i > ab.endChunk).join(' ')
    if (base) for (const ph of ab.cls.alts) { add(`${ph} ${base}`); add(`${base} ${ph}`) }
    return out.slice(0, MAX_VARIANTS)
  }
  const slots = [...(ab?.leading ? [ab] : []), ...units].sort((x, y) => x.startChunk - y.startChunk)
  const rebuild = phrases => {
    let text = '', i = 0
    for (let k = 0; k < slots.length; k++) {
      while (i < slots[k].startChunk) text += chunks[i++] + ' '
      text += phrases[k] + ' '
      i = slots[k].endChunk + 1
    }
    while (i < chunks.length) text += chunks[i++] + ' '
    return text
  }
  add(rebuild(slots.map(sl => sl.cls.long)))
  let sets = [[]]
  for (const sl of slots) {
    const next = []
    for (const set of sets) for (const ph of sl.cls.alts) next.push([...set, ph])
    sets = next
  }
  for (const set of sets) { add(rebuild(set)); if (out.length >= MAX_VARIANTS) break }
  return out.slice(0, MAX_VARIANTS)
}

let regionNames
try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }) } catch { regionNames = null }
const countryName = code => { if (!code) return ''; try { return regionNames?.of(code) ?? code } catch { return code } }
// The ISO 3166-1 alpha-2 codes GLEIF uses for jurisdictions (Kosovo's XK included), so that "UK", "EU" or other
// two-letter words are not mistaken for a country code.
const COUNTRY_CODES = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK'.split(' '))
const COUNTRY_BY_NAME = new Map()
for (const code of COUNTRY_CODES) { const name = countryName(code); if (name && name !== code) COUNTRY_BY_NAME.set(fold(name), code) }
for (const [name, code] of Object.entries({
  'united states of america': 'US', 'usa': 'US', 'us': 'US', 'america': 'US', 'uk': 'GB', 'great britain': 'GB', 'britain': 'GB', 'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB',
  'south korea': 'KR', 'republic of korea': 'KR', 'north korea': 'KP', 'dprk': 'KP', 'russia': 'RU', 'vietnam': 'VN', 'taiwan': 'TW', 'hong kong': 'HK', 'macau': 'MO', 'macao': 'MO',
  'uae': 'AE', 'united arab emirates': 'AE', 'czech republic': 'CZ', 'czechia': 'CZ', 'ivory coast': 'CI', 'cape verde': 'CV', 'cabo verde': 'CV', 'swaziland': 'SZ', 'eswatini': 'SZ',
  'burma': 'MM', 'myanmar': 'MM', 'laos': 'LA', 'bolivia': 'BO', 'venezuela': 'VE', 'tanzania': 'TZ', 'moldova': 'MD', 'syria': 'SY', 'iran': 'IR', 'turkey': 'TR', 'türkiye': 'TR',
  'east timor': 'TL', 'timor leste': 'TL', 'brunei': 'BN', 'holland': 'NL', 'the netherlands': 'NL', 'palestine': 'PS', 'west bank and gaza': 'PS', 'kosovo': 'XK', 'congo kinshasa': 'CD',
  'dr congo': 'CD', 'democratic republic of the congo': 'CD', 'congo brazzaville': 'CG', 'republic of the congo': 'CG', 'vatican city': 'VA', 'holy see': 'VA', 'saint lucia': 'LC',
  'saint kitts and nevis': 'KN', 'saint vincent and the grenadines': 'VC', 'trinidad and tobago': 'TT', 'antigua and barbuda': 'AG', 'bosnia and herzegovina': 'BA', 'sao tome and principe': 'ST'
})) COUNTRY_BY_NAME.set(fold(name), code)

const US_STATES = Object.fromEntries('Alabama AL|Alaska AK|Arizona AZ|Arkansas AR|California CA|Colorado CO|Connecticut CT|Delaware DE|Florida FL|Georgia GA|Hawaii HI|Idaho ID|Illinois IL|Indiana IN|Iowa IA|Kansas KS|Kentucky KY|Louisiana LA|Maine ME|Maryland MD|Massachusetts MA|Michigan MI|Minnesota MN|Mississippi MS|Missouri MO|Montana MT|Nebraska NE|Nevada NV|New Hampshire NH|New Jersey NJ|New Mexico NM|New York NY|North Carolina NC|North Dakota ND|Ohio OH|Oklahoma OK|Oregon OR|Pennsylvania PA|Rhode Island RI|South Carolina SC|South Dakota SD|Tennessee TN|Texas TX|Utah UT|Vermont VT|Virginia VA|Washington WA|West Virginia WV|Wisconsin WI|Wyoming WY|District of Columbia DC'.split('|').map(s => { const i = s.lastIndexOf(' '); return [s.slice(0, i).toLowerCase(), s.slice(i + 1)] }))
const CA_PROVINCES = Object.fromEntries('Ontario ON|Quebec QC|British Columbia BC|Alberta AB|Manitoba MB|Saskatchewan SK|Nova Scotia NS|New Brunswick NB|Newfoundland and Labrador NL|Prince Edward Island PE|Yukon YT|Northwest Territories NT|Nunavut NU'.split('|').map(s => { const i = s.lastIndexOf(' '); return [s.slice(0, i).toLowerCase(), s.slice(i + 1)] }))
const US_BY_CODE = Object.fromEntries(Object.entries(US_STATES).map(([k, v]) => [v, k.replace(/\b\w/g, c => c.toUpperCase())]))
const CA_BY_CODE = Object.fromEntries(Object.entries(CA_PROVINCES).map(([k, v]) => [v, k.replace(/\b\w/g, c => c.toUpperCase())]))
// A country, US state, Canadian province or GLEIF jurisdiction code ("US-DE", "GB", "CA-ON", "Germany", "Delaware")
// as { code, country } where code is what fits GLEIF's jurisdiction field, or null.
export function jurisdictionOf(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return null
  const up = raw.toUpperCase().replace(/\s+/g, ' ')
  if (/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(up) && COUNTRY_CODES.has(up.slice(0, 2))) return { code: up, country: up.slice(0, 2) }
  const f = fold(raw)
  if (/^[a-z]{2}$/.test(f) && COUNTRY_CODES.has(f.toUpperCase())) return { code: f.toUpperCase(), country: f.toUpperCase() }
  if (COUNTRY_BY_NAME.has(f)) { const c = COUNTRY_BY_NAME.get(f); return { code: c, country: c } }
  if (US_STATES[f]) return { code: `US-${US_STATES[f]}`, country: 'US' }
  if (CA_PROVINCES[f]) return { code: `CA-${CA_PROVINCES[f]}`, country: 'CA' }
  // "United States, Delaware", "Delaware, US", "United States (Delaware)", "US CA".
  let country = null, sub = null
  for (const part of raw.split(/[,()\/]+|\s+-\s+/).map(fold).filter(Boolean)) {
    if (US_STATES[part]) sub = { country: 'US', code: US_STATES[part] }
    else if (CA_PROVINCES[part]) sub = { country: 'CA', code: CA_PROVINCES[part] }
    else if (/^[a-z]{2}$/.test(part) && COUNTRY_CODES.has(part.toUpperCase())) country ??= part.toUpperCase()
    else if (COUNTRY_BY_NAME.has(part)) country ??= COUNTRY_BY_NAME.get(part)
    else return null
  }
  if (country && sub && sub.country === country) return { code: `${country}-${sub.code}`, country }
  if (country) return { code: country, country }
  if (sub) return { code: `${sub.country}-${sub.code}`, country: sub.country }
  return null
}
const matchesJur = (resolved, jur) => {
  if (!resolved) return true
  const j = String(jur ?? '').toUpperCase()
  return resolved.code.includes('-') ? j === resolved.code : j === resolved.code || j.startsWith(`${resolved.code}-`)
}
const jurLabel = code => {
  const [c, s] = String(code ?? '').toUpperCase().split('-')
  const name = c === 'US' && s && US_BY_CODE[s] ? US_BY_CODE[s] : c === 'CA' && s && CA_BY_CODE[s] ? CA_BY_CODE[s] : null
  return name ? `${name}, ${countryName(c)} (${code})` : code ? `${countryName(c)} (${code})` : 'an unknown jurisdiction'
}

export function isRegistryNumber(text) {
  const t = String(text ?? '').trim(), compact = t.replace(/[\s.\-\/]/g, '')
  if (/^\d{3,20}$/.test(compact)) return true
  return /^[A-Za-z]{1,4}[\s.\-\/]?\d[\dA-Za-z.\-\/\s]{2,25}$/.test(t) && (t.match(/\d/g) ?? []).length >= 3 && !/[a-z]{4,}/i.test(t)
}

const authority = memo(async id => {
  const j = await getJson(`${API}/registration-authorities/${encodeURIComponent(id)}`, { timeout: 10000, tries: 1 })
  const a = j?.data?.attributes
  return a ? a.internationalOrganizationName || a.localOrganizationName || a.internationalName || a.localName || null : null
}, 200, 24 * HOUR)

async function gleif(path, params) {
  const url = new URL(`${API}/${path}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const j = await getJson(url.toString(), { timeout: 15000 })
  if (!j || !Array.isArray(j.data)) throw new SourceError('GLEIF API: the reply could not be read')
  return { data: j.data, total: Number(j.meta?.pagination?.total ?? j.data.length) }
}
const addressOf = a => {
  if (!a) return null
  const parts = [...(a.addressLines ?? []).filter(Boolean), a.city, [a.region, a.postalCode].filter(Boolean).join(' '), countryName(a.country)].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}
// Active is the entity's own status; the LEI registration status (ISSUED, LAPSED, RETIRED...) is a separate fact.
const isActive = r => r.entity?.status === 'ACTIVE'
const isEnglish = x => /^en\b/i.test(String(x?.language ?? ''))
const view = a => {
  const e = a.entity ?? {}, reg = a.registration ?? {}, active = isActive(a)
  const alts = (e.otherNames ?? []).filter(o => o?.name && o.name !== e.legalName?.name).map(o => ({ name: o.name, language: o.language ?? null, type: o.type ?? null }))
  // GLEIF keeps some names and addresses only in the local language, with an official English alternative beside them.
  const other = e.otherAddresses ?? []
  const legal = !isEnglish(e.legalAddress) ? other.find(o => o?.type === 'ALTERNATIVE_LANGUAGE_LEGAL_ADDRESS' && isEnglish(o)) ?? e.legalAddress : e.legalAddress
  const hq = !isEnglish(e.headquartersAddress) ? other.find(o => o?.type === 'ALTERNATIVE_LANGUAGE_HEADQUARTERS_ADDRESS' && isEnglish(o)) ?? e.headquartersAddress : e.headquartersAddress
  return {
    legal_name: e.legalName?.name ?? null, registration_id: a.lei ?? null, active,
    jurisdiction: e.jurisdiction ?? null, registered_address: addressOf(legal), incorporated: e.creationDate ? String(e.creationDate).slice(0, 10) : null,
    lei: a.lei ?? null, entity_status: e.status ?? null, registration_status: reg.status ?? null,
    registered_as: e.registeredAs ?? null, registry_authority_id: e.registeredAt?.id ?? null, headquarters_address: addressOf(hq),
    alternative_names: alts, status_text: active ? 'active' : 'not active'
  }
}
const legalAlternative = n => n.type === 'ALTERNATIVE_LANGUAGE_LEGAL_NAME' || !n.type
// Whether a record carries the name asked for, as its legal name or as an alternative language legal name.
// Trading names and former names in otherNames are not treated as the legal name.
const carriesName = (v, name) => { const want = nameKey(name); return [v.legal_name, ...(v.alternative_names ?? []).filter(legalAlternative).map(n => n.name)].some(n => n && nameKey(n) === want) }
const candidateOf = v => ({ legal_name: v.legal_name, registration_id: v.registration_id, lei: v.lei, active: v.active, status: `${v.status_text} (entity ${v.entity_status ?? 'unknown'}, LEI ${v.registration_status ?? 'unknown'})`, jurisdiction: v.jurisdiction, registered_as: v.registered_as })
const candLine = c => `${c.legal_name} (LEI ${c.registration_id}${c.registered_as ? `, registry number ${c.registered_as}` : ''}, ${c.jurisdiction ?? 'jurisdiction not given'}, ${c.status})`
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join('; ')} and ${a.at(-1)}`
const NO_DIRECTORS = ' GLEIF does not record directors or owners.'

export const fields = ['legal_name', 'registration_id', 'active', 'jurisdiction', 'registered_address', 'incorporated', 'lei', 'entity_status', 'registration_status', 'registered_as', 'registry_authority', 'registry_authority_id', 'headquarters_address', 'alternative_names', 'candidates']

const text = x => typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
export function direct(b) {
  const company = text(b.company), jurisdiction = text(b.jurisdiction)
  if (!company && !jurisdiction) return null
  const query = text(b.query)
  return { topic: 'registry', company: company ?? '', jurisdiction: jurisdiction ?? '', note: query && query !== company && query !== jurisdiction ? ' Only the company and jurisdiction fields were used here, not the question sent beside it.' : '' }
}

function ambiguity(cands, total, where, requested) {
  const shown = cands.slice(0, MAX_CANDIDATES)
  const more = total > shown.length ? ` There are ${total} records in all; the first ${shown.length} are listed.` : ''
  return {
    ...unknown(`${requested} is not one GLEIF record in ${where}: it fits ${total} ${total === 1 ? 'record' : 'records'}, listed with LEI and status: ${shown.map(candLine).join('; ')}. Give the LEI or registry number to pick one.${more}${NO_DIRECTORS}`, ['the exact company: its LEI or registry number, or a more specific name']),
    candidates: shown
  }
}

function single(v, auth, extra = '', requested = null) {
  const about = [v.registered_as && `registry number ${v.registered_as}`, auth && `registry ${auth}`, `legal address ${v.registered_address}`].filter(Boolean).join(', ')
  const inc = v.incorporated ? `, incorporated ${v.incorporated}` : ', no creation date recorded by GLEIF'
  const lead = requested ? `The only GLEIF record matching ${requested} is ` : ''
  const legal = (v.alternative_names ?? []).filter(legalAlternative)
  const alts = legal.length ? ` (also recorded as ${legal.map(n => n.name).join(', ')})` : ''
  const answer = `${lead}${v.legal_name}${alts} (LEI ${v.registration_id}) is ${v.status_text} in GLEIF (entity status ${v.entity_status ?? 'unknown'}, LEI registration status ${v.registration_status ?? 'unknown'}): ${v.jurisdiction ? `jurisdiction ${jurLabel(v.jurisdiction)}` : 'jurisdiction not recorded'}, ${about}${inc}.${extra}${NO_DIRECTORS}`
  return answered(answer, {
    legal_name: v.legal_name, registration_id: v.registration_id, active: v.active, jurisdiction: v.jurisdiction, registered_address: v.registered_address, incorporated: v.incorporated,
    lei: v.lei, entity_status: v.entity_status, registration_status: v.registration_status, registered_as: v.registered_as, registry_authority: auth,
    registry_authority_id: v.registry_authority_id, headquarters_address: v.headquarters_address, alternative_names: v.alternative_names ?? []
  }, new Date().toISOString(), `GLEIF LEI records API (api.gleif.org), LEI ${v.registration_id}; GLEIF LEI data is published under CC0`)
}

async function run({ topic, company, jurisdiction, note = '' }) {
  if (topic === 'other') return invalid('This service looks up a company in the GLEIF LEI records: its legal name, LEI and registry number, jurisdiction, registered address, incorporation date and active status; the question is about something else.')
  const name = String(company ?? '').trim()
  if (!name) return unknown('No company name, LEI or registry number was given.', ['the company name, LEI or registry number'])
  if (!String(jurisdiction ?? '').trim()) return unknown('No jurisdiction was given; a company name is matched within its jurisdiction of registration.', ['the country or jurisdiction of registration'])
  const whereInput = String(jurisdiction).trim()
  const jur = jurisdictionOf(whereInput)
  if (!jur) return unknown(`"${whereInput}" is not a country, US state, Canadian province or jurisdiction code this service recognizes.`, ['a jurisdiction of registration such as GB, US-DE, Germany or Delaware'])
  const where = jurLabel(jur.code)
  const contradicted = v => !matchesJur(jur, v.jurisdiction) ? ` Note: the GLEIF record's jurisdiction is ${v.jurisdiction}, not ${where}.` : ''
  try {
    // 1. An LEI, answered first, straight from its record.
    if (/^[A-Za-z0-9]{20}$/.test(name) && /\d/.test(name) && /[A-Za-z]/.test(name)) {
      const j = await getJson(`${API}/lei-records/${encodeURIComponent(name.toUpperCase())}`, { timeout: 15000 })
      if (j?.data?.attributes) {
        const v = view(j.data.attributes), auth = v.registry_authority_id ? await authority(v.registry_authority_id).catch(() => null) : null
        return single(v, auth, contradicted(v) + note, null)
      }
      if (!isRegistryNumber(name)) return unknown(`No GLEIF LEI record was found for LEI ${name.toUpperCase()}.`, [`a valid LEI (a GLEIF record with that identifier)`])
    }

    // 2. A registry number: looked up as the registered-as number with its jurisdiction.
    if (isRegistryNumber(name)) {
      // The registered-as filter also returns numbers that merely contain the text, so only the same number counts.
      const regKey = s => String(s ?? '').toUpperCase().replace(/[\s.\-\/]/g, ''), own = regKey(name)
      const regs = [name, name.toUpperCase(), name.replace(/\s+/g, '')].filter((x, i, a) => a.indexOf(x) === i)
      let data = []
      for (const reg of regs) {
        const r = await gleif('lei-records', { 'filter[entity.registeredAs]': reg, 'filter[entity.jurisdiction]': jur.code, 'page[size]': '50' })
        data = r.data.filter(x => matchesJur(jur, x.attributes?.entity?.jurisdiction) && regKey(x.attributes?.entity?.registeredAs) === own)
        if (data.length) break
      }
      if (data.length === 1) {
        const v = view(data[0].attributes), auth = v.registry_authority_id ? await authority(v.registry_authority_id).catch(() => null) : null
        return single(v, auth, note, null)
      }
      if (data.length > 1) { const cands = data.map(x => view(x.attributes)).map(candidateOf); return ambiguity(cands, data.length, where, `Registry number ${name}`) }
      // Not registered under that number where we looked. Say whether another jurisdiction has exactly that number.
      const loose = await gleif('lei-records', { 'filter[entity.registeredAs]': name, 'page[size]': '10' })
      const elsewhere = loose.data.filter(x => x.attributes?.entity && regKey(x.attributes.entity.registeredAs) === own).map(x => candidateOf(view(x.attributes)))
      const extra = elsewhere.length ? ` GLEIF does list ${elsewhere.length === 1 ? 'a record' : 'records'} with that registry number elsewhere: ${list(elsewhere.slice(0, 3).map(candLine))}.` : ''
      return unknown(`No GLEIF record has registry number ${name} in ${where}.${extra}${NO_DIRECTORS}`, [`a GLEIF record with registry number ${name} in ${where}`])
    }

    // 3. A legal name: search within the jurisdiction under every legal-form spelling of the name (for example
    //    "Siemens AG" and "Siemens Aktiengesellschaft"); exact name matches after normalising the form come first,
    //    then alternative-language names through a full-text search; otherwise every candidate GLEIF returned is
    //    listed, with its LEI and status.
    const variants = nameVariants(name)
    const legal = new Map()
    let legalTotal = 0
    for (const variant of variants) {
      const found = await gleif('lei-records', { 'filter[entity.legalName]': variant, 'filter[entity.jurisdiction]': jur.code, 'page[size]': '50' })
      legalTotal = Math.max(legalTotal, found.total)
      for (const x of found.data) if (x.attributes?.entity && matchesJur(jur, x.attributes.entity.jurisdiction) && !legal.has(x.id)) legal.set(x.id, view(x.attributes))
    }
    const views = [...legal.values()]
    const exact = views.filter(v => carriesName(v, name))
    if (exact.length === 1) {
      const v = exact[0], auth = v.registry_authority_id ? await authority(v.registry_authority_id).catch(() => null) : null
      return single(v, auth, note, null)
    }
    if (exact.length > 1) return ambiguity(exact.map(candidateOf), exact.length, where, name)

    // No exact name yet: a full-text search finds records whose legal name is in another language, with the name in
    // otherNames (for example Toyota Motor Corporation for トヨタ自動車株式会社).
    const textHits = new Map()
    for (const variant of variants) {
      const ft = await gleif('lei-records', { 'filter[fulltext]': variant, 'filter[entity.jurisdiction]': jur.code, 'page[size]': '10' })
      for (const x of ft.data) if (x.attributes?.entity && matchesJur(jur, x.attributes.entity.jurisdiction) && !textHits.has(x.id)) textHits.set(x.id, view(x.attributes))
    }
    const ftViews = [...textHits.values()]
    const ftExact = ftViews.filter(v => carriesName(v, name))
    if (ftExact.length === 1) {
      const v = ftExact[0], auth = v.registry_authority_id ? await authority(v.registry_authority_id).catch(() => null) : null
      return single(v, auth, note, null)
    }
    if (ftExact.length > 1) return ambiguity(ftExact.map(candidateOf), ftExact.length, where, name)

    const pool = views.length ? views : ftViews
    if (!pool.length) {
      // Does GLEIF hold the name in another jurisdiction? Say so, without silently answering for the wrong one.
      const otherSeen = new Map()
      for (const variant of variants) {
        const other = await gleif('lei-records', { 'filter[entity.legalName]': variant, 'page[size]': '10' })
        for (const x of other.data) if (x.attributes?.entity && !otherSeen.has(x.id)) otherSeen.set(x.id, candidateOf(view(x.attributes)))
      }
      const away = [...otherSeen.values()]
      const exactAway = away.filter(v => carriesName(v, name))
      const show = (exactAway.length ? exactAway : away).slice(0, 5)
      const extra = show.length ? ` GLEIF does list ${exactAway.length ? 'the name' : 'closest matches'} in other jurisdictions: ${list(show.map(candLine))}.` : ''
      return { ...unknown(`No GLEIF record was found for "${name}" in ${where}.${extra}${NO_DIRECTORS}`, [`a GLEIF record for "${name}" registered in ${where}`]), ...(show.length ? { candidates: show } : {}) }
    }
    if (pool.length === 1) {
      // A single non-exact hit is a candidate, not the answer: the wording may be a shortened or misspelled name.
      const c = candidateOf(pool[0])
      return { ...unknown(`"${name}" is not an exact legal-name match in ${where}: the only close GLEIF record is ${candLine(c)}. Give the exact legal name or registry number to confirm it.${NO_DIRECTORS}`, ['the exact legal name, LEI or registry number']), candidates: [c] }
    }
    // Fuzzy matches only: list every candidate GLEIF returned, with LEI and status.
    const total = views.length ? Math.max(views.length, legalTotal) : ftViews.length
    return ambiguity(pool.map(candidateOf), total, where, `"${name}"`)
  } catch (e) {
    if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, ['a working GLEIF API'])
    throw e
  }
}

export const registry = {
  effort: 'low',
  schema: S.obj({ topic: S.one('registry', 'other'), company: S.maybeText, jurisdiction: S.maybeText }),
  guide: `Service: looks up a company's registration in the GLEIF LEI records: legal name, LEI (and registry number), jurisdiction, registered address, incorporation date and whether the entity is active (the entity's own status ACTIVE; the LEI registration status is reported separately). It does not hold directors or owners.
- topic: "registry" if the question asks about a company's registration, LEI, company number, legal name, registered address, jurisdiction, incorporation date, or whether the company is active / in good standing / dissolved / struck off, in any wording or language, even if the company or jurisdiction is missing. Also when it asks for a company's directors or owners (GLEIF does not hold them). "other" if the question is about something else: share price, products, revenue, a person, or a branch that is not a registered company.
- company: the company name or registry identifier as written ("Tesco PLC", "Apple Inc.", "Siemens Aktiengesellschaft", LEI "5493001KJTIIGC8Y1R12", company number "00445790"). Null if none is given.
- jurisdiction: the country, state or jurisdiction of registration as written ("United Kingdom", "UK", "GB", "Delaware", "US-DE", "California", "Germany", "Ontario"). Null if none is given.`,
  check: (f, q) => {
    if (typeof q === 'string' && q.length > 20000) return `the question is too long (${q.length} characters; the limit is 20000)`
    if (f.company !== null && !inText(f.company, q)) return `company "${f.company}" is not in the question`
    if (f.jurisdiction !== null && !inText(f.jurisdiction, q)) return `jurisdiction "${f.jurisdiction}" is not in the question`
    return null
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [nameKey(f.company ?? ''), jurisdictionOf(f.jurisdiction)?.code ?? fold(f.jurisdiction ?? '')]),
  run
}
