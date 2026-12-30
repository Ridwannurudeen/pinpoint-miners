import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { registry, direct, fields, jurisdictionOf, isRegistryNumber } from '../src/registry.mjs'
import { read } from '../src/reader.mjs'

// The GLEIF API is faked behind `fetch`; no request leaves the machine.
const realFetch = globalThis.fetch
const RECORDS = []
const AUTHORITIES = { RA000602: 'Division of Corporations, Department of State', RA000585: 'Companies House', RA000275: 'Local Court Munich' }
const LEI_BBG = '5493001KJTIIGC8Y1R12', LEI_TESCO = '2138002P5RNKC5W2JZ46', LEI_APPLE = 'HWUPKR0MPOU8FGXBT394', LEI_SIE = 'W38RGI023J3WT1HWRP32'
const rec = (lei, o) => ({
  type: 'lei-records', id: lei,
  attributes: {
    lei,
    entity: {
      legalName: { name: o.name, language: 'en' }, legalAddress: { addressLines: o.lines ?? ['1 High Street'], city: o.city ?? 'London', region: o.region ?? 'GB-ENG', country: o.country ?? 'GB', postalCode: o.postal ?? 'AA1 1AA' },
      headquartersAddress: { addressLines: ['1 High Street'], city: o.city ?? 'London', region: o.region ?? 'GB-ENG', country: o.country ?? 'GB', postalCode: o.postal ?? 'AA1 1AA' },
      registeredAt: { id: o.authority ?? 'RA000585' }, registeredAs: o.registeredAs ?? null, jurisdiction: o.jurisdiction ?? 'GB', status: o.entityStatus ?? 'ACTIVE',
      creationDate: 'creationDate' in o ? o.creationDate : '2000-01-02T00:00:00Z'
    },
    registration: { status: o.regStatus ?? 'ISSUED', lastUpdateDate: '2026-01-05T14:20:40Z', initialRegistrationDate: '2013-01-01T00:00:00Z' }
  }
})
const seed = () => {
  RECORDS.length = 0
  RECORDS.push(
    rec(LEI_BBG, { name: 'Bloomberg Finance L.P.', jurisdiction: 'US-DE', country: 'US', region: 'US-DE', city: 'Wilmington', lines: ['C/O Corporation Service Company', '251 Little Falls Drive'], postal: '19808', registeredAs: '4348344', authority: 'RA000602', creationDate: '2007-06-05T00:00:00Z' }),
    rec(LEI_TESCO, { name: 'TESCO PLC', registeredAs: '00445790', creationDate: '1947-11-27T00:00:00Z' }),
    rec('213800DJFYY7MSLDKD28', { name: 'TESCO PLC PENSION SCHEME', registeredAs: null, creationDate: '1976-05-24T00:00:00Z' }),
    rec(LEI_APPLE, { name: 'Apple Inc.', jurisdiction: 'US-CA', country: 'US', region: 'US-CA', city: 'Glendale', registeredAs: '806592', authority: 'RA000602', creationDate: '1977-01-03T00:00:00Z' }),
    rec('254900KZR24L5GN8TE52', { name: 'Apple Ford, Inc.', jurisdiction: 'US-DE', country: 'US', region: 'US-DE', city: 'Wilmington', registeredAs: '2268351', authority: 'RA000602', entityStatus: 'ACTIVE', regStatus: 'LAPSED', creationDate: undefined }),
    rec(LEI_SIE, { name: 'Siemens Aktiengesellschaft', jurisdiction: 'DE', country: 'DE', region: 'DE-BY', city: 'Munich', registeredAs: 'HRB 6684', authority: 'RA000275' }),
    rec('529900QBVWXMWANH7H45', { name: 'Siemens Healthineers AG', jurisdiction: 'DE', country: 'DE', region: 'DE-BY', city: 'Erlangen', registeredAs: 'HRB 237558', authority: 'RA000275' }),
    rec('5299005CHJZ14D4FDJ62', { name: 'Siemens Energy AG', jurisdiction: 'DE', country: 'DE', region: 'DE-BY', city: 'Munich', registeredAs: 'HRB 252581', authority: 'RA000275' }),
    rec('391200IFAW30UIQZUK41', { name: 'Verein von Belegschaftsaktionären in der Siemens AG', jurisdiction: 'DE', country: 'DE', region: 'DE-BY', city: 'Munich', registeredAs: 'VR 15117', authority: 'RA000275' }),
    rec('ACMEACTIVE0000000001', { name: 'Acme Ltd', registeredAs: 'SC000001' }),
    rec('ACMEOLD0000000000002', { name: 'Acme Ltd', registeredAs: 'SC000002', entityStatus: 'INACTIVE', regStatus: 'RETIRED' }),
    rec('FWUPPKR0MPOU8FGXBT3', { name: 'No Date Ltd', registeredAs: null, creationDate: undefined }),
    rec('W38RGI023J3WT1HWRP39', { name: 'HRB Number Test GmbH', jurisdiction: 'DE', country: 'DE', region: 'DE-BY', city: 'Munich', registeredAs: 'HRB 12345678', authority: 'RA000275' }),
    rec('INACTIVEISSUED0000001', { name: 'Dormant Issued Ltd', entityStatus: 'INACTIVE', regStatus: 'ISSUED' })
  )
}
let down, badShape, downAuthority
beforeEach(() => { down = false; badShape = false; downAuthority = false; seed() })
after(() => { globalThis.fetch = realFetch })
const jurMatches = (code, j) => !code || (code.includes('-') ? j === code : j === code || j.startsWith(code + '-'))
const ascii = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const tokens = q => ascii(q).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1)
globalThis.fetch = async (url, init) => {
  const u = new URL(url)
  if (u.host !== 'api.gleif.org') throw new Error(`unexpected URL ${url}`)
  if (down) return new Response('busy', { status: 503 })
  const p = u.pathname
  if (p.startsWith('/api/v1/registration-authorities/')) {
    if (downAuthority) return new Response('busy', { status: 503 })
    const id = decodeURIComponent(p.split('/').at(-1)), name = AUTHORITIES[id]
    return name ? Response.json({ data: { type: 'registration-authorities', id, attributes: { internationalOrganizationName: name } } }) : new Response('{}', { status: 404 })
  }
  if (p === '/api/v1/lei-records') {
    if (badShape) return Response.json({ meta: {} })
    const q = k => u.searchParams.get(k), as = q('filter[entity.registeredAs]'), ln = q('filter[entity.legalName]'), ft = q('filter[fulltext]'), jur = q('filter[entity.jurisdiction]'), size = Number(q('page[size]') ?? 50)
    let rows = RECORDS.filter(r => {
      const e = r.attributes.entity, name = ascii(e.legalName.name)
      if (as !== null && !String(e.registeredAs ?? '').toLowerCase().includes(as.toLowerCase())) return false
      if (ln !== null && !tokens(ln).every(t => name.includes(t))) return false
      if (ft !== null && !tokens(ft).every(t => name.includes(t) || (e.otherNames ?? []).some(o => ascii(o.name).includes(t)))) return false
      if (jur !== null && !jurMatches(jur.toUpperCase(), String(e.jurisdiction).toUpperCase())) return false
      return true
    })
    const total = rows.length
    return Response.json({ data: rows.slice(0, size), meta: { pagination: { total, perPage: size } } })
  }
  const m = p.match(/^\/api\/v1\/lei-records\/([^/]+)$/)
  if (m) {
    const r = RECORDS.find(x => x.id === decodeURIComponent(m[1]).toUpperCase())
    return r ? Response.json({ data: r }) : Response.json({ errors: [{ title: 'Not found' }] }, { status: 404 })
  }
  return new Response('', { status: 404 })
}
const ask = async body => {
  const r = await registry.run(typeof body === 'string' ? { topic: 'registry', company: body, jurisdiction: 'GB', note: '' } : direct(body))
  return r.status === 'answered' ? r : { legal_name: null, registration_id: null, active: null, jurisdiction: null, registered_address: null, incorporated: null, ...r }
}

test('an LEI is answered first, straight from its record, with every intent field', async () => {
  const r = await ask({ company: LEI_BBG, jurisdiction: 'US-DE' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.legal_name, r.registration_id, r.active, r.jurisdiction, r.registered_address, r.incorporated, r.registered_as, r.registry_authority], ['Bloomberg Finance L.P.', LEI_BBG, true, 'US-DE', 'C/O Corporation Service Company, 251 Little Falls Drive, Wilmington, US-DE 19808, United States', '2007-06-05', '4348344', 'Division of Corporations, Department of State'])
  assert.match(r.answer, /^Bloomberg Finance L\.P\. \(LEI 5493001KJTIIGC8Y1R12\) is active in GLEIF \(entity status ACTIVE, LEI registration status ISSUED\): jurisdiction Delaware, United States \(US-DE\), registry number 4348344, registry Division of Corporations, Department of State, legal address .*incorporated 2007-06-05\. GLEIF does not record directors or owners\.$/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'legal_name')
  for (const f of ['legal_name', 'registration_id', 'active', 'jurisdiction', 'registered_address', 'incorporated']) assert.ok(f in r && r[f] !== null, f)
  assert.match(r.source, /GLEIF LEI records API.*CC0/)
})
test('an LEI whose record lies in another jurisdiction is still answered, and the difference is said', async () => {
  const r = await ask({ company: LEI_BBG.toLowerCase(), jurisdiction: 'United Kingdom' })
  assert.equal(r.status, 'answered'); assert.equal(r.legal_name, 'Bloomberg Finance L.P.')
  assert.match(r.answer, /Note: the GLEIF record's jurisdiction is US-DE, not United Kingdom \(GB\)\./)
  const missing = await ask({ company: '5493001KJTIIGC8Y1R99', jurisdiction: 'GB' })
  assert.equal(missing.status, 'cannot_determine'); assert.match(missing.answer, /No GLEIF LEI record was found for LEI 5493001KJTIIGC8Y1R99/); assert.equal(missing.legal_name, null)
})
test('a registry number is looked up before the name, in its own jurisdiction only', async () => {
  for (const [company, jurisdiction] of [['4348344', 'Delaware'], ['4348344', 'US-DE'], ['4348344', 'United States'], ['HRB 6684', 'Germany']]) {
    const r = await ask({ company, jurisdiction })
    assert.equal(r.status, 'answered', `${company} ${jurisdiction}`); assert.equal(r.legal_name, company === '4348344' ? 'Bloomberg Finance L.P.' : 'Siemens Aktiengesellschaft')
  }
  // The registered-as filter also returns numbers that merely contain the digits; they must not be taken.
  const near = await ask({ company: '12345678', jurisdiction: 'Germany' })
  assert.equal(near.status, 'cannot_determine'); assert.match(near.answer, /No GLEIF record has registry number 12345678 in Germany \(DE\)\./); assert.equal(near.legal_name, null)
  const wrong = await ask({ company: '00445790', jurisdiction: 'United States' })
  assert.equal(wrong.status, 'cannot_determine'); assert.match(wrong.answer, /No GLEIF record has registry number 00445790 in United States \(US\)\. GLEIF does list a record with that registry number elsewhere: TESCO PLC \(LEI 2138002P5RNKC5W2JZ46, registry number 00445790, GB, active \(entity ACTIVE, LEI ISSUED\)\)/)
  assert.equal(isRegistryNumber('4348344'), true); assert.equal(isRegistryNumber('HRB 6684'), true); assert.equal(isRegistryNumber('CHE-123.456.789'), true)
  for (const n of ['Tesco PLC', 'Apple Inc.', '3M Company', '7-Eleven', 'BP p.l.c.', 'Siemens Aktiengesellschaft']) assert.equal(isRegistryNumber(n), false, n)
})
test('an exact legal name in its jurisdiction gives one company; near names are never silently picked', async () => {
  const t = await ask({ company: 'Tesco PLC', jurisdiction: 'GB' })
  assert.deepEqual([t.legal_name, t.registration_id, t.active, t.jurisdiction, t.registered_as, t.incorporated], ['TESCO PLC', LEI_TESCO, true, 'GB', '00445790', '1947-11-27'])
  assert.match(t.answer, /^TESCO PLC \(LEI 2138002P5RNKC5W2JZ46\) is active in GLEIF \(entity status ACTIVE, LEI registration status ISSUED\): jurisdiction United Kingdom \(GB\), registry number 00445790/)
  const apple = await ask({ company: 'Apple Inc.', jurisdiction: 'United States' })
  assert.deepEqual([apple.status, apple.legal_name, apple.jurisdiction, apple.active], ['answered', 'Apple Inc.', 'US-CA', true])
  assert.equal((await ask({ company: 'Siemens Aktiengesellschaft', jurisdiction: 'DE' })).registration_id, LEI_SIE)
  // A name that fits several companies returns every candidate with number and status.
  const acme = await ask({ company: 'Acme Ltd', jurisdiction: 'GB' })
  assert.equal(acme.status, 'cannot_determine'); assert.equal(acme.legal_name, null); assert.equal(acme.active, null)
  assert.deepEqual(acme.candidates.map(c => [c.legal_name, c.registration_id, c.active, c.status]), [
    ['Acme Ltd', 'ACMEACTIVE0000000001', true, 'active (entity ACTIVE, LEI ISSUED)'], ['Acme Ltd', 'ACMEOLD0000000000002', false, 'not active (entity INACTIVE, LEI RETIRED)']
  ])
  assert.match(acme.answer, /^Acme Ltd is not one GLEIF record in United Kingdom \(GB\): it fits 2 records, listed with LEI and status: Acme Ltd \(LEI ACMEACTIVE0000000001, registry number SC000001, GB, active \(entity ACTIVE, LEI ISSUED\)\); Acme Ltd \(LEI ACMEOLD0000000000002, registry number SC000002, GB, not active \(entity INACTIVE, LEI RETIRED\)\)\./)
  // The short form of the legal form finds the record registered with the long form; partial names do not win.
  const sie = await ask({ company: 'Siemens AG', jurisdiction: 'Germany' })
  assert.deepEqual([sie.status, sie.legal_name, sie.registration_id, sie.jurisdiction, sie.active], ['answered', 'Siemens Aktiengesellschaft', LEI_SIE, 'DE', true])
})
test('an active entity with a lapsed LEI stays active (LEI status reported separately), a missing creation date is null, and another jurisdiction is named', async () => {
  const ford = await ask({ company: 'Apple Ford, Inc.', jurisdiction: 'US-DE' })
  assert.deepEqual([ford.status, ford.active, ford.entity_status, ford.registration_status, ford.incorporated], ['answered', true, 'ACTIVE', 'LAPSED', null])
  assert.match(ford.answer, /is active in GLEIF \(entity status ACTIVE, LEI registration status LAPSED\):.*no creation date recorded by GLEIF\. GLEIF does not record directors or owners\./)
  const nodate = await ask({ company: 'No Date Ltd', jurisdiction: 'GB' })
  assert.equal(nodate.incorporated, null); assert.match(nodate.answer, /no creation date recorded by GLEIF/)
  const away = await ask({ company: 'Tesco PLC', jurisdiction: 'United States' })
  assert.equal(away.status, 'cannot_determine'); assert.equal(away.legal_name, null)
  assert.match(away.answer, /No GLEIF record was found for "Tesco PLC" in United States \(US\)\. GLEIF does list the name in other jurisdictions: TESCO PLC \(LEI 2138002P5RNKC5W2JZ46, registry number 00445790, GB, active \(entity ACTIVE, LEI ISSUED\)\)\./)
  assert.deepEqual(away.candidates.map(c => [c.registration_id, c.active]), [[LEI_TESCO, true]])
})
test('unknown companies, jurisdictions and missing fields are told apart; other topics are refused', async () => {
  const no = await ask({ company: 'Nonexistent Widgets Ltd', jurisdiction: 'GB' })
  assert.equal(no.status, 'cannot_determine'); assert.match(no.answer, /No GLEIF record was found for "Nonexistent Widgets Ltd" in United Kingdom \(GB\)\. GLEIF does not record directors or owners\./)
  const badJur = await ask({ company: 'Tesco PLC', jurisdiction: 'Atlantis' })
  assert.equal(badJur.status, 'cannot_determine'); assert.match(badJur.answer, /"Atlantis" is not a country, US state, Canadian province or jurisdiction code/); assert.equal(badJur.legal_name, null)
  const noCo = await registry.run({ topic: 'registry', company: '', jurisdiction: 'GB', note: '' })
  assert.equal(noCo.status, 'cannot_determine'); assert.deepEqual(noCo.missing, ['the company name, LEI or registry number'])
  const noJur = await registry.run({ topic: 'registry', company: 'Tesco PLC', jurisdiction: null, note: '' })
  assert.equal(noJur.status, 'cannot_determine'); assert.deepEqual(noJur.missing, ['the country or jurisdiction of registration'])
  assert.equal((await registry.run({ topic: 'other', company: 'Tesco PLC', jurisdiction: 'GB', note: '' })).status, 'invalid_input')
})
test('a source or register that fails is unknown, never a record; a failed authority lookup only drops that detail', async () => {
  down = true
  const r = await ask({ company: 'Tesco PLC', jurisdiction: 'GB' })
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /data source could not be read just now \(api\.gleif\.org: HTTP 503\)/); assert.equal(r.legal_name, null)
  down = false; badShape = true
  const bad = await ask({ company: 'Tesco PLC', jurisdiction: 'GB' })
  assert.equal(bad.status, 'cannot_determine'); assert.match(bad.answer, /the reply could not be read/)
  badShape = false; downAuthority = true
  // A fresh LEI record uses an authority not yet remembered by the module.
  RECORDS.push(rec('NEWAUTH0000000000001', { name: 'Authority Down Ltd', registeredAs: 'ZZ1', authority: 'RA999999' }))
  const noAuth = await ask({ company: 'Authority Down Ltd', jurisdiction: 'GB' })
  assert.equal(noAuth.status, 'answered'); assert.equal(noAuth.registry_authority, null); assert.doesNotMatch(noAuth.answer, /registry (undefined|null)/)
})
test('item 6: active comes from entity status only, and the LEI registration status is reported separately', async () => {
  // Entity ACTIVE, LEI LAPSED: the entity is active; the LEI status is stated on its own.
  const ford = await ask({ company: 'Apple Ford, Inc.', jurisdiction: 'US-DE' })
  assert.equal(ford.status, 'answered', ford.answer)
  assert.deepEqual([ford.active, ford.entity_status, ford.registration_status], [true, 'ACTIVE', 'LAPSED'])
  assert.match(ford.answer, /^Apple Ford, Inc\. \(LEI 254900KZR24L5GN8TE52\) is active in GLEIF \(entity status ACTIVE, LEI registration status LAPSED\): jurisdiction Delaware/)
  // Entity INACTIVE, LEI ISSUED: the entity is not active even though the LEI is issued.
  const dormant = await ask({ company: 'Dormant Issued Ltd', jurisdiction: 'GB' })
  assert.deepEqual([dormant.status, dormant.active, dormant.entity_status, dormant.registration_status], ['answered', false, 'INACTIVE', 'ISSUED'])
  assert.match(dormant.answer, /is not active in GLEIF \(entity status INACTIVE, LEI registration status ISSUED\)/)
  // Both statuses are on the answer of an ordinary active record too.
  const tesco = await ask({ company: 'Tesco PLC', jurisdiction: 'GB' })
  assert.match(tesco.answer, /^TESCO PLC \(LEI 2138002P5RNKC5W2JZ46\) is active in GLEIF \(entity status ACTIVE, LEI registration status ISSUED\): jurisdiction United Kingdom/)
})

test('item 7: a single non-exact name hit is cannot_determine and lists the candidate, never answered as the company', async () => {
  const near = await ask({ company: 'Siemens Aktiengesellschaf', jurisdiction: 'Germany' })
  assert.equal(near.status, 'cannot_determine'); assert.equal(near.legal_name, null); assert.equal(near.active, null)
  assert.deepEqual(near.candidates.map(c => [c.legal_name, c.registration_id]), [['Siemens Aktiengesellschaft', LEI_SIE]])
  assert.match(near.answer, /^"Siemens Aktiengesellschaf" is not an exact legal-name match in Germany \(DE\): the only close GLEIF record is Siemens Aktiengesellschaft \(LEI W38RGI023J3WT1HWRP32, registry number HRB 6684, DE, active \(entity ACTIVE, LEI ISSUED\)\)\. Give the exact legal name or registry number to confirm it\./)
  assert.deepEqual(near.missing, ['the exact legal name, LEI or registry number'])
})

test('legal forms: short and long spellings of the same form are one name', () => {
  const key = (company, jurisdiction) => registry.key({ topic: 'registry', company, jurisdiction })
  for (const [a, b, jur] of [
    ['Siemens AG', 'Siemens Aktiengesellschaft', 'DE'], ['Bosch GmbH', 'Bosch Gesellschaft mit beschränkter Haftung', 'DE'], ['SAP SE', 'SAP Societas Europaea', 'DE'],
    ['Tesco PLC', 'Tesco P.L.C.', 'GB'], ['Tesco PLC', 'Tesco Public Limited Company', 'GB'], ['BHP Group Ltd', 'BHP Group Limited', 'AU'],
    ['Ford Motor Inc', 'Ford Motor Incorporated', 'US'], ['Microsoft Corp', 'Microsoft Corporation', 'US'],
    ['Nestle SA', 'Nestlé S.A.', 'CH'], ['Nestle SA', 'Nestle Société Anonyme', 'CH'],
    ['ASML Holding NV', 'ASML Holding N.V.', 'NL'], ['ASML Holding NV', 'ASML Holding Naamloze Vennootschap', 'NL'], ['ASML Holding BV', 'ASML Holding Besloten Vennootschap', 'NL'],
    ['Volvo AB', 'AB Volvo', 'SE'], ['Volvo AB', 'Aktiebolaget Volvo', 'SE'],
    ['Novo Nordisk A/S', 'Novo Nordisk AS', 'DK'], ['Novo Nordisk A/S', 'Novo Nordisk Aktieselskab', 'DK'], ['Novo Nordisk A/S', 'Novo Nordisk Aksjeselskap', 'NO'],
    ['Equinor ASA', 'Equinor Allmennaksjeselskap', 'NO'], ['Kone Oyj', 'Kone Julkinen osakeyhtiö', 'FI'], ['Kone Oy', 'Kone Osakeyhtiö', 'FI'],
    ['Eni SpA', 'Eni S.p.A.', 'IT'], ['Eni SpA', 'Eni Società per Azioni', 'IT'], ['Canon KK', 'Canon K.K.', 'JP'], ['Canon KK', 'Canon Kabushiki Kaisha', 'JP'],
    ['Samsung Electronics Co Ltd', 'Samsung Electronics Company Limited', 'KR'], ['Acme ApS', 'Acme Anpartsselskab', 'DK'],
    ['Acme Srl', 'Acme S.r.l.', 'IT'], ['Acme SARL', 'Acme Société à responsabilité limitée', 'FR'], ['Acme LLC', 'Acme Limited Liability Company', 'US']
  ]) assert.equal(key(a, jur), key(b, jur), `${a} / ${b}`)
  assert.notEqual(key('Siemens AG', 'DE'), key('Siemens Healthineers AG', 'DE'))
  assert.notEqual(key('Tesco PLC', 'GB'), key('Tesco', 'GB'))
  assert.notEqual(key('Volvo AB', 'SE'), key('Volvo Cars AB', 'SE'))
})

test('legal forms: the GLEIF search is made under the other legal-form spelling and finds the company', async () => {
  RECORDS.push(
    rec('FORMTEST000000000001', { name: 'Beispiel Gesellschaft mit beschränkter Haftung', jurisdiction: 'DE', country: 'DE', city: 'Munich', region: 'DE-BY', registeredAs: 'HRB 1' }),
    rec('FORMTEST000000000002', { name: 'Contoso Corporation', jurisdiction: 'US-WA', country: 'US', city: 'Redmond', region: 'US-WA' }),
    rec('FORMTEST000000000003', { name: 'Fabrikam Incorporated', jurisdiction: 'US-CA', country: 'US', city: 'San Francisco', region: 'US-CA' }),
    rec('FORMTEST000000000004', { name: 'Northwind Limited', jurisdiction: 'GB', registeredAs: '00000001' }),
    rec('FORMTEST000000000005', { name: 'PERSIMMON PUBLIC LIMITED COMPANY', jurisdiction: 'GB', registeredAs: '00000002' }),
    rec('FORMTEST000000000006', { name: 'ENI S.P.A.', jurisdiction: 'IT', country: 'IT', city: 'Rome', region: 'IT-RM', registeredAs: '00000003' }),
    rec('FORMTEST000000000007', { name: 'ASML Holding N.V.', jurisdiction: 'NL', country: 'NL', city: 'Veldhoven', region: 'NL-NB', registeredAs: '00000004' }),
    rec('FORMTEST000000000008', { name: 'NESTLÉ S.A.', jurisdiction: 'CH', country: 'CH', city: 'Vevey', region: 'CH-VD', registeredAs: '00000005' }),
    rec('FORMTEST000000000009', { name: 'NOVO NORDISK A/S', jurisdiction: 'DK', country: 'DK', city: 'Bagsværd', region: 'DK-84', registeredAs: '00000006' }),
    rec('FORMTEST000000000010', { name: 'KONE OYJ', jurisdiction: 'FI', country: 'FI', city: 'Espoo', region: 'FI-18', registeredAs: '00000007' }),
    rec('FORMTEST000000000011', { name: 'Aktiebolaget Volvo', jurisdiction: 'SE', country: 'SE', city: 'Gothenburg', region: 'SE-O', registeredAs: '00000008' }),
    rec('FORMTEST000000000012', { name: 'Canon Kabushiki Kaisha', jurisdiction: 'JP', country: 'JP', city: 'Tokyo', region: 'JP-13', registeredAs: '00000009' }),
    rec('FORMTEST000000000013', { name: 'EQUINOR ASA', jurisdiction: 'NO', country: 'NO', city: 'Stavanger', region: 'NO-11', registeredAs: '00000010' }),
    rec('FORMTEST000000000014', { name: 'SAP SE', jurisdiction: 'DE', country: 'DE', city: 'Walldorf', region: 'DE-BW', registeredAs: 'HRB 2' }),
    rec('FORMTEST000000000015', { name: 'Testco AG', jurisdiction: 'DE', country: 'DE', city: 'Berlin', region: 'DE-BE', registeredAs: 'HRB 3' }),
    rec('FORMTEST000000000016', { name: 'FORD MOTOR COMPANY', jurisdiction: 'US-DE', country: 'US', city: 'Wilmington', region: 'US-DE', registeredAs: '00000011' })
  )
  const matches = async (company, jurisdiction, legal_name, registration_id) => {
    const r = await ask({ company, jurisdiction })
    assert.deepEqual([r.status, r.legal_name, r.registration_id], ['answered', legal_name, registration_id], `${company} -> ${r.answer}`)
  }
  await matches('Siemens AG', 'Germany', 'Siemens Aktiengesellschaft', LEI_SIE)
  await matches('Beispiel GmbH', 'Germany', 'Beispiel Gesellschaft mit beschränkter Haftung', 'FORMTEST000000000001')
  await matches('Contoso Corp', 'United States', 'Contoso Corporation', 'FORMTEST000000000002')
  await matches('Fabrikam Inc', 'California', 'Fabrikam Incorporated', 'FORMTEST000000000003')
  await matches('Northwind Ltd', 'United Kingdom', 'Northwind Limited', 'FORMTEST000000000004')
  await matches('Persimmon PLC', 'GB', 'PERSIMMON PUBLIC LIMITED COMPANY', 'FORMTEST000000000005')
  await matches('Eni SpA', 'Italy', 'ENI S.P.A.', 'FORMTEST000000000006')
  await matches('Eni S.p.A.', 'IT', 'ENI S.P.A.', 'FORMTEST000000000006')
  await matches('ASML Holding NV', 'Netherlands', 'ASML Holding N.V.', 'FORMTEST000000000007')
  await matches('Nestle SA', 'Switzerland', 'NESTLÉ S.A.', 'FORMTEST000000000008')
  await matches('Novo Nordisk Aktieselskab', 'Denmark', 'NOVO NORDISK A/S', 'FORMTEST000000000009')
  await matches('Kone Julkinen osakeyhtiö', 'Finland', 'KONE OYJ', 'FORMTEST000000000010')
  await matches('Volvo AB', 'Sweden', 'Aktiebolaget Volvo', 'FORMTEST000000000011')
  await matches('AB Volvo', 'Sweden', 'Aktiebolaget Volvo', 'FORMTEST000000000011')
  await matches('Canon KK', 'Japan', 'Canon Kabushiki Kaisha', 'FORMTEST000000000012')
  await matches('Equinor Allmennaksjeselskap', 'Norway', 'EQUINOR ASA', 'FORMTEST000000000013')
  await matches('SAP Societas Europaea', 'Germany', 'SAP SE', 'FORMTEST000000000014')
  await matches('Testco Aktiengesellschaft', 'Germany', 'Testco AG', 'FORMTEST000000000015')
  await matches('Ford Motor Co', 'United States', 'FORD MOTOR COMPANY', 'FORMTEST000000000016')
})

test('legal forms: two different exact records stay ambiguous and a different company is never matched', async () => {
  RECORDS.push(
    rec('FORMTEST000000000101', { name: 'Twin AG', jurisdiction: 'DE', country: 'DE', city: 'Berlin', region: 'DE-BE', registeredAs: 'HRB 101' }),
    rec('FORMTEST000000000102', { name: 'Twin Aktiengesellschaft', jurisdiction: 'DE', country: 'DE', city: 'Munich', region: 'DE-BY', registeredAs: 'HRB 102' }),
    rec('FORMTEST000000000103', { name: 'Nordic GmbH & Co. KG', jurisdiction: 'DE', country: 'DE', city: 'Hamburg', region: 'DE-HH', registeredAs: 'HRB 103' })
  )
  const twin = await ask({ company: 'Twin AG', jurisdiction: 'Germany' })
  assert.equal(twin.status, 'cannot_determine'); assert.equal(twin.legal_name, null)
  assert.deepEqual(twin.candidates.map(c => c.legal_name).sort(), ['Twin AG', 'Twin Aktiengesellschaft'])
  assert.match(twin.answer, /Twin AG is not one GLEIF record in Germany \(DE\): it fits 2 records/)
  const near = await ask({ company: 'Nordic GmbH', jurisdiction: 'Germany' })
  assert.equal(near.status, 'cannot_determine'); assert.equal(near.legal_name, null)
  assert.deepEqual(near.candidates.map(c => [c.legal_name, c.registration_id]), [['Nordic GmbH & Co. KG', 'FORMTEST000000000103']])
  assert.match(near.answer, /"Nordic GmbH" is not an exact legal-name match in Germany \(DE\): the only close GLEIF record is Nordic GmbH & Co\. KG/)
  const other = await ask({ company: 'Nordic Aktiengesellschaft', jurisdiction: 'Germany' })
  assert.equal(other.status, 'cannot_determine'); assert.equal(other.legal_name, null)
})

test('item 2: a 59 KB hostile query returns in under 1 second and is refused by the length cap', () => {
  const hostile = '1,'.repeat(29500) + 'x', f = { topic: 'registry', company: 'Tesco PLC', jurisdiction: 'GB' }
  const t0 = performance.now()
  assert.match(registry.check(f, hostile), /the question is too long \(59001 characters; the limit is 20000\)/)
  assert.ok(performance.now() - t0 < 1000)
})

test('jurisdictions, direct fields, and the readers checked against the question', async () => {
  for (const [written, code] of [['UK', 'GB'], ['GB', 'GB'], ['United Kingdom', 'GB'], ['England', 'GB'], ['US', 'US'], ['USA', 'US'], ['US-DE', 'US-DE'], ['Delaware', 'US-DE'], ['California', 'US-CA'], ['US, Delaware', 'US-DE'], ['Delaware, United States', 'US-DE'], ['Germany', 'DE'], ['DE', 'DE'], ['Ontario', 'CA-ON'], ['CA-NS', 'CA-NS']]) assert.equal(jurisdictionOf(written)?.code, code, written)
  for (const written of ['', 'Atlantis', 'Middle Earth', 'ZZ']) assert.equal(jurisdictionOf(written), null, written)

  assert.equal(direct({}), null); assert.equal(direct({ company: '  ' }), null)
  assert.deepEqual(direct({ company: 'Tesco PLC', jurisdiction: 'GB' }), { topic: 'registry', company: 'Tesco PLC', jurisdiction: 'GB', note: '' })
  assert.match(direct({ company: 'Tesco PLC', jurisdiction: 'GB', query: 'Is Tesco PLC active in the UK?' }).note, /Only the company and jurisdiction fields were used/)

  const q = 'Is Tesco PLC, registered in the United Kingdom, still active?'
  const f = { topic: 'registry', company: 'Tesco PLC', jurisdiction: 'United Kingdom' }
  assert.equal(registry.check(f, q), null)
  assert.match(registry.check({ ...f, company: 'Sainsbury PLC' }, q), /company "Sainsbury PLC" is not in the question/)
  assert.match(registry.check({ ...f, jurisdiction: 'France' }, q), /jurisdiction "France" is not in the question/)
  assert.equal(registry.key(f), registry.key({ ...f, jurisdiction: 'UK' }))
  assert.notEqual(registry.key(f), registry.key({ ...f, company: 'Tesco' }))
  const reader = { name: 'fake', read: async () => f }
  const { fields: found } = await read(registry, q, [reader, reader])
  assert.deepEqual(found, f)
  const r = await registry.run(found)
  assert.deepEqual([r.status, r.legal_name, r.active], ['answered', 'TESCO PLC', true])
  const wrong = { name: 'wrong', read: async () => ({ ...f, company: 'Sainsbury PLC' }) }
  assert.equal((await read(registry, q, [wrong, wrong])).fields, null)
})
