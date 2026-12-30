import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { temperature, direct, fields, coordsOf, tempOfRaw, tempOfText, modelAtHour, clearModelCache } from '../src/temperature.mjs'
import { read } from '../src/reader.mjs'

// The network is faked: aviationweather.gov METAR replies and api.met.no Locationforecast replies come from here,
// the station list and city coordinates are built in. Unless a test sets a model, MET Norway answers HTTP 503.
const realFetch = globalThis.fetch
let reports, models, down, calls, metCalls
const obs = (icaoId, temp, time, raw = '') => ({ icaoId, temp, obsTime: Date.parse(time) / 1000, reportTime: time, rawOb: raw, name: icaoId })
const hourOf = () => Math.floor(Date.now() / 3600000) * 3600000
const isoZ = ms => new Date(ms).toISOString().replace('.000Z', 'Z')
const forecast = temp => {
  const h = hourOf()
  return {
    type: 'Feature',
    properties: {
      meta: { updated_at: isoZ(h - 3600000), units: { air_temperature: 'celsius' } },
      timeseries: [
        { time: isoZ(h), data: { instant: { details: { air_temperature: temp } } } },
        { time: isoZ(h + 3600000), data: { instant: { details: { air_temperature: temp + 1.5 } } } }
      ]
    }
  }
}
beforeEach(() => { down = false; calls = []; metCalls = []; reports = {}; models = {}; clearModelCache() })
after(() => { globalThis.fetch = realFetch })
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url)
  const headers = new Headers(init.headers)
  if (u.host === 'aviationweather.gov') {
    if (u.pathname !== '/api/data/metar') throw new Error(`unexpected URL ${url}`)
    calls.push(u.searchParams.get('ids'))
    if (down) return new Response('busy', { status: 503 })
    const list = reports[u.searchParams.get('ids')]
    return list ? Response.json(list) : new Response('', { status: 200 })
  }
  if (u.host === 'api.met.no' && u.pathname === '/weatherapi/locationforecast/2.0/compact') {
    const lat = u.searchParams.get('lat'), lon = u.searchParams.get('lon')
    if (lat === null || lon === null) throw new Error(`missing coordinates in ${url}`)
    metCalls.push({ key: `${lat},${lon}`, lat, lon, ua: headers.get('user-agent'), ims: headers.get('if-modified-since') })
    const m = models[`${lat},${lon}`]
    if (m === undefined) return new Response('busy', { status: 503 })
    if (typeof m === 'function') return m(u, headers)
    if (m instanceof Response) return m
    return new Response(JSON.stringify(m.properties ? m : forecast(m)), { status: 200, headers: { 'content-type': 'application/json', 'last-modified': 'Tue, 29 Dec 2026 11:28:30 GMT', expires: new Date(Date.now() + 3600000).toUTCString() } })
  }
  throw new Error(`unexpected URL ${url}`)
}
const ask = body => temperature.run(typeof body === 'string' ? { topic: 'temperature', locations: [body], claim: null } : direct(body))

test('London: the MET Norway city-centre model estimate leads, and the Heathrow METAR is the second fact', async () => {
  reports.EGLL = [
    obs('EGLL', 10, '2026-12-28T10:20:00Z', 'METAR EGLL 281020Z AUTO 28011KT 9999 NCD 10/07 Q1021'),
    obs('EGLL', 11, '2026-12-28T09:20:00Z', 'METAR EGLL 280920Z AUTO 28014KT 9999 NCD 11/07 Q1021')
  ]
  models['51.5085,-0.1257'] = 9
  const r = await ask({ location: 'London' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.temperature_c, r.temperature_kind, r.model_temperature_c, r.model_temperature_kind, r.station_temperature_c, r.station_temperature_kind], [9, 'model_estimate', 9, 'model_estimate', 10, 'station_observation'])
  assert.deepEqual([r.station, r.station_name, r.place, r.observed_at], ['EGLL', 'London Heathrow Airport', 'London, United Kingdom', '2026-12-28T10:20:00.000Z'])
  assert.deepEqual([r.model_latitude, r.model_longitude], [51.5085, -0.1257])
  assert.ok(r.station_distance_km > 15 && r.station_distance_km < 35, `distance ${r.station_distance_km}`)
  assert.match(r.answer, /^9 degrees Celsius is the current air temperature in London, United Kingdom, a model estimate from MET Norway's locationforecast for the city centre \(51\.5085, -0\.1257\) at \d{4}-\d\d-\d\dT\d\d:00:00\.000Z\./)
  assert.match(r.answer, /The nearest airport station, London Heathrow Airport \(EGLL\), observed 10 degrees Celsius at 2026-12-28T10:20:00\.000Z, about \d+ km from the city centre\./)
  assert.match(r.answer, /Model data from MET Norway \(https:\/\/www\.met\.no, CC BY 4\.0\); city-centre coordinates from GeoNames \(CC BY 4\.0\)\./)
  assert.doesNotMatch(r.answer, /\$|10,/)
  assert.match(r.source, /MET Norway/)
  assert.match(r.source, /CC BY 4\.0/)
  assert.match(r.source, /GeoNames/)
  assert.match(r.source, /aviationweather\.gov/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'temperature_c')
  assert.ok(fields.every(f => f in r))
  assert.deepEqual(calls, ['EGLL'])
  assert.equal(metCalls.length, 1)
  assert.equal(metCalls[0].lat, '51.5085'); assert.equal(metCalls[0].lon, '-0.1257')
  assert.equal(metCalls[0].ua, 'pinpoint-temperature/1.0 https://miners.gudman.xyz')
})
test('a name that fits several places says which one was taken', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  const r = await ask({ location: 'London' })
  assert.match(r.answer, /The name also fits London, Ontario, Canada \(CYXU\)/)
  assert.match(r.answer, /London, United Kingdom \(EGLL\) was taken/)
})
test('Tokyo takes Haneda, Karachi takes Jinnah, and a country or province narrows a shared name', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  reports.RJTT = [obs('RJTT', 8, '2026-12-28T10:30:00Z', 'METAR RJTT 281030Z 26008KT CAVOK 08/M02 Q1016')]
  reports.RJAA = [obs('RJAA', 6, '2026-12-28T10:30:00Z')]
  reports.OPKC = [obs('OPKC', 23, '2026-12-28T10:30:00Z', 'METAR OPKC 281030Z 09014KT 7000 NSC 23/M13 Q1019')]
  reports.CYXU = [obs('CYXU', 0, '2026-12-28T10:00:00Z', 'METAR CYXU 281000Z 00000KT 15SM SKC 00/M02')]
  const tokyo = await ask({ location: 'Tokyo' })
  assert.deepEqual([tokyo.temperature_c, tokyo.station, tokyo.place], [8, 'RJTT', 'Tokyo, Japan'])
  const karachi = await ask({ location: 'Karachi' })
  assert.deepEqual([karachi.temperature_c, karachi.station, karachi.place], [23, 'OPKC', 'Karachi, Pakistan'])
  const ontario = await ask({ location: 'London, Ontario' })
  assert.deepEqual([ontario.temperature_c, ontario.station, ontario.place], [0, 'CYXU', 'London, Canada'])
  assert.doesNotMatch(ontario.answer, /was taken/)
  const code = await ask({ location: 'LHR' })
  assert.deepEqual([code.temperature_c, code.station, code.place], [10, 'EGLL', 'London, United Kingdom'])
})
test('Oxford takes its own airport, and a negative temperature keeps its sign and its digits', async () => {
  reports.EGTK = [obs('EGTK', 10, '2026-12-28T10:50:00Z')]
  reports.ENSB = [obs('ENSB', -5, '2026-12-28T10:20:00Z', 'METAR ENSB 281020Z 10009KT 9999 FEW020 M05/M08 Q0984')]
  const oxford = await ask({ location: 'Oxford' })
  assert.deepEqual([oxford.temperature_c, oxford.station, oxford.place], [10, 'EGTK', 'Oxford, United Kingdom'])
  assert.match(oxford.answer, /Oxford, Mississippi, United States \(KUOX\)/)
  const cold = await ask({ location: 'Longyearbyen' })
  assert.deepEqual([cold.temperature_c, cold.station, cold.observed_at], [-5, 'ENSB', '2026-12-28T10:20:00.000Z'])
  assert.match(cold.answer, /^-5 degrees Celsius is the current air temperature in Longyearbyen, Norway at Svalbard Airport, Longyear \(ENSB\)/)
})
test('coordinates find the nearest station, skip one with no report, and the open sea has none near', async () => {
  reports.RJTI = [] // a heliport that lists METAR but has no current report
  reports.RJTT = [obs('RJTT', 8, '2026-12-28T10:30:00Z')]
  reports.EGLC = [obs('EGLC', 11, '2026-12-28T10:50:00Z')]
  const tokyo = await ask({ location: '35.68 N, 139.69 E' })
  assert.equal(tokyo.status, 'answered'); assert.equal(tokyo.station, 'RJTT'); assert.equal(tokyo.temperature_c, 8)
  assert.match(tokyo.answer, /about \d+ km from the place/)
  assert.deepEqual(coordsOf('51.5074,-0.1278'), { lat: 51.5074, lon: -0.1278 })
  const london = await ask({ location: '51.5074,-0.1278' })
  assert.deepEqual([london.station, london.temperature_c], ['EGLC', 11])
  const sea = await ask({ location: '0,-30' })
  assert.equal(sea.status, 'cannot_determine'); assert.match(sea.answer, /beyond the 200 km search radius/); assert.equal('temperature_c' in sea, false)
  const bad = await ask({ location: '999,999' })
  assert.equal(bad.status, 'invalid_input'); assert.match(bad.answer, /not a valid latitude,longitude pair/)
})
test('a place with no station, and a station with no current report, are told apart', async () => {
  const nowhere = await ask({ location: 'Narnia' })
  assert.equal(nowhere.status, 'cannot_determine'); assert.match(nowhere.answer, /No airport with a reporting METAR station was found for "Narnia"/)
  reports.EGLL = []
  reports.EGSS = [obs('EGSS', 9, '2026-12-28T10:50:00Z')]
  const london = await ask({ location: 'London' })
  assert.deepEqual([london.temperature_c, london.station], [9, 'EGSS'])
  reports.OPKC = []
  const karachi = await ask({ location: 'Karachi' })
  assert.equal(karachi.status, 'cannot_determine'); assert.match(karachi.answer, /No METAR report was issued in the last 4 hours/); assert.equal('temperature_c' in karachi, false)
  reports.KJFK = [obs('KJFK', null, '2026-12-28T10:51:00Z')]
  const noTemp = await ask({ location: 'New York' })
  assert.equal(noTemp.status, 'cannot_determine'); assert.match(noTemp.answer, /does not give a temperature/)
})
test('a source that fails is reported as unknown, never as a figure', async () => {
  down = true
  const r = await ask({ location: 'London' })
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /data source could not be read just now \(aviationweather\.gov: HTTP 503\)/); assert.equal('temperature_c' in r, false)
})
test('a stated figure gets a yes or no, and other things are refused', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  const yes = await temperature.run({ topic: 'temperature', locations: ['London'], claim: { figure: 10, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 10 is right: 10 degrees Celsius/)
  const no = await temperature.run({ topic: 'temperature', locations: ['London'], claim: { figure: 12, compare: 'equal' } })
  assert.match(no.answer, /^No, 12 is 20% too high: 10 degrees Celsius/)
  assert.equal((await temperature.run({ topic: 'other', locations: [], claim: null })).status, 'invalid_input')
  const none = await temperature.run({ topic: 'temperature', locations: [], claim: null })
  assert.equal(none.status, 'cannot_determine'); assert.deepEqual(none.missing, ['the place name or latitude,longitude'])
  const many = await temperature.run({ topic: 'temperature', locations: ['London', 'Tokyo'], claim: null })
  assert.equal(many.status, 'cannot_determine'); assert.match(many.answer, /one place at a time/)
})
test('common big-city aliases resolve: New York City, NYC, LA, SF, DC, Philly, Vegas, Bombay and the trailing City form', async () => {
  reports.KJFK = [obs('KJFK', 7.8, '2026-12-28T18:51:00Z', 'METAR KJFK 281851Z 10/07')]
  reports.KLAX = [obs('KLAX', 15, '2026-12-28T18:53:00Z')]
  reports.KSFO = [obs('KSFO', 12, '2026-12-28T18:56:00Z')]
  reports.KDCA = [obs('KDCA', 6, '2026-12-28T18:52:00Z')]
  reports.KPHL = [obs('KPHL', 5, '2026-12-28T18:54:00Z')]
  reports.KLAS = [obs('KLAS', 9, '2026-12-28T18:55:00Z')]
  reports.VABB = [obs('VABB', 24, '2026-12-28T18:30:00Z')]
  reports.RJTT = [obs('RJTT', 3, '2026-12-28T18:30:00Z')]
  for (const [location, station, place] of [
    ['New York City', 'KJFK', 'New York, United States'], ['NYC', 'KJFK', 'New York, United States'], ['New York City, NY', 'KJFK', 'New York, United States'],
    ['LA', 'KLAX', 'Los Angeles, United States'], ['SF', 'KSFO', 'San Francisco, United States'], ['DC', 'KDCA', 'Washington, United States'],
    ['Philly', 'KPHL', 'Philadelphia, United States'], ['Vegas', 'KLAS', 'Las Vegas, United States'], ['Bombay', 'VABB', 'Mumbai, India'],
    ['Tokyo City', 'RJTT', 'Tokyo, Japan']
  ]) {
    const r = await ask({ location })
    assert.deepEqual([r.status, r.station, r.place], ['answered', station, place], location)
  }
  // The reader may normalise an alias either way and the check still ties it to the question.
  const f = { topic: 'temperature', locations: ['New York City'], claim: null }
  assert.equal(temperature.check(f, 'How warm is it in NYC right now, in Celsius?'), null)
  assert.equal(temperature.check({ ...f, locations: ['NYC'] }, 'How warm is it in New York City right now?'), null)
  assert.equal(temperature.check({ ...f, locations: ['Australia'] }, 'How warm is it in NYC?')?.includes('not in the question'), true)
  assert.equal(temperature.key(f), temperature.key({ topic: 'temperature', locations: ['NYC'], claim: null }))
})
test('item 8: city names Goa, Lima and Kobe beat IATA/ICAO codes; only an upper-case code is read as a code', async () => {
  reports.VOGO = [obs('VOGO', 27, '2026-12-28T10:30:00Z')]
  reports.SPJC = [obs('SPJC', 19, '2026-12-28T10:30:00Z')]
  reports.RJBE = [obs('RJBE', 9, '2026-12-28T10:30:00Z')]
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  reports.KOBE = [obs('KOBE', 30, '2026-12-28T10:30:00Z')] // Okeechobee, Florida: the uppercase text "KOBE" is that station code
  for (const [location, station, place] of [['Goa', 'VOGO', 'Goa, India'], ['Lima', 'SPJC', 'Lima, Peru'], ['Kobe', 'RJBE', 'Kobe, Japan']]) {
    const r = await ask({ location })
    assert.equal(r.status, 'answered', `${location}: ${r.answer}`)
    assert.deepEqual([r.station, r.place], [station, place], location)
  }
  // An upper-case code is still read as a station code.
  assert.deepEqual([(await ask({ location: 'LHR' })).station, (await ask({ location: 'KOBE' })).station], ['EGLL', 'KOBE'])
})

test('item 8: same-country namesakes are named by region and never used as a fallback for each other', async () => {
  reports.KPWM = [obs('KPWM', 3.9, '2026-12-28T20:19:00Z')]
  reports.KPDX = [obs('KPDX', 12, '2026-12-28T20:19:00Z')]
  reports.KTTD = [obs('KTTD', 14, '2026-12-28T20:19:00Z')]
  reports.EGDP = [obs('EGDP', 8, '2026-12-28T20:00:00Z')]
  const portland = await ask({ location: 'Portland' })
  assert.deepEqual([portland.status, portland.station, portland.temperature_c], ['answered', 'KPWM', 3.9])
  assert.match(portland.answer, /The name also fits Portland, Oregon, United States \(KPDX\)/)
  assert.match(portland.answer, /Portland, England, United Kingdom \(EGDP\)/)
  // Both qualifiers pick their own state.
  assert.deepEqual([(await ask({ location: 'Portland, Oregon' })).station, (await ask({ location: 'Portland, Maine' })).station], ['KPDX', 'KPWM'])
  // Maine's Portland has no report: it must not silently fall back to Oregon's Portland.
  reports.KPWM = []
  calls = []
  const none = await ask({ location: 'Portland' })
  assert.equal(none.status, 'cannot_determine'); assert.doesNotMatch(none.answer, /12 degrees/)
  assert.ok(!calls.includes('KPDX'), `Oregon fallback was tried: ${calls.join(', ')}`)
  // Within one state, another Portland-area station of the same city is still a valid fallback.
  reports.KPDX = []; calls = []
  const oregon = await ask({ location: 'Portland, Oregon' })
  assert.deepEqual([oregon.status, oregon.station, oregon.temperature_c], ['answered', 'KTTD', 14])
  assert.equal(calls[0], 'KPDX'); assert.ok(calls.every(c => ['KPDX', 'KHIO', 'KTTD'].includes(c)), calls.join(', '))
})

test('item 2: a 59 KB hostile query returns in under 1 second and is refused by the length cap', async () => {
  const hostile = '1,'.repeat(29500) + 'x'
  const t0 = performance.now()
  assert.match(temperature.check({ topic: 'temperature', locations: ['London'], claim: null }, hostile), /the question is too long \(59001 characters; the limit is 20000\)/)
  const ms = performance.now() - t0
  assert.ok(ms < 1000, `hostile input took ${ms.toFixed(0)} ms`)
})

test('the fields sent directly, the second reading of a raw report, and the question in front of them', async () => {
  assert.equal(direct({}), null); assert.equal(direct({ location: '   ' }), null)
  assert.deepEqual(direct({ location: ' Karachi ' }), { topic: 'temperature', locations: ['Karachi'], claim: null, note: '' })
  const withQ = direct({ location: 'Karachi', query: 'What is the temperature in Karachi?' })
  assert.match(withQ.note, /Only the location field was used/)
  assert.equal(tempOfRaw('METAR EGLL 281020Z AUTO 28011KT 9999 NCD 10/07 Q1021'), 10)
  assert.equal(tempOfRaw('METAR ENSB 281020Z 10009KT 9999 M05/M08 Q0984'), -5)
  assert.equal(tempOfRaw('METAR ENSB 281020Z ... M00/M02'), 0)
  assert.equal(tempOfRaw('no temperature group'), null)
  assert.equal(tempOfText({ temp: 'M05' }), null)
  assert.equal(tempOfText({ temp: -0 }), 0)
})
test('the readers must find every place and figure in the question', async () => {
  const good = { topic: 'temperature', locations: ['London'], claim: null }
  assert.equal(temperature.check(good, 'What is the current air temperature in London, in degrees Celsius?'), null)
  assert.match(temperature.check({ ...good, locations: ['Paris'] }, 'What is the current air temperature in London?'), /"Paris" is not in the question/)
  assert.equal(temperature.check({ topic: 'temperature', locations: ['51.5074,-0.1278'], claim: null }, 'Temperature at 51.5074, -0.1278 please'), null)
  assert.equal(temperature.check({ ...good, claim: { figure: 10, compare: 'equal' } }, 'Is it 10 degrees Celsius in London?'), null)
  assert.match(temperature.check({ ...good, claim: { figure: 20, compare: 'equal' } }, 'Is it 15 degrees Celsius in London?'), /20 is not in the question/)
  assert.equal(temperature.key(good), temperature.key({ topic: 'temperature', locations: ['  london '], claim: null }))
  assert.notEqual(temperature.key(good), temperature.key({ topic: 'temperature', locations: ['London'], claim: { figure: 10, compare: 'equal' } }))

  reports.RJTT = [obs('RJTT', 8, '2026-12-28T10:30:00Z')]
  const q = 'What is the current air temperature in Tokyo, in degrees Celsius?'
  const reader = { name: 'fake', read: async () => ({ topic: 'temperature', locations: ['Tokyo'], claim: null }) }
  const { fields: found } = await read(temperature, q, [reader, reader])
  assert.deepEqual(found, { topic: 'temperature', locations: ['Tokyo'], claim: null })
  const r = await temperature.run(found)
  assert.deepEqual([r.status, r.temperature_c, r.station], ['answered', 8, 'RJTT'])
  const wrong = { name: 'wrong', read: async () => ({ topic: 'temperature', locations: ['Oslo'], claim: null }) }
  assert.equal((await read(temperature, q, [wrong, wrong])).fields, null)
})

test('Tokyo: the city-centre model estimate (5 C) leads and Haneda observation (7 C) is second; MET request follows the terms', async () => {
  reports.RJTT = [obs('RJTT', 7, '2026-12-29T10:30:00Z', 'METAR RJTT 291030Z 26008KT CAVOK 07/M02 Q1016')]
  models['35.6895,139.6917'] = 5
  const r = await ask({ location: 'Tokyo' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.temperature_c, r.temperature_kind, r.model_temperature_c, r.model_temperature_kind, r.station_temperature_c, r.station_temperature_kind], [5, 'model_estimate', 5, 'model_estimate', 7, 'station_observation'])
  assert.deepEqual([r.station, r.station_name, r.place], ['RJTT', 'Tokyo Haneda International Airport', 'Tokyo, Japan'])
  assert.match(r.answer, /^5 degrees Celsius is the current air temperature in Tokyo, Japan, a model estimate from MET Norway's locationforecast for the city centre \(35\.6895, 139\.6917\)/)
  assert.match(r.answer, /Tokyo Haneda International Airport \(RJTT\), observed 7 degrees Celsius/)
  assert.match(r.answer, /CC BY 4\.0/)
  assert.equal(metCalls.length, 1)
  assert.deepEqual([metCalls[0].lat, metCalls[0].lon, metCalls[0].ua], ['35.6895', '139.6917', 'pinpoint-temperature/1.0 https://miners.gudman.xyz'])
  assert.equal(r.source.includes('MET Norway'), true)
})
test('airport codes and airport names still lead with the station observation and do not call MET Norway', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  models['51.5085,-0.1257'] = 25
  for (const location of ['LHR', 'EGLL', 'Heathrow']) {
    const r = await ask({ location })
    assert.equal(r.status, 'answered', location)
    assert.deepEqual([r.temperature_c, r.temperature_kind, r.station_temperature_c, r.station_temperature_kind, r.station, r.model_temperature_c, r.model_temperature_kind], [10, 'station_observation', 10, 'station_observation', 'EGLL', null, null], location)
    assert.match(r.answer, /^10 degrees Celsius is the current air temperature in .* at London Heathrow Airport \(EGLL\), observed at 2026-12-28T10:20:00\.000Z\./)
  }
  assert.equal(metCalls.length, 0)
})
test('coordinates lead with MET Norway at the coordinates truncated to at most 4 decimals', async () => {
  reports.RJTT = [obs('RJTT', 8, '2026-12-28T10:30:00Z')]
  reports.EGLC = [obs('EGLC', 11, '2026-12-28T10:50:00Z')]
  models['35.68,139.69'] = 5
  models['51.5074,-0.1278'] = 12
  const tokyo = await ask({ location: '35.68 N, 139.69 E' })
  assert.deepEqual([tokyo.status, tokyo.temperature_c, tokyo.temperature_kind, tokyo.station_temperature_c, tokyo.station], ['answered', 5, 'model_estimate', 8, 'RJTT'])
  assert.match(tokyo.answer, /for the coordinates 35\.68, 139\.69 at /)
  const london = await ask({ location: '51.50745,-0.12783' })
  assert.deepEqual([london.temperature_c, london.station_temperature_c, london.station], [12, 11, 'EGLC'])
  assert.deepEqual([london.model_latitude, london.model_longitude], [51.5074, -0.1278])
  assert.ok(metCalls.every(c => [c.lat, c.lon].every(v => /^-?\d+(\.\d{1,4})?$/.test(v))), JSON.stringify(metCalls))
  assert.match(london.answer, /for the coordinates 51\.5074, -0\.1278/)
})
test('claims are judged on the leading model estimate, and a model/station split across the claim is stated', async () => {
  reports.RJTT = [obs('RJTT', 7, '2026-12-29T10:30:00Z')]
  models['35.6895,139.6917'] = 5
  const yes = await temperature.run({ topic: 'temperature', locations: ['Tokyo'], claim: { figure: 5, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 5 is right: 5 degrees Celsius/)
  assert.match(yes.answer, /disagree across the stated figure of 5 degrees Celsius; the verdict follows the leading model estimate/)
  const no = await temperature.run({ topic: 'temperature', locations: ['Tokyo'], claim: { figure: 7, compare: 'equal' } })
  assert.match(no.answer, /^No, 7 is 40% too high: 5 degrees Celsius/)
  assert.match(no.answer, /disagree across the stated figure of 7 degrees Celsius/)
  const clear = await temperature.run({ topic: 'temperature', locations: ['Tokyo'], claim: { figure: 20, compare: 'equal' } })
  assert.match(clear.answer, /^No, 20 is/)
  assert.doesNotMatch(clear.answer, /disagree across/)
  const above = await temperature.run({ topic: 'temperature', locations: ['Tokyo'], claim: { figure: 6, compare: 'above' } })
  assert.match(above.answer, /^No, it is not above 6:/)
  assert.match(above.answer, /disagree across the stated figure of 6 degrees Celsius/)
})
test('when MET Norway fails the answer is the station answer as before', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  const r = await ask({ location: 'London' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.temperature_c, r.temperature_kind, r.station_temperature_c, r.station, r.model_temperature_c, r.model_temperature_kind], [10, 'station_observation', 10, 'EGLL', null, null])
  assert.match(r.answer, /^10 degrees Celsius is the current air temperature in London, United Kingdom at London Heathrow Airport \(EGLL\), observed at 2026-12-28T10:20:00\.000Z\./)
  assert.doesNotMatch(r.answer, /MET Norway/)
  assert.doesNotMatch(r.source, /MET Norway/)
  assert.equal(metCalls.length, 1)
  clearModelCache()
  models['51.5085,-0.1257'] = new Response('not json', { status: 200 })
  const bad = await ask({ location: 'London' })
  assert.equal(bad.status, 'answered'); assert.equal(bad.temperature_c, 10); assert.equal(bad.temperature_kind, 'station_observation')
})
test('a working model answer stands when the airport station has no report or the station source fails', async () => {
  reports.RJTT = []
  models['35.6895,139.6917'] = 5
  const none = await ask({ location: 'Tokyo' })
  assert.equal(none.status, 'answered')
  assert.deepEqual([none.temperature_c, none.temperature_kind, none.station_temperature_c, none.station_temperature_kind, none.station, none.observed_at], [5, 'model_estimate', null, null, null, null])
  assert.match(none.answer, /No recent airport station observation was available from Tokyo Haneda International Airport \(RJTT\)/)
  clearModelCache()
  down = true
  const downr = await ask({ location: 'Tokyo' })
  assert.equal(downr.status, 'answered')
  assert.equal(downr.temperature_c, 5)
  assert.match(downr.answer, /No airport station observation is given because the station source could not be read just now \(aviationweather\.gov: HTTP 503\)/)
})
test('a place with no city-centre coordinates is answered from its station alone', async () => {
  reports.CYTR = [obs('CYTR', 4, '2026-12-28T10:00:00Z')]
  const r = await ask({ location: 'Trenton, Ontario' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.temperature_c, r.temperature_kind, r.station, r.station_temperature_c], [4, 'station_observation', 'CYTR', 4])
  assert.equal(metCalls.length, 0)
})
test('MET Norway replies are cached per location and not fetched again within the cache time', async () => {
  reports.EGLL = [obs('EGLL', 10, '2026-12-28T10:20:00Z')]
  models['51.5085,-0.1257'] = 9
  await ask({ location: 'London' })
  await ask({ location: 'London' })
  assert.equal(metCalls.length, 1)
  clearModelCache()
  await ask({ location: 'London' })
  assert.equal(metCalls.length, 2)
})
test('a cache hit two hours later picks the new current hour from the cached timeseries, and a 304 reply does the same', async () => {
  const realNow = Date.now
  const base = Date.parse('2026-12-29T13:10:00Z')
  let now = base
  Date.now = () => now
  try {
    reports.EGLL = [obs('EGLL', 10, '2026-12-29T13:20:00Z')]
    models['51.5085,-0.1257'] = {
      type: 'Feature',
      properties: {
        meta: { updated_at: '2026-12-29T11:28:30Z' },
        timeseries: [
          { time: '2026-12-29T13:00:00Z', data: { instant: { details: { air_temperature: 9 } } } },
          { time: '2026-12-29T14:00:00Z', data: { instant: { details: { air_temperature: 10.5 } } } }
        ]
      }
    }
    const first = await ask({ location: 'London' })
    assert.deepEqual([first.status, first.temperature_c, first.model_at], ['answered', 9, '2026-12-29T13:00:00.000Z'])
    assert.equal(metCalls.length, 1)
    now = base + 2 * 3600000
    const later = await ask({ location: 'London' })
    assert.equal(metCalls.length, 1)
    assert.deepEqual([later.status, later.temperature_c, later.model_temperature_c, later.model_at, later.model_updated_at], ['answered', 10.5, 10.5, '2026-12-29T14:00:00.000Z', '2026-12-29T11:28:30Z'])
    assert.match(later.answer, /^10\.5 degrees Celsius is the current air temperature in London/)
    now = base + 4 * 3600000
    models['51.5085,-0.1257'] = () => new Response(null, { status: 304, headers: { 'last-modified': 'Tue, 29 Dec 2026 11:28:30 GMT' } })
    const notModified = await ask({ location: 'London' })
    assert.equal(metCalls.length, 2)
    assert.equal(metCalls[1].ims, 'Tue, 29 Dec 2026 11:28:30 GMT')
    assert.deepEqual([notModified.status, notModified.temperature_c, notModified.model_at], ['answered', 10.5, '2026-12-29T14:00:00.000Z'])
  } finally { Date.now = realNow }
})
test('the current-hour entry is taken from the timeseries', () => {
  const now = Date.parse('2026-12-29T13:34:00Z')
  const mk = (time, temp) => ({ time, data: { instant: { details: { air_temperature: temp } } } })
  const body = { properties: { meta: { updated_at: '2026-12-29T11:28:30Z' }, timeseries: [mk('2026-12-29T12:00:00Z', 1), mk('2026-12-29T13:00:00Z', 2.5), mk('2026-12-29T14:00:00Z', 3)] } }
  assert.deepEqual(modelAtHour(body, now), { temp: 2.5, time: '2026-12-29T13:00:00.000Z', updated_at: '2026-12-29T11:28:30Z' })
  const onlyFuture = { properties: { timeseries: [mk('2026-12-29T15:00:00Z', 4), mk('2026-12-29T16:00:00Z', 5)] } }
  assert.equal(modelAtHour(onlyFuture, now).temp, 4)
  assert.equal(modelAtHour({ properties: {} }, now), null)
})
