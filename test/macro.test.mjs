import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { macro, direct, fields, indicatorOf } from '../src/macro.mjs'
import { read } from '../src/reader.mjs'

const realFetch = globalThis.fetch
const COUNTRY = (id, iso2, name, region = 'Region') => ({ id, iso2Code: iso2, name, region: { id: 'RG', value: region } })
const COUNTRIES = [
  COUNTRY('USA', 'US', 'United States'), COUNTRY('GBR', 'GB', 'United Kingdom'), COUNTRY('KOR', 'KR', 'Korea, Rep.'), COUNTRY('PRK', 'KP', "Korea, Dem. People's Rep."),
  COUNTRY('DEU', 'DE', 'Germany'), COUNTRY('CIV', 'CI', "Cote d'Ivoire"), COUNTRY('BHS', 'BS', 'Bahamas, The'), COUNTRY('TUR', 'TR', 'Turkiye'), COUNTRY('COD', 'CD', 'Congo, Dem. Rep.'), COUNTRY('COG', 'CG', 'Congo, Rep.'), COUNTRY('IND', 'IN', 'India'),
  COUNTRY('AUS', 'AU', 'Australia'), COUNTRY('CAN', 'CA', 'Canada'), COUNTRY('NZL', 'NZ', 'New Zealand'), COUNTRY('FRA', 'FR', 'France'), COUNTRY('JPN', 'JP', 'Japan'),
  { id: 'WLD', iso2Code: '1W', name: 'World', region: { id: 'NA', value: 'Aggregates' } }
]
const row = (code, ind, date, value, title = 'Unemployment, total (% of total labor force) (modeled ILO estimate)') => ({ indicator: { id: ind, value: title }, country: { id: code.slice(0, 2), value: code }, countryiso3code: code, date: String(date), value })
const META = { page: 1, pages: 1, per_page: 100, total: 3, lastupdated: '2026-12-16' }
let downData, dataDown, badShape, world
const UEM = 'SL.UEM.TOTL.ZS'
beforeEach(() => {
  downData = null; dataDown = false; badShape = false
  world = {
    [`USA:${UEM}`]: [row('USA', UEM, 2025, 4.198), row('USA', UEM, 2024, 4.022), row('USA', UEM, 2022, 3.61), row('USA', UEM, 2021, null)],
    [`GBR:${UEM}`]: [row('GBR', UEM, 2025, 4.746)],
    [`KOR:${UEM}`]: [row('KOR', UEM, 2025, 2.8)],
    [`IND:${UEM}`]: [],
    'USA:FP.CPI.TOTL.ZG': [row('USA', 'FP.CPI.TOTL.ZG', 2024, 2.94949, 'Inflation, consumer prices (annual %)')],
    'USA:NY.GDP.MKTP.KD.ZG': [row('USA', 'NY.GDP.MKTP.KD.ZG', 2024, 2.793, 'GDP growth (annual %)')],
    'USA:SP.POP.GROW': [row('USA', 'SP.POP.GROW', 2024, 0.5276, 'Population growth (annual %)')]
  }
})
after(() => { globalThis.fetch = realFetch })
globalThis.fetch = async url => {
  const u = new URL(url)
  if (u.host !== 'api.worldbank.org') throw new Error(`unexpected URL ${url}`)
  if (u.pathname === '/v2/country') return Response.json([{ page: 1, pages: 1, per_page: 400, total: COUNTRIES.length }, COUNTRIES])
  if (dataDown || downData && url.includes(downData)) return new Response('busy', { status: 503 })
  const m = u.pathname.match(/^\/v2\/country\/([^/]+)\/indicator\/([^/]+)$/)
  if (!m) return new Response('', { status: 404 })
  const rows = world[`${m[1]}:${m[2]}`] ?? []
  if (badShape) return Response.json([META])
  return Response.json([{ ...META, total: rows.length }, rows])
}
// Like the server's wrapper: a reply that is not answered has every result field null.
const ask = async body => {
  const r = await macro.run(typeof body === 'string' ? { topic: 'indicator', indicator: 'unemployment rate', country: body, year: null, claim: null } : direct(body))
  return r.status === 'answered' ? r : { rate_pct: null, country: null, country_code: null, indicator: null, indicator_code: null, year: null, updated: null, ...r }
}

test('the latest unemployment rate is the newest year with a value, and the reply says which', async () => {
  const r = await ask({ country: 'United States', indicator: 'unemployment rate' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.rate_pct, r.country, r.country_code, r.indicator_code, r.year, r.updated], [4.198, 'United States', 'USA', 'SL.UEM.TOTL.ZS', 2025, '2026-12-16'])
  assert.match(r.answer, /^4\.198 percent was the unemployment rate in the United States in 2025, the latest year with a value \(World Bank indicator SL\.UEM\.TOTL\.ZS, Unemployment, total \(% of total labor force\) \(modeled ILO estimate\), data updated 2026-12-16\)\.$/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'rate_pct')
  assert.ok(fields.every(f => f in r))
  assert.equal(r.as_of, '2026-12-16')
  assert.match(r.source, /World Bank Open Data API.*CC BY 4\.0/)
})
test('a stated year is read as that year, or refused without a value; the latest year is still named', async () => {
  const r = await ask({ country: 'United States', indicator: 'unemployment rate', year: 2022 })
  assert.deepEqual([r.status, r.rate_pct, r.year], ['answered', 3.61, 2022])
  assert.doesNotMatch(r.answer, /latest year/)
  const now = await ask({ country: 'United States', indicator: 'unemployment rate', year: '2025' })
  assert.match(now.answer, /in 2025, the latest year with a value/)
  for (const year of [2021, 2027, 2030]) {
    const miss = await ask({ country: 'United States', indicator: 'unemployment rate', year })
    assert.equal(miss.status, 'cannot_determine'); assert.equal(miss.rate_pct, null); assert.equal(miss.year, null)
    assert.match(miss.answer, new RegExp(`No value is published for United States in ${year} for unemployment rate \\(World Bank indicator SL\\.UEM\\.TOTL\\.ZS, data updated 2026-12-16\\); the newest year with a value is 2025\\.`))
    assert.deepEqual(miss.missing, [`a published World Bank value for United States in ${year}`])
  }
})
test('country names, aliases and codes; an ambiguous name lists the candidates and never picks', async () => {
  const uk = await ask({ country: 'UK', indicator: 'unemployment rate' })
  assert.deepEqual([uk.rate_pct, uk.country, uk.country_code], [4.746, 'United Kingdom', 'GBR'])
  assert.match(uk.answer, /^4\.746 percent was the unemployment rate in the United Kingdom in 2025/)
  const sk = await ask({ country: 'South Korea', indicator: 'unemployment rate' })
  assert.deepEqual([sk.country, sk.country_code, sk.rate_pct], ['Korea, Rep.', 'KOR', 2.8])
  const korea = await ask({ country: 'Korea', indicator: 'unemployment rate' })
  assert.equal(korea.status, 'cannot_determine'); assert.match(korea.answer, /Korea, Dem\. People's Rep\. \(PRK\) and Korea, Rep\. \(KOR\)/); assert.equal(korea.rate_pct, null)
  const congo = await ask({ country: 'Congo', indicator: 'unemployment rate' })
  assert.equal(congo.status, 'cannot_determine'); assert.match(congo.answer, /Congo, Dem\. Rep\. \(COD\).*Congo, Rep\. \(COG\)/)
  for (const [name, code] of [['Türkiye', 'TUR'], ['Côte d\'Ivoire', 'CIV'], ['Bahamas', 'BHS'], ['USA', 'USA'], ['us', 'USA'], ['GB', 'GBR']]) {
    world[`${code}:${UEM}`] = [row(code, UEM, 2025, 5.5)]
    const r = await ask({ country: name, indicator: 'unemployment rate' })
    assert.deepEqual([r.status, r.country_code, r.rate_pct], ['answered', code, 5.5], name)
  }
  const nowhere = await ask({ country: 'Narnia', indicator: 'unemployment rate' })
  assert.equal(nowhere.status, 'cannot_determine'); assert.match(nowhere.answer, /"Narnia" is not a country or territory in the World Bank's country list/)
  const worldAgg = await ask({ country: 'World', indicator: 'unemployment rate' })
  assert.equal(worldAgg.status, 'cannot_determine')
  const none = await ask({ country: 'United States', indicator: 'unemployment rate' })
  assert.equal(none.status, 'answered') // the aggregate is not in the country list; every real country still resolves
})
test('country nicknames, demonyms and adjectives resolve, and the reader check accepts the alias either way', async () => {
  world[`AUS:${UEM}`] = [row('AUS', UEM, 2021, 5.022), row('AUS', UEM, 2025, 4.1)]
  world[`GBR:${UEM}`] = [row('GBR', UEM, 2025, 4.746)]
  world[`NZL:${UEM}`] = [row('NZL', UEM, 2025, 3.9)]
  world[`CAN:${UEM}`] = [row('CAN', UEM, 2015, 6.945)]
  world[`USA:${UEM}`] = [row('USA', UEM, 2025, 4.198)]
  for (const [country, code, year, value] of [['aussie', 'AUS', 2021, 5.022], ['Aussie', 'AUS', 2021, 5.022], ['Australian', 'AUS', 2021, 5.022],
    ['British', 'GBR', 2025, 4.746], ['Brit', 'GBR', 2025, 4.746], ['the States', 'USA', 2025, 4.198], ['American', 'USA', 2025, 4.198],
    ['Kiwi', 'NZL', 2025, 3.9], ['Canuck', 'CAN', 2015, 6.945], ['Oz', 'AUS', 2021, 5.022]]) {
    const r = await ask({ country, indicator: 'unemployment rate', year })
    assert.deepEqual([r.status, r.country_code, r.rate_pct], ['answered', code, value], country)
  }
  const q = 'aussie jobless rate 2021 pls'
  const f = { topic: 'indicator', indicator: 'jobless rate', country: 'aussie', year: '2021', claim: null }
  assert.equal(macro.check(f, q), null)
  // A reader that normalises the nickname to the World Bank name is still checked against the question.
  const g = { ...f, country: 'Australia' }
  assert.equal(macro.check(g, q), null)
  assert.equal(macro.key(f), macro.key(g))
  assert.match(macro.check({ ...f, country: 'Canada' }, q), /country "Canada" is not in the question/)
  const reader = { name: 'fake', read: async () => g }
  const { fields: found } = await read(macro, q, [reader, reader])
  assert.deepEqual(found, g)
  const r = await macro.run(found)
  assert.deepEqual([r.status, r.country_code, r.rate_pct, r.year], ['answered', 'AUS', 5.022, 2021])
  assert.match(r.answer, /^5\.022 percent was the unemployment rate in Australia in 2021/)
})
test('indicator wordings and codes map to World Bank codes; unsupported ones say what is covered', async () => {
  for (const [label, code] of [['unemployment rate', UEM], ['jobless rate', UEM], ['SL.UEM.TOTL.ZS', UEM], ['inflation', 'FP.CPI.TOTL.ZG'], ['CPI', 'FP.CPI.TOTL.ZG'], ['consumer price inflation', 'FP.CPI.TOTL.ZG'], ['GDP growth', 'NY.GDP.MKTP.KD.ZG'], ['economic growth rate', 'NY.GDP.MKTP.KD.ZG'], ['population growth', 'SP.POP.GROW'], ['youth unemployment rate', 'SL.UEM.1524.ZS']]) assert.equal(indicatorOf(label)?.code, code, label)
  assert.equal(indicatorOf('GDP'), null)
  const inf = await ask({ country: 'United States', indicator: 'inflation', year: 2024 })
  assert.deepEqual([inf.rate_pct, inf.indicator_code, inf.indicator], [2.94949, 'FP.CPI.TOTL.ZG', 'Inflation, consumer prices (annual %)'])
  assert.match(inf.answer, /^2\.94949 percent was the inflation rate \(consumer prices\) in the United States in 2024/)
  const gdp = await ask({ country: 'United States', indicator: 'GDP', year: 2024 })
  assert.equal(gdp.status, 'cannot_determine'); assert.match(gdp.answer, /"GDP" is not an indicator this service reads/); assert.match(gdp.answer, /SL\.UEM\.TOTL\.ZS/)
  const noInd = await macro.run({ topic: 'indicator', indicator: null, country: 'United States', year: null, claim: null })
  assert.equal(noInd.status, 'cannot_determine'); assert.match(noInd.answer, /No economic indicator was named/)
  const noCountry = await macro.run({ topic: 'indicator', indicator: 'unemployment rate', country: null, year: null, claim: null })
  assert.equal(noCountry.status, 'cannot_determine'); assert.match(noCountry.answer, /No country was named/)
  assert.deepEqual(noCountry.missing, ['the country'])
})
test('bad years and other topics are invalid; a source that fails is unknown, never a figure', async () => {
  for (const year of ['twenty twenty', '24', 1800, 2200, '2024.5']) {
    const r = await ask({ country: 'United States', indicator: 'unemployment rate', year })
    assert.equal(r.status, 'invalid_input', String(year)); assert.match(r.answer, /year|years/); assert.equal(r.rate_pct, null)
  }
  assert.equal((await macro.run({ topic: 'other', indicator: 'unemployment rate', country: 'United States', year: null, claim: null })).status, 'invalid_input')
  dataDown = true
  const r = await ask({ country: 'United States', indicator: 'unemployment rate' })
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /data source could not be read just now \(api\.worldbank\.org: HTTP 503\)/); assert.equal(r.rate_pct, null)
  dataDown = false; badShape = true
  const bad = await ask({ country: 'United States', indicator: 'unemployment rate' })
  assert.equal(bad.status, 'cannot_determine'); assert.match(bad.answer, /the indicator reply could not be read/)
  // A country list that cannot be read is caught too, with a fresh copy of the module so that nothing is remembered.
  badShape = false; dataDown = true
  const fresh = await import(`../src/macro.mjs?down=${Date.now()}`)
  const noList = await fresh.macro.run(fresh.direct({ country: 'United States', indicator: 'unemployment rate' }))
  assert.equal(noList.status, 'cannot_determine'); assert.match(noList.answer, /data source could not be read just now/)
})
test('a stated percentage gets a yes or a no; a year with no data is not answered', async () => {
  const yes = await macro.run({ topic: 'indicator', indicator: 'unemployment rate', country: 'United States', year: null, claim: { figure: 4.2, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 4\.2 is right to within 0\.5%: 4\.198 percent was the unemployment rate in the United States in 2025/)
  const no = await macro.run({ topic: 'indicator', indicator: 'unemployment rate', country: 'United States', year: null, claim: { figure: 5, compare: 'equal' } })
  assert.match(no.answer, /^No, 5 is 19% too high: 4\.198 percent/)
  world['IND:SL.UEM.TOTL.ZS'] = []
  const empty = await ask({ country: 'India', indicator: 'unemployment rate' })
  assert.equal(empty.status, 'cannot_determine'); assert.match(empty.answer, /no year has a published value/)
})
test('item 10: "2015 unemployment rate" is total unemployment; female, per-capita and policy-rate wordings are covered or refused', async () => {
  assert.equal(indicatorOf('2015 unemployment rate')?.code, UEM)
  assert.equal(indicatorOf('unemployment rate 2015')?.code, UEM)
  assert.equal(indicatorOf('2015 youth unemployment rate')?.code, 'SL.UEM.1524.ZS')
  assert.equal(indicatorOf('female unemployment rate')?.code, 'SL.UEM.TOTL.FE.ZS')
  assert.equal(indicatorOf('male unemployment rate')?.code, 'SL.UEM.TOTL.MA.ZS')
  assert.equal(indicatorOf('young women unemployment rate')?.code, 'SL.UEM.1524.FE.ZS')
  assert.equal(indicatorOf('GDP per capita growth')?.code, 'NY.GDP.PCAP.KD.ZG')
  for (const bad of ['central bank policy rate', 'policy rate', 'policy interest rate', 'interest rate policy', 'GDP per capita', 'female labor force participation', 'female GDP growth', 'women inflation', 'mortgage interest rate']) assert.equal(indicatorOf(bad), null, bad)
  world['USA:SL.UEM.TOTL.FE.ZS'] = [row('USA', 'SL.UEM.TOTL.FE.ZS', 2025, 4.5, 'Unemployment, female (% of female labor force) (modeled ILO estimate)')]
  world['USA:NY.GDP.PCAP.KD.ZG'] = [row('USA', 'NY.GDP.PCAP.KD.ZG', 2024, 1.9, 'GDP per capita growth (annual %)')]
  const fem = await ask({ country: 'United States', indicator: 'female unemployment rate', year: 2025 })
  assert.deepEqual([fem.status, fem.indicator_code, fem.rate_pct], ['answered', 'SL.UEM.TOTL.FE.ZS', 4.5])
  assert.match(fem.answer, /^4\.5 percent was the female unemployment rate in the United States in 2025/)
  const pc = await ask({ country: 'United States', indicator: 'GDP per capita growth', year: 2024 })
  assert.deepEqual([pc.status, pc.indicator_code, pc.rate_pct], ['answered', 'NY.GDP.PCAP.KD.ZG', 1.9])
  for (const ind of ['central bank policy rate', 'policy rate', 'GDP per capita', 'female labor force participation']) {
    const r = await ask({ country: 'United States', indicator: ind, year: 2024 })
    assert.equal(r.status, 'cannot_determine', ind); assert.equal(r.rate_pct, null); assert.match(r.answer, /not an indicator this service reads/)
  }
  // The year "2015" inside an indicator wording never turns it into youth unemployment.
  const y = await ask({ country: 'United States', indicator: '2015 unemployment rate' })
  assert.deepEqual([y.status, y.indicator_code, y.rate_pct], ['answered', UEM, 4.198])
})

test('item 2: a 59 KB hostile query returns in under 1 second and is refused by the length cap', () => {
  const hostile = '1,'.repeat(29500) + 'x', f = { topic: 'indicator', indicator: 'unemployment rate', country: 'United States', year: null, claim: null }
  const t0 = performance.now()
  assert.match(macro.check(f, hostile), /the question is too long \(59001 characters; the limit is 20000\)/)
  assert.ok(performance.now() - t0 < 1000)
})

test('fields sent directly, and readers checked against the question', async () => {
  assert.equal(direct({}), null); assert.equal(direct({ query: 'unemployment in the USA' }), null)
  assert.deepEqual(direct({ country: 'USA', indicator: 'unemployment rate', year: 2024 }), { topic: 'indicator', indicator: 'unemployment rate', country: 'USA', year: '2024', claim: null, note: '' })
  assert.match(direct({ country: 'USA', indicator: 'unemployment rate', query: 'What is the unemployment rate in the USA?' }).note, /Only the indicator, country and year fields were used/)
  const noInd = await macro.run(direct({ country: 'USA' }))
  assert.equal(noInd.status, 'cannot_determine'); assert.match(noInd.answer, /No economic indicator was named/)

  const q = 'What was the unemployment rate in the United States in 2024?'
  const f = { topic: 'indicator', indicator: 'unemployment rate', country: 'United States', year: '2024', claim: null }
  assert.equal(macro.check(f, q), null)
  assert.match(macro.check({ ...f, country: 'Canada' }, q), /country "Canada" is not in the question/)
  assert.match(macro.check({ ...f, year: '2023' }, q), /year "2023" is not in the question/)
  assert.match(macro.check({ ...f, indicator: 'inflation' }, q), /indicator "inflation" is not in the question/)
  assert.equal(macro.check({ ...f, claim: { figure: 4, compare: 'equal' } }, 'Is the unemployment rate 4 percent in the United States in 2024?'), null)
  assert.match(macro.check({ ...f, claim: { figure: 9, compare: 'equal' } }, q), /9 is not in the question/)
  assert.equal(macro.key({ ...f, indicator: 'inflation' }), macro.key({ ...f, indicator: 'CPI' }))
  assert.notEqual(macro.key(f), macro.key({ ...f, year: '2023' }))

  const reader = { name: 'fake', read: async () => f }
  const { fields: found } = await read(macro, q, [reader, reader])
  assert.deepEqual(found, f)
  const r = await macro.run(found)
  assert.deepEqual([r.status, r.rate_pct, r.year], ['answered', 4.022, 2024])
  const wrong = { name: 'wrong', read: async () => ({ ...f, country: 'Canada' }) }
  assert.equal((await read(macro, q, [wrong, wrong])).fields, null)
})
