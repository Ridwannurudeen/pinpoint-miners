import test, { afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { read } from '../src/reader.mjs'

// Canned replies of the three sources. A test changes `world` before it asks; every test gets a fresh copy of the service, without cached rates.
const WED = Date.parse('2026-12-16T12:00:00Z'), SAT = Date.parse('2026-12-19T12:00:00Z')
const ADDRESS = { '0x73366fe0aa0ded304479862808e02506fe556a98': 'EUR', '0xaca44abb8b04d07d883202f99fa5e3c53ed57fb5': 'CAD', '0xbd92b4919ae82be8473859295def0e778a626302': 'SEK', '0x04bb437aa63e098236fa47365f0268547f6eab32': 'CNY' }
let world
const realFetch = globalThis.fetch
beforeEach(() => {
  world = {
    feeds: { EUR: [1.07, 20], CAD: [0.7, 20], SEK: [0.095, 3 * 3600], CNY: [0.15, 60] }, feedsUp: true, marketUp: true, banksUp: true,
    market: { eur: 0.9345, cad: 1.43, sek: 10.52, nok: 9.95, kwd: 0.3091, jpy: 161.9, cnh: 6.69, cny: 6.67, syp: 13000, btc: 0.00002, xaf: 613, idr: 18420 }, marketDate: '2026-12-16',
    banks: { EUR: 0.9355, CAD: 1.436, SEK: 10.51, NOK: 9.97, KWD: 0.311, JPY: 162, CNH: 6.7, CNY: 6.68, SYP: 122, ZWG: 26.5, XAF: 613.5, IDR: 18430 }, banksDate: '2026-12-16',
    past: { ECB: { date: '2020-03-06', EUR: 0.88215, SEK: 9.3635, HRK: 6.6 }, blend: { date: '2020-03-07', EUR: 0.889, SEK: 9.42, HRK: 6.65, KWD: 0.3045 } }
  }
  mock.timers.enable({ apis: ['Date'], now: WED })
  globalThis.fetch = async (url, init) => {
    const u = new URL(url), reply = x => new Response(JSON.stringify(x)), down = () => new Response('', { status: 503 })
    if (init?.method === 'POST') {
      if (world.nodes) { const x = world.nodes[u.host]; if (!x) return down(); return reply({ result: '0x' + [x[0], Math.round(x[1] * 1e8), x[2], x[2], x[0]].map(n => n.toString(16).padStart(64, '0')).join('') }) }
      if (!world.feedsUp) return down()
      const [price, age] = world.feeds[ADDRESS[JSON.parse(init.body).params[0].to.toLowerCase()]] ?? [0, 0], at = Math.floor(Date.now() / 1000) - age
      return reply({ result: '0x' + [1, Math.round(price * 1e8), at, at, 1].map(n => n.toString(16).padStart(64, '0')).join('') })
    }
    if (u.host !== 'api.frankfurter.dev') return world.marketUp ? reply({ date: world.marketDate, usd: world.market }) : down()
    if (!world.banksUp) return down()
    const day = u.searchParams.get('date')
    if (!day) return reply(Object.entries(world.banks).map(([quote, rate]) => ({ date: world.banksDate, base: 'USD', quote, rate })))
    const set = world.past[u.searchParams.get('providers') ?? 'blend']
    return reply(day < '1999' ? [] : u.searchParams.get('quotes').split(',').filter(q => set[q]).map(quote => ({ date: set.date, base: 'USD', quote, rate: set[quote] })))
  }
})
afterEach(() => { mock.timers.reset(); globalThis.fetch = realFetch })

let copy = 0
const fresh = () => import(`../src/fx.mjs?${copy++}`)
const send = async (body, m) => { m ??= await fresh(); return m.fx.run(m.direct(body)) }
const asked = async (...items) => { const m = await fresh(); return m.fx.run({ topic: 'currency', unable: [], items: items.map(m.item) }) }
const near = (a, b) => assert.ok(Math.abs(a / b - 1) < 1e-5, `${a} is not ${b}`)

test('fx: the rate is units per US dollar, live, with its date', async () => {
  const r = await send({ currency: 'EUR' })
  assert.equal(r.status, 'answered'); near(r.rate, 1 / 1.07); near(r.inverse_rate, 1.07)
  assert.deepEqual([r.currency, r.base, r.rate_date, r.rate_type], ['EUR', 'USD', '2026-12-16', 'live mid-market rate'])
  assert.match(r.answer, /^1 US dollar buys 0\.934579 euros, and 1 euro buys 1\.07 US dollars\. This is the live mid-market rate at 2026-12-16 11:59 UTC\.$/)
  assert.match(r.source, /Chainlink.*checked against/)
})
test('fx: the other way round changes the answer, never the meaning of rate', async () => {
  for (const currency of ['EUR/USD', 'eurusd', 'EUR-USD']) { const r = await send({ currency }); near(r.rate, 1 / 1.07); assert.match(r.answer, /^1 euro buys 1\.07 US dollars/) }
  assert.match((await send({ currency: 'USD/EUR' })).answer, /^1 US dollar buys 0\.934579 euros/)
  const cross = await send({ currency: 'EUR/SEK' }); near(cross.rate, 1 / 0.095); assert.equal(cross.currency, 'SEK'); assert.match(cross.answer, /^1 euro buys 11\.2632 Swedish kronor.*1 US dollar buys 10\.5263/)
})
test('fx: a figure that is not live is never called live', async () => {
  const sek = await send({ currency: 'SEK' }); assert.equal(sek.rate_type, 'latest mid-market rate, not live'); assert.match(sek.answer, /set 2026-12-16 09:00 UTC, not a live quote: the feed adds a figure after a move of 0\.3%/)
  const nok = await send({ currency: 'NOK' }); assert.equal(nok.rate, 9.95); assert.equal(nok.rate_type, 'daily reference rate'); assert.match(nok.answer, /daily reference rate dated 2026-12-16, not a live quote/)
  mock.timers.setTime(SAT); world.marketDate = world.banksDate = '2026-12-19'
  const eur = await send({ currency: 'EUR' }); assert.equal(eur.rate_type, 'latest mid-market rate, not live'); assert.match(eur.answer, /market is closed/)
})
test('fx: hours of the currency market', async () => {
  const { marketClosed } = await fresh(), at = s => marketClosed(Date.parse(s))
  assert.deepEqual(['2026-12-18T21:59Z', '2026-12-18T22:00Z', '2026-12-20T21:59Z', '2026-12-20T22:00Z', '2026-07-03T20:59Z', '2026-07-03T21:00Z', '2026-12-25T12:00Z', '2026-12-28T12:00Z'].map(at), [false, true, true, false, false, true, true, false])
})
test('fx: sources that fail one after another', async () => {
  world.feedsUp = false
  const r = await send({ currency: 'EUR' }); assert.equal(r.rate, 0.9345); assert.equal(r.rate_type, 'daily reference rate'); assert.match(r.source, /^currency-api.*checked against Frankfurter/)
  world.marketUp = false
  const b = await send({ currency: 'EUR' }); assert.equal(b.rate, 0.9355); assert.match(b.answer, /No second source was available/)
  world.banksUp = false
  await assert.rejects(send({ currency: 'EUR' }), e => e.constructor.name === 'SourceError')
  world.feedsUp = true
  assert.match((await send({ currency: 'EUR' })).answer, /live mid-market rate.*No second source/)
})
test('fx: the last good table is used with its own date, and not for ever', async () => {
  world.feedsUp = false
  const m = await fresh(); await send({ currency: 'NOK' }, m)
  world.marketUp = world.banksUp = false
  mock.timers.setTime(WED + 3 * 86400000)
  const r = await send({ currency: 'NOK' }, m); assert.deepEqual([r.rate, r.rate_date], [9.95, '2026-12-16']); assert.match(r.answer, /dated 2026-12-16/)
  mock.timers.setTime(WED + 8 * 86400000)
  assert.equal((await send({ currency: 'NOK' }, m)).status, 'cannot_determine')
})
test('fx: a stale or impossible feed is dropped, and sources that disagree give no rate', async () => {
  world.feeds.EUR = [1.07, 30 * 3600]; assert.equal((await send({ currency: 'EUR' })).rate, 0.9345)
  world.feeds.EUR = [0, 10]; assert.equal((await send({ currency: 'EUR' })).rate, 0.9345)
  world.feeds.EUR = [1.2, 10]
  const r = await send({ currency: 'EUR' }); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /disagree.*0\.833333.*0\.9345/); assert.equal(r.rate, undefined)
  assert.equal((await send({ currency: 'SYP' })).status, 'cannot_determine')
})
test('fx: names, symbols and what cannot be told', async () => {
  const { currencyOf } = await fresh(), code = (t, h) => currencyOf(t, h).code
  for (const [t, c] of [['$', 'USD'], ['dollars', 'USD'], ['the US dollar', 'USD'], ['C$', 'CAD'], ['Canadian dollars', 'CAD'], ['kronor', 'SEK'], ['Swedish krona', 'SEK'], ['Norwegian Krone', 'NOK'], ['yuan', 'CNY'], ['offshore yuan', 'CNH'], ['CNH', 'CNH'], ['£', 'GBP'], ['Swiss francs', 'CHF'], ['yen', 'JPY'], ['Kuwaiti dinar', 'KWD'], ['kuna', 'HRK'], ['ドル', 'USD'], ['US-Dollar', 'USD']]) assert.equal(code(t), c, t)
  for (const t of ['kr', 'kroner', 'pesos', 'rupees', 'dinars', '¥']) assert.equal(currencyOf(t).fault.status, 'cannot_determine', t)
  assert.equal(code('kr', 'NOK'), 'NOK'); assert.equal(code('kr', 'USD'), undefined); assert.equal(code('шведская крона', 'SEK'), 'SEK'); assert.equal(code('dollars', 'CAD'), 'USD')
  for (const t of ['BTC', 'bitcoin', 'USDT', 'gold']) assert.equal(currencyOf(t).fault.status, 'invalid_input', t)
  assert.equal(currencyOf('XYZ').fault.status, 'cannot_determine')
  assert.match((await send({ currency: 'kronor' })).answer, /"kronor" was read as Swedish kronor/)
  assert.notEqual((await send({ currency: 'CNH' })).rate, (await send({ currency: 'CNY' })).rate)
})
test('fx: withdrawn, pegged and missing currencies', async () => {
  for (const [currency, said] of [['HRK', /2023-01-01 at 7\.5345 HRK for 1 EUR/], ['BGN', /2026-01-01 at 1\.95583/], ['DEM', /1999-01-01/]]) { const r = await send({ currency }); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, said) }
  const xaf = await send({ currency: 'XAF' }); near(xaf.rate, 655.957 / 1.07); assert.match(xaf.source, /fixed rate of 655\.957/)
  assert.equal((await send({ currency: 'PKR' })).status, 'cannot_determine')
  assert.equal((await send({ currency: 'ZWG' })).rate, 26.5)
})
test('fx: a past day uses the central bank fixing and says which day', async () => {
  const r = await asked({ from: 'EUR', to: 'SEK', time: 'date', date: '2020-03-07' })
  near(r.rate, 9.3635); assert.equal(r.rate_date, '2020-03-06'); assert.equal(r.rate_type, 'historical daily reference rate'); assert.match(r.answer, /^1 euro bought 10\.6144.*2020-03-06, the last one published before 2020-03-07/); assert.match(r.source, /European Central Bank/)
  assert.equal((await asked({ to: 'KWD', time: 'date', date: '2020-03-07' })).rate, 0.3045)
  assert.equal((await asked({ to: 'HRK', time: 'date', date: '2020-03-07' })).status, 'answered')
  const both = await asked({ from: 'EUR', to: 'USD', time: 'date', date: '2020-03-07' }, { from: 'EUR', to: 'USD' }); near(both.rate, 1 / 1.07); assert.match(both.answer, /EUR\/USD on 2020-03-07: This is the daily.*EUR\/USD: This is the live/)
  for (const [time, date, status] of [['date', '1990-05-01', 'cannot_determine'], ['date', '2027-01-05', 'cannot_determine'], ['future', null, 'cannot_determine'], ['unclear', null, 'cannot_determine'], ['date', '2023-02-30', 'invalid_input']]) assert.equal((await asked({ to: 'EUR', time, date })).status, status, `${time} ${date}`)
  assert.equal((await asked({ to: 'EUR', time: 'date', date: '2026-12-16' })).rate_type, 'live mid-market rate')
})
test('fx: a stated rate is judged first, in its own direction', async () => {
  const is = async (figure, compare = 'equal', more = {}) => (await asked({ from: 'EUR', to: 'USD', claim: { figure, compare }, ...more })).answer
  assert.match(await is(1.3), /^No, 1\.3 is 21% too high: 1 euro buys 1\.07/); assert.match(await is(1.07), /^Yes, 1\.07 is right to within 0\.5%: /)
  assert.match(await is(0.935), /^No, 0\.935 is the pair the other way round \(euros per US dollar\): 1 euro buys 1\.07/)
  assert.match(await is(1.05, 'above'), /^Yes, it is above 1\.05: /); assert.match(await is(1.05, 'below'), /^No, it is not below 1\.05: /)
  const nok = await asked({ to: 'NOK', claim: { figure: 9.98, compare: 'below' } }); assert.match(nok.answer, /^Yes, it is below 9\.98: .*within 1% of 9\.98, so a live quote could fall on the other side/)
  assert.match((await asked({ to: 'NOK', claim: { figure: 10.02, compare: 'equal' } })).answer, /^Yes, 10\.02 is right to within 1%/)
})
test('fx: several parts, one of them out of reach', async () => {
  const m = await fresh(), r = await m.fx.run({ topic: 'currency', unable: ['forecast'], items: [{ to: 'EUR' }, { to: 'BTC' }, { to: 'CAD' }].map(m.item) })
  assert.equal(r.status, 'answered'); assert.equal(r.currency, 'EUR'); assert.deepEqual(r.rates.map(x => x.currency), ['EUR', 'CAD'])
  assert.match(r.answer, /0\.934579 euros.*1\.42857 Canadian dollars.*BTC is not a national currency.*no forecasts/); assert.deepEqual(r.missing, ['a national currency'])
  assert.match((await asked({ to: 'CAD' }, { to: 'NOK' })).answer, /USD\/CAD: This is the live.*USD\/NOK: This is a daily reference rate/)
  assert.equal((await m.fx.run({ topic: 'other', items: [] })).status, 'invalid_input'); assert.equal((await asked()).status, 'cannot_determine')
})
test('fx: a question sent with the field is not ignored', async () => {
  const { direct, fx } = await fresh(), go = query => direct({ currency: 'SEK', query })
  for (const q of ['What is the current USD to SEK mid-market rate?', 'How many Swedish kronor does one US dollar buy right now?', '  ']) assert.equal(go(q)?.items[0].to, 'SEK', q)
  for (const q of ['USD/SEK on 3 March 2020?', 'Is USD/SEK above 11?', 'USD to SEK and EUR']) assert.equal(go(q), null, q)
  assert.equal((await fx.run(go('and on 3 March 2020?'))).status, 'cannot_determine')
  assert.equal(direct({ query: 'x' }), null)
})
test('fx: what a reader may not invent', async () => {
  const { fx, item } = await fresh(), f = i => ({ topic: 'currency', unable: [], items: [item(i)] }), q = 'EUR/SEK on 3 March 2020, was it 10.6?'
  assert.equal(fx.check(f({ from: 'EUR', to: 'SEK', time: 'date', date: '2020-03-03', claim: { figure: 10.6, compare: 'equal' } }), q), null)
  assert.match(fx.check(f({ to: 'NOK' }), q), /NOK/); assert.match(fx.check(f({ to: 'SEK', time: 'date', date: '2021-03-03' }), q), /2021/); assert.match(fx.check(f({ to: 'SEK', time: 'date', date: null }), q), /agree/)
  assert.match(fx.check(f({ to: 'SEK', claim: { figure: 11, compare: 'equal' } }), q), /11 is not/)
  assert.equal(fx.key(f({ to: 'SEK', to_code: 'SEK' })), fx.key(f({ from: 'krona', to: '$' }))); assert.notEqual(fx.key(f({ to: 'SEK' })), fx.key(f({ to: 'CAD' })))
})
// Two readers with their own reading of one question; gives the settled answer.
const both = async (q, a, b, more = {}) => {
  const m = await fresh(), reader = (name, items) => ({ name, read: async () => ({ topic: 'currency', unable: [], ...more, items: [items].flat().map(m.item) }) })
  const { fields } = await read(m.fx, q, [reader('one', a), reader('two', b)])
  return fields && m.fx.run(fields)
}
test('fx: two readings that differ only in form are one reading', async () => {
  const claim = { figure: 1.3, compare: 'equal' }, e = { from: 'EUR', to: 'USD' }, u = { from: 'USD', to: 'EUR' }, one = { amount: '1', value: 1 }
  for (const [q, a, b, status, said] of [
    ['How much is 1 EUR in USD?', { ...e, ...one }, e, 'answered', /^1 (euro|US dollar) buys/],
    ['Is 1 EUR 1.3 USD?', { ...e, ...one, claim, claim_on: 'amount' }, { ...e, claim }, 'answered', /^No, 1\.3 is 21% too high/],
    ['How many EUR buy one USD?', u, { ...e, ...one }, 'answered', /buys/], ['EUR rate?', { to: 'EUR' }, { from: 'EUR' }, 'answered', /buys/],
    ['USD/EUR on 5 January 2027?', { ...u, time: 'date', date: '2027-01-05' }, { ...e, time: 'future' }, 'cannot_determine', /not/], ['USD/EUR on 5 January 2027?', { ...u, time: 'future', date: '2027-01-05' }, { ...u, time: 'date', date: '2027-01-05' }, 'cannot_determine', /2027-01-05 has not come yet/],
    ['EUR/USD yesterday, 15 December?', { ...e, time: 'yesterday' }, { ...e, time: 'date', date: '12-15' }, 'answered', /bought/], ['EUR/USD today, 16 December 2026?', e, { ...e, time: 'date', date: '2026-12-16' }, 'answered', /live/],
    ['EUR/USD on the fifth of March 2020?', { ...e, time: 'date', date: '2020-03-05' }, { ...e, time: 'date', date: '2020-03-05' }, 'answered', /bought/],
    ['the euro and the Canadian dollar', [{ to: 'euro' }, { to: 'Canadian dollar' }], [{ to: 'CAD' }, { to: 'EUR' }], 'answered', /euros.*Canadian/], ['EUR/USD and USD/EUR', [e, u], e, 'answered', /^1 euro buys 1\.07 US dollars, and 1 US dollar buys 0\.934579 euros\. This/],
    ['How many kr per dollar?', { from: 'dollar', to: 'kr' }, { from: 'kr', to: 'dollar' }, 'cannot_determine', /several currencies/], ['1ドルは何円', { from: 'ドル', from_code: 'USD', to: '円', to_code: 'JPY' }, { from: 'USD', to: 'JPY', ...one }, 'answered', /Japanese yen/]
  ]) { const r = await both(q, a, b); assert.equal(r?.status, status, q); assert.match(r.answer, said, q) }
  const m = await fresh(); assert.equal(m.fx.key({ topic: 'other', items: [] }), m.fx.key({ topic: 'currency', items: [m.item({ to: 'BTC' })] }))
})
test('fx: two readings that mean different things are still no reading', async () => {
  const claim = { figure: 1.3, compare: 'equal' }, e = { from: 'EUR', to: 'USD' }, u = { from: 'USD', to: 'EUR' }, five = { amount: '5', value: 5 }
  for (const [q, a, b] of [['Is EUR to USD 1.3?', { ...e, claim }, { ...u, claim }], ['Is EUR to USD 1.3?', { ...e, claim }, e], ['Is EUR to USD 1.3?', { ...e, claim }, { ...e, claim: { figure: 1.3, compare: 'above' } }], ['5 EUR USD', { ...e, ...five }, { ...u, ...five }], ['5 EUR USD', { ...e, ...five }, e], ['EUR or CAD in USD', e, { from: 'CAD', to: 'USD' }], ['EUR USD on 3 and 4 March 2020', { ...e, time: 'date', date: '2020-03-03' }, { ...e, time: 'date', date: '2020-03-04' }], ['kr to USD', { from: 'kr', from_code: 'SEK', to: 'USD' }, { from: 'kr', to: 'USD' }]]) assert.equal(await both(q, a, b), null, q)
  const { fx, item } = await fresh(), f = i => ({ topic: 'currency', unable: [], items: [item(i)] })
  assert.match(fx.check(f({ to: 'EUR', time: 'date', date: '2020-05-01' }), 'EUR in May 2020'), /not in the question/); assert.match(fx.check(f({ to: 'SEK' }), 'how many kr per dollar'), /SEK/)
})
test('fx: without any market feed every rate is a daily one and says so', async () => {
  const m = await fresh(), feeds = { ...m.FEEDS }, stub = globalThis.fetch; let calls = 0
  for (const k of Object.keys(m.FEEDS)) delete m.FEEDS[k]
  assert.ok(Object.keys(feeds).length > 0)
  globalThis.fetch = (url, init) => { if (init?.method === 'POST') calls++; return stub(url, init) }
  for (const [currency, rate] of [['EUR', 0.9345], ['SEK', 10.52], ['CAD', 1.43], ['EUR/SEK', 10.52], ['XAF', 655.957 * 0.9345]]) {
    const r = await send({ currency }, m); near(r.rate, rate); assert.equal(r.rate_type, 'daily reference rate'); assert.match(r.answer, /daily reference rate dated 2026-12-16, not a live quote/); assert.doesNotMatch(r.answer + r.source, /Chainlink|feed/i)
  }
  const claimed = await m.fx.run({ topic: 'currency', unable: [], items: [m.item({ from: 'EUR', to: 'USD', claim: { figure: 1.3, compare: 'equal' } })] }); assert.match(claimed.answer, /^No, 1\.3 is 21% too high: .*daily reference rate/)
  const past = await m.fx.run({ topic: 'currency', unable: [], items: [m.item({ to: 'EUR', time: 'date', date: '2020-03-06' })] }); assert.equal(past.rate, 0.88215)
  const sum = await m.specOf('convert', 'conversions').run({ topic: 'currency', unable: [], items: [m.item({ from: 'USD', to: 'SEK', amount: '100', value: 100 })] }); assert.deepEqual([sum.converted_amount, sum.rate_type], [1052, 'daily reference rate'])
  assert.equal(calls, 0)
})
test('fx: one node cannot make up a figure; two must agree on the same round', async () => {
  const t = WED / 1000 - 60, [a, b, c, d] = ['polygon.drpc.org', 'polygon.gateway.tenderly.co', 'nodes.sequence.app', 'rpc-mainnet.matic.quiknode.pro'], eur = () => send({ currency: 'EUR' })
  world.nodes = { [a]: [9, 1.1, t + 30], [b]: [8, 1.07, t], [c]: [8, 1.07, t], [d]: [8, 1.07, t] }
  let r = await eur(); near(r.rate, 1 / 1.07); assert.match(r.source, /Chainlink/)
  for (const nodes of [{ [a]: [9, 1.1, t + 30] }, { [a]: [9, 1.1, t + 30], [b]: [8, 1.07, t] }, { [a]: [8, 1.1, t], [b]: [8, 1.07, t] }, { [a]: [8, 1.07, t + 1], [b]: [8, 1.07, t] }, { [b]: [8, 1.07, t] }]) {
    world.nodes = nodes; r = await eur()
    assert.deepEqual([r.rate, r.rate_type], [0.9345, 'daily reference rate']); assert.match(r.answer, /daily reference rate dated 2026-12-16, not a live quote/); assert.doesNotMatch(r.source, /Chainlink/)
  }
  world.nodes = { [a]: [9, 1.071, t + 30], [b]: [8, 1.07, t], [d]: [8, 1.07, t] }; near((await eur()).rate, 1 / 1.07)
})
test('fx: impossible rows from a source are not used', async () => {
  world.feedsUp = false
  world.market.eur = 0.9345; world.marketDate = '2027-06-01'; assert.equal((await send({ currency: 'EUR' })).rate, 0.9355)
  world.marketDate = '2026-12-16'; world.market.nok = '9'; assert.equal((await send({ currency: 'NOK' })).rate, 9.97)
  world.past.ECB.EUR = 0; assert.equal((await asked({ to: 'EUR', time: 'date', date: '2020-03-06' })).rate, 0.889)
  world.past.blend.EUR = 0; assert.equal((await asked({ to: 'EUR', time: 'date', date: '2020-03-06' })).status, 'cannot_determine')
})
test('fx: a pegged rate is not checked by its own source', async () => {
  world.feedsUp = world.banksUp = false
  const r = await send({ currency: 'XAF' }); assert.match(r.answer, /No second source/); assert.doesNotMatch(r.source, /checked against/)
})
test('fx: long texts are refused or read in a moment', async () => {
  const m = await fresh(), N = 59000, quick = f => { const t = performance.now(), x = f(); assert.ok(performance.now() - t < 1500, `${Math.round(performance.now() - t)} ms`); return x }
  for (const s of ['1'.repeat(N), 'EUR' + ' '.repeat(N) + 'x', '-'.repeat(N), '万'.repeat(N), '1,'.repeat(N / 2), 'a'.repeat(301)]) {
    const f = quick(() => m.direct({ currency: s })); assert.equal((await m.fx.run(f)).status, 'invalid_input')
    quick(() => m.direct({ currency: 'EUR', query: s })); quick(() => m.amounts(s))
  }
  quick(() => m.amounts('5' + ' mil'.repeat(70))); assert.equal(m.amounts('5' + ' mil'.repeat(70)).unit.startsWith('mil'), true)
  const f = { topic: 'currency', unable: [], items: [m.item({ to: 'EUR', amount: '7', value: 7, claim: { figure: 3, compare: 'equal' } })] }
  for (const s of ['1', '1,', '1 ', '1 234 ', '万', '3万 ', '一 ', 'k', ' ', '-', '1.5e1', 'EUR ', 'dollar', '٣', '½', '$', 'one ', 'to ', 'hundert', 'zwei', 'cents ', '80 cents ', 'million ', 'dollar and ']) for (const end of ['', '\n', 'x 7 EUR']) quick(() => m.fx.check(f, s.repeat(Math.floor(N / s.length)) + end))
  quick(() => m.fx.check({ ...f, items: Array(200).fill(f.items[0]) }, '1 '.repeat(N / 2)))
})
test('fx: a figure in cents is judged in the main unit, however it was read', async () => {
  const claim = (figure, compare = 'below') => ({ figure, compare }), e = { from: 'euro', to: 'US cents', to_code: 'USD' }
  for (const q of ['Is one euro worth less than 80 US cents?', 'is one euro less than eighty US cents', 'Ist ein euro weniger wert als 80 US cents?']) {
    const text = q.match(/(80|eighty) US cents/)[0], r = await both(q, { ...e, claim: claim(80), claim_text: text }, { ...e, to: 'USD', claim: claim(0.8), claim_text: text })
    assert.match(r?.answer ?? '', /^No, it is not below 0\.8: 1 euro buys 1\.07 US dollars.*read as 0\.80 US dollars/, q)
  }
  const { fx, item } = await fresh(), q = 'Is one euro worth less than 80 US cents?', check = i => fx.check({ topic: 'currency', unable: [], items: [item({ from: 'euro', to: 'USD', ...i })] }, q)
  assert.match(check({ claim: claim(80) }), /80 is not/); assert.match(check({ claim: claim(80), claim_text: '80' }), /80 is not/); assert.match(check({ claim: claim(8), claim_text: '80 US cents' }), /8 is not/); assert.equal(check({ claim: claim(0.8) }), null)
  assert.match((await asked({ from: 'dollar', to: 'öre', to_code: 'SEK', claim: claim(1050, 'equal'), claim_text: '1050 öre' })).answer, /^Yes, 10\.5 is right.*In öre: 1,052\.63/)
  assert.match((await asked({ from: 'cent', from_code: 'USD', to: 'yen', claim: claim(1.62, 'equal'), claim_text: '1.62 yen' })).answer, /^Yes, 1\.62 is right to within 1%: 0\.01 US dollars is 1\.619/)
  assert.match((await asked({ from: 'cent', from_code: 'USD', to: 'yen' })).answer, /1 cent is 0\.01 US dollars, so it buys 1\.619 Japanese yen/)
})
test('fx: a claim in number words of another language', async () => {
  for (const [q, text, figure] of [['Is een dollar twee euro waard?', 'twee euro', 2], ['Ist ein Dollar zwei Euro wert?', 'zwei Euro', 2], ['Un dollar vaut-il deux euros ?', 'deux euros', 2], ['¿Vale un dollar dos euros?', 'dos euros', 2], ['O dollar vale dois euros?', 'dois euros', 2], ['Un dollar vale due euro?', 'due euro', 2], ['Är en dollar två euro?', 'två euro', 2], ['Er en dollar to euro?', 'to euro', 2], ['Czy dollar to dwa euro?', 'dwa euro', 2], ['Стоит ли dollar два евро, euro?', 'два евро', 2], ['Onko dollar kaksi euro?', 'kaksi euro', 2], ['Is a dollar one point two five euros?', 'one point two five euros', 1.25]]) {
    const i = { from: 'dollar', to: 'euro', claim: { figure, compare: 'equal' }, claim_text: text }, r = await both(q, i, { ...i, claim_text: null })
    assert.match(r?.answer ?? '', new RegExp(`^No, ${figure} is `), q)
  }
  const { fx, item } = await fresh(); assert.match(fx.check({ topic: 'currency', unable: [], items: [item({ from: 'dollar', to: 'euro', claim: { figure: 2, compare: 'equal' } })] }, 'What is the dollar to euro rate?'), /2 is not/)
})
test('fx: only the dollar is named', async () => {
  for (const i of [{ to: 'dollar' }, { from: 'USD' }, { from: 'dollar', to: 'the other one we talked about' }]) { const r = await asked(i); assert.equal(r.status, 'cannot_determine'); assert.match(r.missing.join(), /currency/); assert.doesNotMatch(r.answer, /One US dollar is one/) }
  assert.deepEqual((await send({ currency: 'USD' })).missing, ['the other currency'])
  assert.equal((await both('the dollar against the other one', { from: 'dollar', to: 'the other one' }, { to: 'dollar' })).status, 'cannot_determine')
  assert.match((await fresh()).fx.guide, /a log line, a ticket, a table, a note/)
})
test('fx: a live rate near the stated figure says so, with the step of its feed', async () => {
  world.feeds.SEK = [0.095, 55 * 60]
  const is = async (from, to, figure, compare = 'above') => (await asked({ from, to, claim: { figure, compare } })).answer
  assert.match(await is('USD', 'SEK', 10.51), /^Yes, it is above 10\.51: .*live mid-market rate.*within 0\.3% of 10\.51, less than the feed's own step, so the rate this minute could fall on the other side/)
  assert.match(await is('USD', 'SEK', 10.55), /^No, it is not above 10\.55: .*other side/); assert.doesNotMatch(await is('USD', 'SEK', 10.45), /other side/)
  assert.match(await is('EUR', 'SEK', 11.23), /within 0\.31% of 11\.23/); assert.doesNotMatch(await is('EUR', 'USD', 1.069), /other side/); assert.match(await is('EUR', 'USD', 1.06995), /within 0\.01%/)
})
test('fx: no text of 60,000 characters holds up the service', async () => {
  const m = await fresh(), one = m.item({ from: 'dollar', to: 'EUR', amount: '7.7', value: 7.7, claim: { figure: 3, compare: 'equal' }, claim_text: '3' }), f = more => ({ topic: 'currency', unable: [], items: Array(10).fill({ ...one, ...more }) })
  // The best of three runs, with room for a busy machine; on its own each takes well under 100 ms.
  const quick = (what, go) => { const best = Math.min(...[1, 2, 3].map(() => { const t = performance.now(); go(); return performance.now() - t })); assert.ok(best < 200, `${what}: ${Math.round(best)} ms`) }
  for (const s of ['\ufdfa', '\ufdfa ', '\u3316', '1', '12 ', '1,', '1 234 ', '.', '-', '0x1 ', '\u0663 ', '1\u00bd ', '\u4e07', 'one dollar ', 'to ', 'hundert', 'twenty-', '80 cents ']) {
    const q = s.repeat(Math.floor(59970 / s.length)) + ' dollar EUR 7.7 3', name = JSON.stringify(s)
    quick(`check ${name}`, () => m.fx.check(f(), q)); quick(`key ${name}`, () => m.fx.key(f({ to: q, amount: q, claim_text: q }))); quick(`direct ${name}`, () => { m.direct({ currency: q }); m.direct({ currency: 'EUR', query: q }); m.direct({ currency: 'EUR', query: q.slice(0, 300) }) })
  }
  const table = 'x '.repeat(20000), ask = 'convert 7.7 dollar to EUR, is it 3?'
  assert.equal(m.fx.check(f(), ask + table), null); assert.equal(m.fx.check(f(), table + ask), null)
})
