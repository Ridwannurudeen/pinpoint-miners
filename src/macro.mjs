import { getJson, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText } from './reader.mjs'

// Annual economic indicators in percent for a country and year, from the World Bank Open Data API
// (https://api.worldbank.org/v2, keyless). World Bank datasets are published under CC BY 4.0
// (https://datacatalog.worldbank.org/public-licenses). Code resolves the country and does every number.
const WB = 'https://api.worldbank.org/v2'
const HOUR = 3600000

// Indicator wordings and the World Bank indicator codes they stand for. Each wording maps to exactly one series:
// a wording that asks for a different measure (a policy rate, another gender-specific or per-capita figure) is
// refused in indicatorOf rather than matched to the nearest generic series.
const INDICATORS = [
  { key: 'unemployment', code: 'SL.UEM.TOTL.ZS', label: 'unemployment rate' },
  { key: 'female_unemployment', code: 'SL.UEM.TOTL.FE.ZS', label: 'female unemployment rate' },
  { key: 'male_unemployment', code: 'SL.UEM.TOTL.MA.ZS', label: 'male unemployment rate' },
  { key: 'youth_unemployment', code: 'SL.UEM.1524.ZS', label: 'youth unemployment rate (ages 15-24)' },
  { key: 'youth_unemployment_female', code: 'SL.UEM.1524.FE.ZS', label: 'female youth unemployment rate (ages 15-24)' },
  { key: 'youth_unemployment_male', code: 'SL.UEM.1524.MA.ZS', label: 'male youth unemployment rate (ages 15-24)' },
  { key: 'inflation_deflator', code: 'NY.GDP.DEFL.KD.ZG', label: 'inflation rate (GDP deflator)' },
  { key: 'inflation', code: 'FP.CPI.TOTL.ZG', label: 'inflation rate (consumer prices)' },
  { key: 'gdp_growth', code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth rate' },
  { key: 'gdp_per_capita_growth', code: 'NY.GDP.PCAP.KD.ZG', label: 'GDP per capita growth rate' },
  { key: 'population_growth', code: 'SP.POP.GROW', label: 'population growth rate' },
  { key: 'deposit_rate', code: 'FR.INR.DPST', label: 'deposit interest rate' },
  { key: 'real_interest', code: 'FR.INR.RINR', label: 'real interest rate' },
  { key: 'lending_rate', code: 'FR.INR.LEND', label: 'lending interest rate' }
]
const BY_KEY = Object.fromEntries(INDICATORS.map(i => [i.key, i]))
const YOUTH = /\b(?:youth|youths|young|teen|teens|teenagers?)\b|\b(?:15\s*(?:-|to)\s*24|15\s+to\s+24)\b|\bages?\s+15\b/
const FEMALE = /\b(?:female|females|women|woman|girls?)\b/
const MALE = /\b(?:male|males|men|man|boys?)\b/
// Central-bank policy rates and other rates that are not the World Bank's lending/deposit/real series are refused.
const POLICY_RATE = /\b(?:policy|key|bank|repo|reverse repo|discount|federal funds|fed funds|interbank|prime|mortgage|savings)\b.{0,25}\brate\b|\brate\b.{0,25}\b(?:policy|key|repo|federal funds|fed funds)\b|\bcentral bank\b/
export const indicatorOf = written => {
  if (typeof written !== 'string' || !written.trim()) return null
  const raw = written.trim(), upper = raw.toUpperCase()
  const byCode = INDICATORS.find(i => i.code === upper)
  if (byCode) return byCode
  const t = fold(raw)
  if (POLICY_RATE.test(t)) return null
  const hasUnemploy = /\bunemploy\w*\b|\bjobless\b/.test(t) || /\bilo\b/.test(t) && /\brate\b/.test(t)
  const youth = YOUTH.test(t), female = FEMALE.test(t), male = MALE.test(t)
  if (/\bper capita\b/.test(t)) return /\bgdp\b/.test(t) && /\bgrowth\b/.test(t) ? BY_KEY.gdp_per_capita_growth : null
  if (female || male) return hasUnemploy ? (youth ? (female ? BY_KEY.youth_unemployment_female : BY_KEY.youth_unemployment_male) : (female ? BY_KEY.female_unemployment : BY_KEY.male_unemployment)) : null
  if (youth) return hasUnemploy ? BY_KEY.youth_unemployment : null
  if (hasUnemploy) return BY_KEY.unemployment
  if (/deflator/.test(t)) return BY_KEY.inflation_deflator
  if (/inflation|cpi|consumer price/.test(t)) return BY_KEY.inflation
  if (/(gdp|econom\w*).{0,30}growth|growth.{0,30}(gdp|econom)|real gdp/.test(t)) return BY_KEY.gdp_growth
  if (/population.{0,30}growth|growth.{0,30}population/.test(t)) return BY_KEY.population_growth
  if (/deposit.{0,20}(interest )?rate|rate.{0,20}deposit/.test(t)) return BY_KEY.deposit_rate
  if (/real interest|interest rate.{0,15}real/.test(t)) return BY_KEY.real_interest
  if (/lending.{0,20}(interest )?rate|interest rate|lending rate/.test(t)) return BY_KEY.lending_rate
  return null
}
const SUPPORTED = 'It covers these World Bank percentage indicators: unemployment rate (SL.UEM.TOTL.ZS), female and male unemployment rates (SL.UEM.TOTL.FE.ZS, SL.UEM.TOTL.MA.ZS), youth unemployment rate and its female and male series (SL.UEM.1524.ZS, SL.UEM.1524.FE.ZS, SL.UEM.1524.MA.ZS), inflation / CPI (FP.CPI.TOTL.ZG), GDP deflator inflation (NY.GDP.DEFL.KD.ZG), GDP growth (NY.GDP.MKTP.KD.ZG), GDP per capita growth (NY.GDP.PCAP.KD.ZG), population growth (SP.POP.GROW), lending interest rate (FR.INR.LEND), real interest rate (FR.INR.RINR) and deposit interest rate (FR.INR.DPST). Central bank policy rates and other gender-specific or per-capita figures not listed are not covered.'

const fold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’'`]/g, ' ').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

// Country names, nicknames, demonyms and adjectives, grouped by World Bank ISO3 code. Each group also holds the
// canonical English name so a reader that normalises "aussie" to "Australia" is checked against the same country.
const ALIASES_BY_CODE = {
  USA: ['united states', 'united states of america', 'usa', 'us', 'u s', 'u s a', 'america', 'american', 'americans', 'the states', 'the united states', 'stateside', 'yank', 'yankee', 'yankees'],
  GBR: ['united kingdom', 'uk', 'u k', 'great britain', 'britain', 'british', 'brit', 'brits', 'briton', 'britons', 'england', 'english', 'englishman', 'englishmen', 'scotland', 'scottish', 'scots', 'wales', 'welsh', 'northern ireland', 'pom', 'pommy', 'poms'],
  AUS: ['australia', 'aussie', 'aussies', 'oz', 'ozzie', 'australian', 'australians', 'down under'],
  NZL: ['new zealand', 'kiwi', 'kiwis', 'new zealander', 'new zealanders'],
  CAN: ['canada', 'canadian', 'canadians', 'canuck', 'canucks'],
  IRL: ['ireland', 'republic of ireland', 'irish', 'irishman', 'irishmen', 'emerald isle'],
  FRA: ['france', 'french', 'frenchman', 'frenchmen', 'frogs'],
  DEU: ['germany', 'german', 'germans', 'deutschland'],
  ESP: ['spain', 'spanish', 'spaniard', 'spaniards'],
  PRT: ['portugal', 'portuguese'],
  ITA: ['italy', 'italian', 'italians'],
  NLD: ['netherlands', 'the netherlands', 'holland', 'dutch', 'dutchie', 'dutchman', 'dutchmen'],
  BEL: ['belgium', 'belgian', 'belgians'],
  LUX: ['luxembourg', 'luxembourger'],
  CHE: ['switzerland', 'swiss', 'swissman'],
  AUT: ['austria', 'austrian', 'austrians'],
  SWE: ['sweden', 'swedish', 'swede', 'swedes'],
  NOR: ['norway', 'norwegian', 'norwegians'],
  DNK: ['denmark', 'danish', 'dane', 'danes'],
  FIN: ['finland', 'finnish', 'finn', 'finns'],
  ISL: ['iceland', 'icelandic', 'icelander'],
  POL: ['poland', 'polish', 'pole', 'poles'],
  CZE: ['czech republic', 'czechia', 'czech', 'czechs'],
  SVK: ['slovakia', 'slovak', 'slovaks'],
  HUN: ['hungary', 'hungarian', 'hungarians'],
  ROU: ['romania', 'romanian', 'romanians'],
  BGR: ['bulgaria', 'bulgarian', 'bulgarians'],
  GRC: ['greece', 'greek', 'greeks'],
  HRV: ['croatia', 'croatian', 'croats'],
  SRB: ['serbia', 'serbian', 'serbs'],
  SVN: ['slovenia', 'slovenian', 'slovene'],
  EST: ['estonia', 'estonian', 'estonians'],
  LVA: ['latvia', 'latvian', 'latvians'],
  LTU: ['lithuania', 'lithuanian', 'lithuanians'],
  UKR: ['ukraine', 'ukrainian', 'ukrainians'],
  RUS: ['russia', 'russian federation', 'russian', 'russians', 'ruski'],
  BLR: ['belarus', 'belarusian', 'belarusians'],
  TUR: ['turkey', 'türkiye', 'turkiye', 'turkish', 'turk', 'turks'],
  ISR: ['israel', 'israeli', 'israelis'],
  SAU: ['saudi arabia', 'saudi', 'saudis', 'saudi arabian'],
  ARE: ['uae', 'united arab emirates', 'emirati', 'emiratis'],
  QAT: ['qatar', 'qatari', 'qataris'],
  KWT: ['kuwait', 'kuwaiti', 'kuwaitis'],
  BHR: ['bahrain', 'bahraini'],
  OMN: ['oman', 'omani'],
  EGY: ['egypt', 'egyptian', 'egyptians'],
  MAR: ['morocco', 'moroccan', 'moroccans'],
  DZA: ['algeria', 'algerian', 'algerians'],
  TUN: ['tunisia', 'tunisian', 'tunisians'],
  LBY: ['libya', 'libyan', 'libyans'],
  ZAF: ['south africa', 'south african', 'south africans', 'springbok', 'springboks'],
  NGA: ['nigeria', 'nigerian', 'nigerians'],
  KEN: ['kenya', 'kenyan', 'kenyans'],
  ETH: ['ethiopia', 'ethiopian', 'ethiopians'],
  GHA: ['ghana', 'ghanaian', 'ghanaians'],
  TZA: ['tanzania', 'tanzanian', 'tanzanians'],
  UGA: ['uganda', 'ugandan', 'ugandans'],
  IND: ['india', 'indian', 'indians', 'bharat'],
  PAK: ['pakistan', 'pakistani', 'pakistanis'],
  BGD: ['bangladesh', 'bangladeshi', 'bangladeshis'],
  LKA: ['sri lanka', 'sri lankan', 'sri lankans'],
  NPL: ['nepal', 'nepali', 'nepalese'],
  CHN: ['china', 'china p r', 'prc', 'pr china', 'chinese', 'mainland china', 'red china'],
  JPN: ['japan', 'japanese', 'japanese people', 'nippon'],
  KOR: ['south korea', 'republic of korea', 'korea south', 'korean', 'koreans', 'south korean', 'south koreans'],
  PRK: ['north korea', 'dprk', 'democratic peoples republic of korea', 'korea north', 'north korean'],
  TWN: ['taiwan', 'taiwanese', 'chinese taipei'],
  THA: ['thailand', 'thai', 'thais'],
  VNM: ['vietnam', 'viet nam', 'vietnamese'],
  PHL: ['philippines', 'the philippines', 'filipino', 'filipinos', 'filipina', 'filipinas', 'pinoy', 'pinay'],
  IDN: ['indonesia', 'indonesian', 'indonesians'],
  MYS: ['malaysia', 'malaysian', 'malaysians'],
  SGP: ['singapore', 'singaporean', 'singaporeans'],
  KHM: ['cambodia', 'cambodian', 'cambodians'],
  MMR: ['myanmar', 'burma', 'burmese'],
  MEX: ['mexico', 'mexican', 'mexicans'],
  BRA: ['brazil', 'brasil', 'brazilian', 'brazilians'],
  ARG: ['argentina', 'argentinian', 'argentine', 'argentinians'],
  CHL: ['chile', 'chilean', 'chileans'],
  COL: ['colombia', 'colombian', 'colombians'],
  PER: ['peru', 'peruvian', 'peruvians'],
  VEN: ['venezuela', 'venezuelan', 'venezuelans'],
  ECU: ['ecuador', 'ecuadorian', 'ecuadorians'],
  BOL: ['bolivia', 'bolivian', 'bolivians'],
  PRY: ['paraguay', 'paraguayan'],
  URY: ['uruguay', 'uruguayan'],
  CUB: ['cuba', 'cuban', 'cubans'],
  DOM: ['dominican republic', 'dominican'],
  GTM: ['guatemala', 'guatemalan'],
  HND: ['honduras', 'honduran'],
  SLV: ['el salvador', 'salvadoran'],
  NIC: ['nicaragua', 'nicaraguan'],
  CRI: ['costa rica', 'costa rican'],
  PAN: ['panama', 'panamanian'],
  JAM: ['jamaica', 'jamaican', 'jamaicans'],
  TTO: ['trinidad and tobago', 'trinidadian'],
  IRN: ['iran', 'iran islamic rep', 'iranian', 'iranians', 'persian', 'persians'],
  IRQ: ['iraq', 'iraqi', 'iraqis'],
  SYR: ['syria', 'syrian arab republic', 'syrian', 'syrians'],
  LBN: ['lebanon', 'lebanese'],
  JOR: ['jordan', 'jordanian', 'jordanians'],
  YEM: ['yemen', 'yemen rep', 'yemeni', 'yemenis'],
  AFG: ['afghanistan', 'afghan', 'afghans', 'afghani'],
  KAZ: ['kazakhstan', 'kazakh', 'kazakhs'],
  UZB: ['uzbekistan', 'uzbek', 'uzbeks'],
  AZE: ['azerbaijan', 'azerbaijani', 'azerbaijanis'],
  GEO: ['georgia', 'georgian', 'georgians'],
  ARM: ['armenia', 'armenian', 'armenians'],
  MDA: ['moldova', 'moldovan', 'moldovans'],
  CYP: ['cyprus', 'cypriot', 'cypriots'],
  MLT: ['malta', 'maltese'],
  ALB: ['albania', 'albanian', 'albanians'],
  MKD: ['macedonia', 'north macedonia', 'macedonian', 'macedonians'],
  BIH: ['bosnia and herzegovina', 'bosnian', 'bosnians'],
  MNE: ['montenegro', 'montenegrin'],
  MNG: ['mongolia', 'mongolian', 'mongolians'],
  ZWE: ['zimbabwe', 'zimbabwean', 'zimbabweans'],
  ZMB: ['zambia', 'zambian', 'zambians'],
  MOZ: ['mozambique', 'mozambican'],
  AGO: ['angola', 'angolan', 'angolans'],
  CMR: ['cameroon', 'cameroonian'],
  CIV: ['ivory coast', 'cote d ivoire', 'cote divoire', 'ivorian', 'ivoirian'],
  SEN: ['senegal', 'senegalese'],
  SDN: ['sudan', 'sudanese'],
  COD: ['dr congo', 'drc', 'democratic republic of the congo', 'congo kinshasa', 'congolese'],
  COG: ['republic of the congo', 'congo brazzaville', 'congo'],
  GMB: ['gambia', 'the gambia', 'gambian'],
  BHS: ['bahamas', 'the bahamas', 'bahamian'],
  KGZ: ['kyrgyzstan', 'kyrgyz'],
  FSM: ['micronesia', 'micronesian'],
  PSE: ['palestine', 'palestinian territories', 'palestinian', 'palestinians', 'gaza', 'west bank'],
  HKG: ['hong kong', 'hongkong', 'hong konger', 'hongkonger'],
  MAC: ['macau', 'macao', 'macanese'],
  CPV: ['cape verde', 'cabo verde', 'cape verdean'],
  SWZ: ['swaziland', 'eswatini', 'swazi'],
  TLS: ['east timor', 'timor leste', 'timorese'],
  BRN: ['brunei', 'bruneian'],
  LAO: ['laos', 'lao', 'laotian'],
}
const COUNTRY_ALIASES = Object.fromEntries(Object.entries(ALIASES_BY_CODE).flatMap(([code, names]) => names.map(n => [fold(n), code])))
const CODE_ALIASES = Object.fromEntries(Object.entries(ALIASES_BY_CODE).map(([code, names]) => [code, names.map(fold)]))

async function loadCountries() {
  const r = await getJson(`${WB}/country?format=json&per_page=400`, { timeout: 15000 })
  if (!Array.isArray(r) || !Array.isArray(r[1])) throw new SourceError('World Bank API: the country list could not be read')
  const list = r[1].filter(c => c && c.id && c.name && c.region?.id !== 'NA')
  if (!list.length) throw new SourceError('World Bank API: the country list is empty')
  const index = new Map(), add = (key, entry) => { if (!key) return; const set = index.get(key) ?? new Set(); set.add(entry); index.set(key, set) }
  for (const c of list) {
    const entry = { id: String(c.id).toUpperCase(), iso2: String(c.iso2Code ?? '').toUpperCase(), name: c.name, region: c.region?.value ?? '' }
    add(fold(c.name), entry); add(fold(entry.id), entry); add(fold(entry.iso2), entry)
    // "Korea, Rep." and "Gambia, The": the part before the comma, which can be shared by several countries.
    const before = c.name.includes(',') ? c.name.slice(0, c.name.indexOf(',')) : c.name
    add(fold(before), entry)
    if (/^St[.]?\s/i.test(c.name)) add(fold(c.name.replace(/^St[.]?\s/i, 'Saint ')), entry)
    if (/ SAR, China$/i.test(c.name)) add(fold(c.name.replace(/ SAR, China$/i, '')), entry)
  }
  for (const [key, code] of Object.entries(COUNTRY_ALIASES)) { const entry = list.find(c => String(c.id).toUpperCase() === code); if (entry) add(fold(key), index.get(fold(code))?.values().next().value ?? entry) }
  return { list, index }
}
const countries = memo(loadCountries, 1, 24 * HOUR)

async function findCountry(written) {
  const { index } = await countries(), text = String(written).trim(), up = text.toUpperCase()
  // An ISO3 or ISO2 code first, read as typed.
  const byCode = index.get(fold(up))
  if (byCode?.size === 1 && /^[A-Za-z]{2,3}$/.test(text)) return { entry: [...byCode][0] }
  let set = index.get(fold(text))
  if (!set) { const stripped = fold(text).replace(/^(the )/, '').replace(/ s$/, ''); set = index.get(stripped) }
  if (!set) return { fault: unknown(`"${text}" is not a country or territory in the World Bank's country list.`, [`a World Bank country name or its ISO code`]) }
  if (set.size > 1) {
    const names = [...set].map(e => `${e.name} (${e.id})`).sort()
    return { fault: unknown(`"${text}" fits several World Bank countries: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}. Name the one meant or give its three-letter code.`, [`which country "${text}" means`]) }
  }
  return { entry: [...set][0] }
}

async function indicatorData(countryCode, indicatorCode) {
  const url = `${WB}/country/${encodeURIComponent(countryCode)}/indicator/${encodeURIComponent(indicatorCode)}?format=json&per_page=100`
  const r = await getJson(url, { timeout: 15000 })
  if (!Array.isArray(r) || !Array.isArray(r[1])) throw new SourceError('World Bank API: the indicator reply could not be read')
  const [meta, rows] = r
  const values = rows.filter(row => row && row.value !== null && row.value !== undefined && row.value !== '' && Number.isFinite(Number(row.value)))
    .map(row => ({ year: Number(row.date), value: Number(row.value), title: row.indicator?.value ?? null, name: row.country?.value ?? null }))
    .sort((a, b) => b.year - a.year)
  return { meta, rows, values }
}

export const fields = ['rate_pct', 'country', 'country_code', 'indicator', 'indicator_code', 'year', 'updated']

const text = x => typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
export function direct(b) {
  const country = text(b.country), indicator = text(b.indicator)
  if (!country && !indicator) return null
  const year = text(b.year), query = text(b.query)
  return { topic: 'indicator', indicator: indicator ?? '', country: country ?? '', year: year ?? null, claim: null, note: query && query !== country && query !== indicator ? ' Only the indicator, country and year fields were used here, not the question sent beside it.' : '' }
}

const withThe = name => /^(United |Netherlands$|Philippines$|Bahamas|Gambia|Cayman Islands|Solomon Islands|Marshall Islands|Turks and Caicos|Virgin Islands)/.test(name) ? `the ${name}` : name

async function run({ topic, indicator, country, year, claim, note = '' }) {
  if (topic === 'other') return invalid('This service gives annual economic indicators of countries, in percent, from the World Bank (unemployment rate, inflation, GDP growth and similar); the question is about something else.')
  if (!indicator || !String(indicator).trim()) return unknown(`No economic indicator was named. ${SUPPORTED}`, ['the indicator, for example unemployment rate'])
  const ind = indicatorOf(String(indicator))
  if (!ind) return unknown(`"${String(indicator).trim()}" is not an indicator this service reads. ${SUPPORTED}`, ['a World Bank percentage indicator such as the unemployment rate'])
  if (!country || !String(country).trim()) return unknown('No country was named.', ['the country'])
  let yr = null
  if (year !== null && year !== undefined && String(year).trim() !== '') {
    const s = String(year).trim()
    if (!/^\d{4}$/.test(s)) return invalid(`"${s}" is not a year; give a four-digit year from 1960 to 2100.`, ['a year from 1960 to 2100'])
    yr = Number(s)
    if (yr < 1960 || yr > 2100) return invalid(`${yr} is outside the years 1960 to 2100 this service covers.`, ['a year from 1960 to 2100'])
  }
  try {
    const found = await findCountry(country)
    if (found.fault) return found.fault
    const entry = found.entry
    const { meta, values } = await indicatorData(entry.id, ind.code)
    const updated = meta?.lastupdated ?? null, latest = values[0] ?? null
    const chosen = yr === null ? latest : values.find(v => v.year === yr) ?? null
    if (!chosen) {
      const why = latest ? `; the newest year with a value is ${latest.year}` : '; no year has a published value'
      const when = yr === null ? 'any year' : String(yr)
      return unknown(`No value is published for ${entry.name} in ${when} for ${ind.label} (World Bank indicator ${ind.code}, data updated ${updated ?? 'date not given'})${why}.`, [`a published World Bank value for ${entry.name} in ${when}`])
    }
    const rate = Number(chosen.value.toFixed(6)), title = chosen.title ?? ind.label, isLatest = !!latest && chosen.year === latest.year
    const line = `${rate} percent was the ${ind.label} in ${withThe(entry.name)} in ${chosen.year}${isLatest ? ', the latest year with a value' : ''} (World Bank indicator ${ind.code}, ${title}, data updated ${updated ?? 'date not given'}).`
    const lead = claim ? judge(claim, rate, 0.005) : ''
    return answered(lead + line + note, {
      rate_pct: rate, country: entry.name, country_code: entry.id, indicator: title, indicator_code: ind.code, year: chosen.year, updated
    }, updated ?? String(chosen.year), `World Bank Open Data API (api.worldbank.org), indicator ${ind.code} for ${entry.id}; World Bank datasets CC BY 4.0`)
  } catch (e) {
    if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, ['a working World Bank API'])
    throw e
  }
}

export const macro = {
  effort: 'low',
  schema: S.obj({ topic: S.one('indicator', 'other'), indicator: S.maybeText, country: S.maybeText, year: S.maybeText, claim: CLAIM }),
  guide: `Service: gives an annual economic indicator of a country or territory, in percent, from World Bank data: unemployment rate, female or male unemployment rate, youth unemployment rate (and its female/male series), inflation (CPI), GDP deflator inflation, GDP growth, GDP per capita growth, population growth, lending interest rate, real interest rate or deposit interest rate. A wording is mapped to exactly one series; central bank policy rates and other gender-specific or per-capita figures not in that list are refused, not mapped to a different indicator.
- topic: "indicator" if any part of the question asks for such a statistic of a country or territory for a year or for the latest available year, in any wording or language, even if the country, indicator or year is missing. "other" if it asks for something else: a forecast, a stock or exchange rate, company figures, an explanation, or a non-percentage figure such as GDP in dollars or population in people (a central bank policy rate may be sent here as topic "indicator" with its wording; code refuses it).
- indicator: the indicator asked for, as written ("unemployment rate", "jobless rate", "female unemployment rate", "male unemployment rate", "youth unemployment", "inflation", "CPI", "GDP growth", "GDP per capita growth", "population growth", "lending interest rate", "real interest rate", or a World Bank code such as SL.UEM.TOTL.ZS). Keep every qualifier the question uses (female, male, youth, per capita, policy, central bank); never drop one. A year inside the wording ("2015 unemployment rate") stays part of the wording; code reads it as the total unemployment rate. Null if none is given.
- country: the country or territory asked for, copied as written ("United States", "USA", "the States", "UK", "British", "South Korea", "aussie", "Côte d'Ivoire"); nicknames, demonyms and adjectives are resolved in code. Null if none is given.
- year: the four-digit year asked for, as written ("2020"); null if the question asks for the latest, newest, most recent or current available year, or gives no year. Never work out or convert a year.
- claim: the stated value of the indicator in percent, to confirm or compare. ${CLAIM_GUIDE} Leave it null when no percentage figure is stated.`,
  check: (f, q) => {
    if (typeof q === 'string' && q.length > 20000) return `the question is too long (${q.length} characters; the limit is 20000)`
    if (f.indicator !== null && !inText(f.indicator, q)) return `indicator "${f.indicator}" is not in the question`
    if (f.country !== null && !inText(f.country, q)) {
      const code = COUNTRY_ALIASES[fold(f.country)], qf = ` ${fold(q)} `
      const known = code && (CODE_ALIASES[code] ?? []).some(a => qf.includes(` ${a} `))
      if (!known) return `country "${f.country}" is not in the question`
    }
    if (f.year !== null && !inText(f.year, q) && !( /^\d{4}$/.test(f.year) && numberInText(Number(f.year), q))) return `year "${f.year}" is not in the question`
    if (f.claim && !numberInText(f.claim.figure, q)) return `${f.claim.figure} is not in the question`
    return null
  },
  key: f => {
    if (f.topic === 'other') return JSON.stringify(['other'])
    const ind = indicatorOf(f.indicator)
    const country = COUNTRY_ALIASES[fold(f.country ?? '')] ?? fold(f.country ?? '')
    return JSON.stringify([country, ind ? ind.code : fold(f.indicator ?? ''), f.year === null ? null : String(f.year).trim(), f.claim])
  },
  run
}
