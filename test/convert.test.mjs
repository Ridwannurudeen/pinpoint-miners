import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { convert, direct, fields } from '../src/convert.mjs'
import { amounts, inUnits, item } from '../src/fx.mjs'

// The market feeds are down here, so every rate is a daily one from these two tables.
const realFetch = globalThis.fetch
before(() => {
  const date = new Date().toISOString().slice(0, 10), market = { eur: 0.9, cad: 1.4, sek: 10.5, jpy: 160, kwd: 0.3, idr: 18000, vnd: 26000, brl: 5.6, mxn: 20, cop: 3400, gbp: 0.78, czk: 21 }
  globalThis.fetch = async (url, init) => init?.method === 'POST' ? new Response('', { status: 503 })
    : new Response(JSON.stringify(url.includes('frankfurter') ? Object.entries(market).map(([k, rate]) => ({ date, base: 'USD', quote: k.toUpperCase(), rate: rate * 1.004 })) : { date, usd: market }))
})
after(() => { globalThis.fetch = realFetch })
const send = body => convert.run(direct(body))
const go = (from_currency, to_currency, amount) => send({ from_currency, to_currency, amount })

for (const [text, ...values] of [['100', 100], ['1.5 million', 1.5e6], ['2k', 2000], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1,234', 1234, 1.234], ['1.234', 1.234, 1234], ['1.234.567', 1234567], ['1,00,000', 100000], ['12 500,50', 12500.5], ["1'000", 1000], ['0.5', 0.5], ['.5', 0.5], ['0,125', 0.125], ['-50', -50], ['minus 50', -50], ['−3.5', -3.5], ['3 bn', 3e9], ['2 lakh', 200000], ['1,5 miljoner', 1.5e6], ['1e6', 1e6], ['half a million', 500000], ['a hundred', 100], ['twenty-five', 25], ['abc'], ['1,2,3'], ['12 34'],
  ['3万', 30000], ['3 万', 30000], ['1.5万円', 15000], ['3万5千', 35000], ['1億2000万', 1.2e8], ['2亿', 2e8], ['5千', 5000], ['三十五万', 350000], ['两百', 200], ['5만 원', 50000], ['3억', 3e8], ['2만5천원', 25000], ['１００', 100], ['٥٠٠', 500], ['१,००,०००', 100000], ['2 लाख', 200000], ['3 करोड़', 3e7], ['5 тыс.', 5000], ['2,5 млн', 2.5e6], ['5 mil', 5e6, 5000], ['3 mil millones', 3e9], ['2 Mrd.', 2e9], ['10 tusen', 10000], ['10 tkr', 10000], ['2 Mio. €', 2e6], ['5 bin', 5000], ['5 juta', 5e6], ['5 ล้าน', 5e6], ['2½', 2.5], ['50 cents', 0.5], ['100 C$', 100], ['5 m$', 5e6]])
  test(`amount "${text}"`, () => assert.deepEqual(amounts(text).values, values))
test('convert: an amount with its currency', async () => {
  assert.deepEqual([amounts('$2k').unit, amounts('kr. 50').values, amounts('50 euros').unit], ['$', [50], 'euros'])
  assert.equal((await go('USD', 'EUR', '$2k')).converted_amount, 1800); assert.equal((await go('SEK', 'USD', '105 kr')).converted_amount, 10)
  assert.equal((await go('USD', 'EUR', '50 GBP')).status, 'invalid_input')
})
test('convert: rounded once, to the units of the currency', () => {
  for (const [x, code, want] of [[16191.55, 'JPY', 16192], [31.18547, 'KWD', 31.185], [93.4249, 'EUR', 93.42], [0.0000542349, 'USD', 0.00005423], [0.93423, 'EUR', 0.9342], [161.9, 'JPY', 162], [0, 'USD', 0]]) assert.equal(inUnits(x, code), want)
})
test('convert: the result, its rate and its date', async () => {
  const r = await go('EUR', 'SEK', 1000)
  assert.deepEqual([r.converted_amount, r.amount, r.from_currency, r.to_currency, r.rate], [11666.67, 1000, 'EUR', 'SEK', 11.6667])
  assert.match(r.answer, /^1,000 euros is 11,666\.67 Swedish kronor \(1 euro buys 11\.6667 Swedish kronor\)\. This is a daily reference rate dated \d{4}-\d\d-\d\d, not a live quote\.$/)
  assert.deepEqual(fields.filter(f => !Object.hasOwn(r, f)), []); assert.equal(fields[0], 'converted_amount')
  assert.equal((await go('USD', 'JPY', 1.5e6)).converted_amount, 240000000); assert.equal((await go('USD', 'KWD', 10.01)).converted_amount, 3.003)
})
test('convert: defaults and wordings are said', async () => {
  const r = await go('dollars', 'C$'); assert.deepEqual([r.converted_amount, r.amount, r.to_currency], [1.4, 1, 'CAD']); assert.match(r.answer, /"dollars" was read as US dollars\. No amount was given, so 1 was used\./)
  const read = await convert.run({ topic: 'currency', unable: [], items: [item({ from: 'USD', to: 'CAD' })] }); assert.deepEqual([read.converted_amount, read.amount], [1.4, 1]); assert.match(read.answer, /^1 US dollar is 1\.40 Canadian dollars .*so 1 was used\./)
  const same = await go('EUR', 'euro', 5); assert.deepEqual([same.converted_amount, same.rate], [5, 1]); assert.equal((await go('USD', 'EUR', 0)).converted_amount, 0)
})
test('convert: what is refused', async () => {
  for (const [body, status] of [[['EUR', 'USD', -5], 'invalid_input'], [['EUR', 'USD', 'abc'], 'invalid_input'], [['EUR', 'USD', {}], 'invalid_input'], [['BTC', 'USD', 1], 'invalid_input'], [['HRK', 'EUR', 10], 'cannot_determine'], [['HRK', 'HRK', 10], 'cannot_determine'], [['EUR', undefined, 10], 'cannot_determine'], [[undefined, 'EUR', 10], 'cannot_determine'], [['kr', 'EUR', 10], 'cannot_determine'], [['QQQ', 'EUR', 10], 'cannot_determine']]) assert.equal((await go(...body)).status, status, JSON.stringify(body))
  assert.equal(direct({ amount: 5 }), null); assert.equal((await convert.run({ topic: 'other', items: [], unable: [] })).status, 'invalid_input')
})
test('convert: a stated result is judged, and several conversions are all answered', async () => {
  const ask = (...items) => convert.run({ topic: 'currency', unable: [], items: items.map(item) }), claim = (figure, compare = 'equal') => ({ figure, compare }), base = { from: 'USD', to: 'EUR', amount: '100', value: 100 }
  assert.match((await ask({ ...base, claim: claim(95), claim_on: 'amount' })).answer, /^No, 95 is 5\.6% too high: 100 US dollars is 90 euros/); assert.match((await ask({ ...base, claim: claim(90.5), claim_on: 'amount' })).answer, /^Yes, 90\.5 is right to within 1%/)
  assert.match((await ask({ ...base, claim: claim(1.11) })).answer, /^No, 1\.11 is the pair the other way round/); assert.match((await ask({ ...base, claim: claim(80, 'above'), claim_on: 'amount' })).answer, /^Yes, it is above 80/)
  const r = await ask(base, { from: 'EUR', to: 'BTC', amount: '1', value: 1 }, { from: 'CAD', to: 'JPY', amount: '1,234', value: 1.234 })
  assert.equal(r.status, 'answered'); assert.equal(r.converted_amount, 90); assert.deepEqual(r.conversions.map(c => [c.amount, c.converted_amount]), [[100, 90], [1.234, 141]]); assert.match(r.answer, /BTC is not a national currency/)
})
test('convert: a question sent with the fields is not ignored', () => {
  const b = { from_currency: 'USD', to_currency: 'EUR', amount: 100 }
  assert.ok(direct({ ...b, query: 'What is 100 USD in EUR right now?' })); assert.ok(direct({ ...b, query: 'Convert $100 to euros' }))
  const { amount, ...none } = b; assert.ok(direct({ ...none, query: 'What is 1 USD in EUR?' })); assert.equal(direct({ ...none, query: 'What is 100 USD in EUR?' }), null)
  assert.equal(direct({ ...b, query: 'Convert 250 USD to EUR' }), null); assert.equal(direct({ ...b, query: 'What was 100 USD in EUR on 1 May 2020?' }), null)
})
test('convert: amounts and claims in other scripts and forms pass the check, wrong ones do not', async () => {
  const c = (q, amount, value, more) => convert.check({ topic: 'currency', unable: [], items: [item({ from: null, amount, value, ...more })] }, q)
  for (const [q, amount, value] of [['3万円は何ドル', '3万', 30000], ['3万円は何ドル', '3', 30000], ['3万円は何ドル', '30000', 30000], ['5만원은 몇 달러', '5만', 50000], ['1億円', '1億円', 1e8], ['５００ドル', '500', 500], ['٥٠٠ دولار', '٥٠٠', 500], ['convert 1.5 million USD', '1500000', 1.5e6], ['convert $2,500', '2500', 2500], ['minus fifty dollars', 'minus fifty', -50], ['minus 50 dollars', '50', -50], ['5 mil pesos', '5 mil', 5000], ['3 tuhansia euroja', '3 tuhansia', 3000], ['fünfhundert Euro', 'fünfhundert', 500], ['convert a dollar', 'a', 1]]) assert.equal(c(q, amount, value), null, `${q}: ${amount} ${value}`)
  for (const [q, amount, value] of [['3万円は何ドル', '3万', 3000], ['3万円は何ドル', '4万', 40000], ['5만원', '5만', 5e6], ['100 dollars', '100', 1000], ['100 dollars', '100', -100], ['2 lakh rupees', '2 lakh', 2e6]]) assert.match(c(q, amount, value) ?? 'passed', /is not the amount/, `${q}: ${amount} ${value}`)
  const claim = figure => ({ claim: { figure, compare: 'equal' } })
  assert.equal(c('100ドルは1.6万円ですか', '100', 100, claim(16000)), null); assert.equal(c('is 1 euro 95 cents', '1', 1, claim(0.95)), null); assert.match(c('100ドルは1.6万円ですか', '100', 100, claim(1600)), /1600 is not/)
  const yen = await convert.run({ topic: 'currency', unable: [], items: [item({ from: '円', from_code: 'JPY', to: 'ドル', to_code: 'USD', amount: '3万', value: 30000 })] })
  assert.deepEqual([yen.converted_amount, yen.amount], [187.5, 30000]); assert.equal((await go('JPY', 'USD', '3万円')).converted_amount, 187.5)
  assert.equal((await convert.run({ topic: 'currency', unable: [], items: [item({ from: 'USD', to: 'EUR', amount: '50 GBP', value: 50 })] })).status, 'invalid_input')
})
test('convert: readings that mean the same have one key', () => {
  const k = more => convert.key({ topic: 'currency', unable: [], items: [item({ from: 'USD', to: 'EUR', ...more })] }), claim = { figure: 0.9, compare: 'equal' }
  assert.equal(k({ amount: '1', value: 1, claim, claim_on: 'amount' }), k({ amount: 'one', value: 1, claim, claim_on: 'rate' })); assert.equal(k({}), k({ amount: '1', value: 1 })); assert.equal(k({ from: 'dollars', from_code: 'USD' }), k({}))
  for (const [a, b] of [[{ amount: '100', value: 100 }, {}], [{ amount: '5', value: 5 }, { amount: '5', value: 5, from: 'EUR', to: 'USD' }], [{ amount: '5', value: 5, claim, claim_on: 'amount' }, { amount: '5', value: 5, claim }], [{ claim }, {}]]) assert.notEqual(k(a), k(b))
})
test('convert: a reader may not change the amount', () => {
  const f = more => ({ topic: 'currency', unable: [], items: [item({ from: 'USD', to: 'EUR', amount: '1.5 million', value: 1.5e6, ...more })] }), q = '1.5 million USD to EUR'
  assert.equal(convert.check(f(), q), null); assert.match(convert.check(f({ value: 1500 }), q), /1500 is not/); assert.match(convert.check(f({ amount: '2 million', value: 2e6 }), q), /not in the question/)
})
test('convert: a field that is too long, too large or no value at all is refused at once', async () => {
  const nested = JSON.parse('['.repeat(29000) + ']'.repeat(29000)), start = performance.now()
  for (const amount of ['1'.repeat(59000), '1 '.repeat(29000) + '\n', '-'.repeat(59000), '5' + ' mil'.repeat(70), nested, JSON.parse('1e999'), 1e300, '1e30']) assert.equal((await go('USD', 'EUR', amount)).status, 'invalid_input')
  for (const long of ['x'.repeat(59000), 'EUR' + ' '.repeat(59000) + '.']) { assert.equal((await go(long, 'EUR', 5)).status, 'invalid_input'); assert.equal((await go('USD', long, 5)).status, 'invalid_input') }
  assert.ok(performance.now() - start < 1500); assert.equal((await go('USD', 'EUR', 1e12)).converted_amount, 9e11)
})
for (const [text, value] of Object.entries({
  '80 US cents': 0.8, 'eighty cents': 0.8, '80¢': 0.8, '50p': 0.5, 'fifty pence': 0.5, '50 öre': 0.5, 'femtio öre': 0.5, 'halvtreds øre': 0.5, '80 US-Cent': 0.8, 'achtzig Cent': 0.8, 'tachtig eurocent': 0.8, 'quatre-vingt-dix-sept centimes': 0.97, 'un cent': 0.01, 'ochenta centavos': 0.8, 'ottanta centesimi': 0.8, 'oitenta cêntimos': 0.8, 'osiemdziesiąt groszy': 0.8, 'восемьдесят центов': 0.8, '80セント': 0.8, '80 센트': 0.8, '80美分': 0.8, 'one dollar and ten cents': 1.1, '1 euro et 10 centimes': 1.1, '100 dollars': 100,
  'vijfentwintig euro': 25, 'tweeëntwintig': 22, 'fünfundzwanzig Euro': 25, 'zweihundertfünfzig': 250, 'zwei Komma fünf': 2.5, 'deux cents euros': 200, 'soixante-dix-huit': 78, 'un virgule quinze': 1.15, 'veintidós': 22, 'dos mil millones': 2e9, 'mil doscientos': 1200, 'dois mil e quinhentos': 2500, 'ventuno': 21, 'duemilacinquecento': 2500, 'tjugofem kronor': 25, 'två och en halv': 2.5, 'femogtyve': 25, 'halvanden': 1.5, 'kaksikymmentäviisi': 25, 'dwadzieścia pięć': 25, 'двадцать пять': 25, 'one and a half million': 1.5e6, 'one hundred and five': 105, 'one point zero eight': 1.08
})) test(`amount "${text}" is ${value}`, () => assert.equal(amounts(text).values[0], value))
test('convert: subunits, in fields and as read', async () => {
  assert.equal((await go('EUR', 'USD', '90 cents')).converted_amount, 1); assert.equal((await go('euro cents', 'USD', 90)).converted_amount, 1); assert.match((await go('EUR', 'USD', '90 cents')).answer, /"90 cents" was read as 0\.90 euros/)
  const f = more => ({ topic: 'currency', unable: [], items: [item({ to: 'USD', from: 'euro cents', from_code: 'EUR', ...more })] }), q = 'What is 90 euro cents in USD?', readings = [f({ amount: '90', value: 90 }), f({ amount: '90', value: 0.9 }), f({ amount: '90 euro cents', value: 90, from: 'EUR' }), f({ amount: '90 euro cents', value: 0.9 })]
  for (const r of readings) { assert.equal(convert.check(r, q), null); assert.equal((await convert.run(r)).converted_amount, 1) }
  assert.equal(new Set(readings.map(convert.key)).size, 1); assert.match(convert.check(f({ amount: '90', value: 90, from: 'EUR' }), q), /90 is not/)
  assert.match((await convert.run(f({ amount: '90', value: 90, claim: { figure: 80, compare: 'below' }, claim_text: '80 US cents', claim_on: 'amount' }))).answer, /^No, it is not below 0\.8: 0\.90 euros is 1 US dollar/)
})
test('convert: "mil" is a thousand or a million by the currency or the language, and is asked about otherwise', async () => {
  for (const [from, amount, value] of [['BRL', '5 mil', 5000], ['MXN', '5 mil', 5000], ['MXN', '1.5 mil pesos', 1500], ['COP', '5mil', 5000], ['dólares', '5 mil', 5000], ['USD', '5 mil dólares', 5000], ['EUR', '3 mil millones', 3e9], ['USD', 'cinco mil', 5000], ['GBP', '5 mil', 5e6], ['dollars', '5 mil', 5e6], ['CZK', '5 mil.', 5e6], ['USD', '5 million', 5e6]]) assert.equal((await go(from, from === 'EUR' ? 'USD' : 'EUR', amount)).amount, value, `${amount} ${from}`)
  for (const from of ['USD', 'EUR', 'JPY']) { const r = await go(from, 'CAD', '5 mil'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /"5 mil" can mean 5,000 or 5,000,000/); assert.deepEqual(r.missing, ['whether "5 mil" is 5,000 or 5,000,000']) }
})
