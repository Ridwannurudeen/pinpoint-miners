import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'

// Canned sources behind `fetch`. Rows are [exchange, quote, price, minutes old, volume].
const ASSETS = [
  ['1', 'BTC', 'Bitcoin', 'bitcoin', 1], ['2', 'ETH', 'Ethereum', 'ethereum', 2], ['3', 'USDT', 'Tether', 'tether', 3], ['4', 'SOL', 'Solana', 'solana', 5], ['5', 'SHIB', 'Shiba Inu', 'shiba-inu', 20],
  ['6', 'POL', 'Proof Of Liquidity', 'proof-of-liquidity', 1668], ['7', 'LUNA', 'Terra', 'terra', 200], ['8', 'LUNC', 'Terra Classic', 'terra-luna', 90], ['9', 'WBTC', 'Wrapped Bitcoin', 'wrapped-bitcoin', 15],
  ['10', 'STETH', 'Lido Staked ETH', 'steth', 8], ['11', 'SOL', 'Sola Token', 'sola-token', 4000], ['12', 'LIT', 'Lition', 'lition', 8691], ['13', 'BCHSV', 'Bitcoin SV', 'bitcoin-cash-sv', 81], ['14', 'DUO', 'Duo One', 'duo-one', 300], ['15', 'DUO', 'Duo Two', 'duo-two', 400],
  ['16', 'HALT', 'Halted Coin', 'halted', 150], ['17', 'S', 'Sonic (prev. FTM)', 'sonic', 100], ['18', 'SONIC', 'Sonic', 'sonic-coin', 9007], ['19', 'XLM', 'Stellar', 'stellar', 25], ['20', 'XRP', 'XRP', 'ripple', 4], ['21', 'HYPER', 'Hyperlane', 'hyperlane', 500], ['22', 'BEAM', 'Beam', 'beam', 600], ['23', 'APX', 'ApolloX', 'apollox', 700], ['24', '币安人生', '币安人生', 'binancelife', 150], ['26', 'PEPE', 'PEPE', 'pepe', 30], ['27', 'WIDE', 'WIDE', 'wide', 900], ['28', 'ONE', 'Harmony', 'harmony', 450], ['29', 'NEAR', 'NEAR Protocol', 'near', 40], ['25', '比特币', '比特币', 'junk', 7000]
].map(([id, symbol, name, nameid, rank]) => ({ id, symbol, name, nameid, rank }))
const start = () => ({
  1: [['Binance', 'USDT', 100100, 5, 1e9], ['Coinbase', 'USD', 100050, 6, 5e8], ['Kraken', 'USD', 99950, 6, 2e8], ['Poloniex', 'USDT', 90000, 5, 1e9], ['Tiny Exchange', 'USD', 5, 5, 1e9], ['Binance', 'EUR', 90000, 5, 1e9]],
  2: [['Binance', 'USDT', 4004, 5, 1e9], ['Coinbase', 'USD', 4000, 6, 5e8]], 4: [['Binance', 'USDT', 200.2, 5, 1e8]], 5: [['Binance', 'USDT', 0.00001001, 5, 1e7], ['Coinbase', 'USD', 0.00001, 5, 1e7]],
  8: [['Binance', 'USDT', 0.0001, 5, 1e6], ['Gate', 'USDT', 0.0001005, 5, 1e6], ['Bybit', 'USDT', 0.0999, 5, 1e6]], 9: [['Coinbase', 'USD', 99900, 5, 1e7]], 10: [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 3994, 5, 1e6]],
  11: [['Gate', 'USDT', 0.5, 5, 1e5]], 12: [['Gate', 'USDT', 0.01, 5, 1e5]], 13: [['Gate', 'USDT', 40, 5, 1e5], ['Bitfinex', 'USD', 40.1, 5, 1e5]], 16: [['Gate', 'USDT', 3, 300, 1e6], ['Binance', 'USDT', 3, 400, 1e6]], 19: [['Gate', 'USD', 0.2, 5, 1e5]], 20: [['Gate', 'USD', 2, 5, 1e5]], 26: [['Gate', 'USD', 0.1, 5, 1e5], ['Binance', 'USD', 0.1, 5, 1e5]], 27: [['Gate', 'USD', 0.1, 5, 1e5], ['Binance', 'USD', 0.1, 5, 1e5]], 21: [['Gate', 'USD', 0.1, 5, 1e5]], 22: [['Gate', 'USD', 0.01, 5, 1e5]], 23: [['Gate', 'USD', 1, 5, 1e5]], 24: [['Gate', 'USD', 0.3, 5, 1e5], ['Binance', 'USD', 0.3, 5, 1e5]], 25: [['Gate', 'USD', 0.001, 5, 1e5], ['Binance', 'USD', 0.001, 5, 1e5]], 17: [['Gate', 'USDT', 0.5, 5, 1e5], ['Binance', 'USDT', 0.501, 5, 1e5]]
})
const FEED = { '0xc907E116054Ad103354f2D350FD2514433D57F6f': 100020, '0xF9680D99D6C9589e2a93a78A04A279e509205945': 4001, '0x0A6513e40db6EB1b165753AD52E80663aeA50545': 0.999, '0xfE4A8cc5b5B2366C1B58Bea3858e81843581b2F7': 1, '0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323': 200, '0x081195B56674bb87b2B92F6D58F7c5f449aCE19d': 0.5, '0xDE31F8bFBD8c84b5360CFACCa3539B938dd78ae6': 100000, '0x569dCA98c58d7A89cEE87801805A8EaAf2C72B5b': 2.6 }
let broken, rows, live, down, feedAge, feeds, listing
const word = n => BigInt(n).toString(16).padStart(64, '0'), realFetch = globalThis.fetch, realNow = Date.now
globalThis.fetch = async (url, { body } = {}) => {
  const u = new URL(url), sent = body && JSON.parse(body)
  if (down.has(u.host) || (sent?.method && down.has('chain'))) return new Response('', { status: 500 })
  if (broken.has(u.host)) return Response.json(broken.get(u.host))
  if (u.pathname.endsWith('/assets/')) return listing ? Response.json({ data: ASSETS }) : new Response('', { status: 500 })
  if (u.host === 'api.coinlore.net') return Response.json({ data: (rows[u.searchParams.get('id')] ?? []).map(([name, quote, price, age, volume]) => ({ name, base: 'X', quote, price: String(price), price_usd: String(price), volume_usd: volume, time: new Date(Date.now() - age * 60000).toISOString() })) })
  if (u.host === 'api.hyperliquid.xyz') return Response.json([{ universe: Object.keys(live).map(name => ({ name })) }, Object.values(live).map(p => ({ oraclePx: String(p) }))])
  const at = Math.floor(Date.now() / 1000) - feedAge
  return Response.json({ result: `0x${word(1)}${word(Math.round(feeds[sent.params[0].to] * 1e8))}${word(at)}${word(at)}${word(1)}` })
}
// Each test starts an hour later, so that nothing remembered from the one before is still used.
let shift = 0
Date.now = () => realNow() + shift
beforeEach(() => { shift += 3600000; broken = new Map(); rows = start(); live = { XLM: 0.2, XRP: 2, HYPER: 0.1, BEAM: 0.01, APX: 1, BTC: 100000, ETH: 4000, SOL: 200.1, kSHIB: 0.01, POL: 0.5, LUNC: 0.0001, LIT: 2.61, S: 0.5 }; down = new Set(); feedAge = 60; feeds = { ...FEED }; listing = true })
after(() => { globalThis.fetch = realFetch; Date.now = realNow })

const { price, direct, fields, identify, index } = await import('../src/price.mjs')
const of = symbol => price.run(direct({ symbol }))
const put = (name, more = {}) => price.run({ topic: 'current_price', assets: [{ name, amount: null, claim: null, ...more }], money: null, more: false })

test('without the list of assets the large ones can still be priced', async () => {
  listing = false
  const r = await of('Bitcoin')
  assert.deepEqual([r.status, r.price_usd, r.symbol, r.venues.length], ['answered', 100010, 'BTC', 2])
  const r2 = await of('Shiba Inu'); assert.equal(r2.status, 'cannot_determine'); assert.match(r2.answer, /list of cryptocurrencies could not be read/)
})

test('ticker, name and pair give one price, from venues that are listed', async () => {
  for (const s of ['BTC', 'btc', '$BTC', 'Bitcoin', 'BTC/USD', 'btc-usdt', 'BTCUSDT', 'Bitcoin (BTC)', 'BTC (Bitcoin)', 'XBT/USD']) { const r = await of(s); assert.deepEqual([r.status, r.price_usd, r.symbol, r.name], ['answered', 100010, 'BTC', 'Bitcoin'], s) }
  const r = await of('BTC')
  assert.deepEqual(r.venues.map(v => v.venue), ['Hyperliquid oracle', 'Chainlink on Polygon', 'Binance', 'Coinbase', 'Kraken'])
  assert.deepEqual(r.venues.find(v => v.venue === 'Binance').usd, 99999.9)
  assert.ok(r.venues.every(v => v.pair && Date.parse(v.time)) && r.spread_percent < 0.2)
  assert.match(r.answer, /^100010 US dollars is the current price of Bitcoin \(BTC\), from 5 venues.*USDT pairs were converted at 0\.9990 US dollars/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'price_usd'); assert.match(r.source, /CoinLore/)
})

test('the price stands in the answer digit for digit as in its field', async () => {
  for (const name of ['BTC', 'ETH', 'SHIB']) { const r = await of(name), said = r.answer.split(' ')[0]; assert.equal(Number(said), r.price_usd); assert.match(said, /^[\d.]+$/); assert.doesNotMatch(r.answer, /\$/); assert.ok(r.venues.every(v => v.usd > 0 && !('price' in v))) }
})
test('thousands of a small coin are taken apart', async () => { const r = await of('SHIB'); assert.ok(Math.abs(r.price_usd / 0.00001 - 1) < 0.001); assert.match(r.answer, /^0\.0000099999\d+ US dollars /) })

test('any one source may be missing', async () => {
  for (const [host, n] of [['api.coinlore.net', 2], ['api.hyperliquid.xyz', 4], ['chain', 4]]) { shift += 3600000; down = new Set([host]); const r = await of('BTC'); assert.equal(r.status, 'answered', host); assert.ok(Math.abs(r.price_usd / 100000 - 1) < 0.002, host); assert.equal(r.venues.length, n, host) }
  shift += 3600000; down = new Set(['api.coinlore.net', 'api.hyperliquid.xyz', 'chain'])
  await assert.rejects(of('BTC'), /HTTP 500/)
})

test('an old price does not count', async () => {
  let r = await of('HALT'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /more than 30 minutes old/); assert.equal('price_usd' in r, false)
  feedAge = 4000; r = await of('BTC'); assert.equal(r.venues.some(v => v.venue.startsWith('Chainlink')), false)
})

test('one venue is not enough, and venues that differ give no price', async () => {
  rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Tiny Exchange', 'USD', 3990, 5, 1e6]]
  let r = await of('STETH'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /Only one venue \(Gate\)/)
  shift += 3600000; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 4100, 5, 1e6]]
  r = await of('STETH'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /do not agree.*2\.8% apart/); assert.equal('price_usd' in r, false)
})

test('if one venue differs from two or more that agree, theirs is the price and it is named', async () => {
  // Of the exchanges the service lists.
  rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 4100, 5, 1e6], ['Bitget', 'USD', 3994, 5, 1e5]]
  let r = await of('STETH'); assert.equal(r.status, 'answered'); assert.ok(Math.abs(r.price_usd - 3990) < 10); assert.deepEqual(r.venues.map(v => v.venue), ['Gate', 'Bitget']); assert.equal(r.left_out.venue, 'Bybit'); assert.match(r.answer, /from 2 venues that agree.*Bybit differs.*was left out/); assert.ok(r.spread_percent <= 2)
  // With only two of those, a third one is asked.
  shift += 3600000; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 4090, 5, 1e6], ['Paribu', 'TRY', 4080, 5, 1e5]]
  r = await of('STETH'); assert.deepEqual(r.venues.map(v => v.venue), ['Bybit', 'Paribu']); assert.equal(r.left_out.venue, 'Gate')
  // It is not used where two agree without it, and does not make up for a missing second one.
  shift += 3600000; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 3995, 5, 1e6], ['Paribu', 'TRY', 5000, 5, 1e5]]
  r = await of('STETH'); assert.deepEqual([r.venues.length, r.left_out], [2, undefined])
  shift += 3600000; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Paribu', 'TRY', 3990, 5, 1e5]]; assert.equal((await of('STETH')).status, 'cannot_determine')
  // Refused: the third is old, thin, between the two so that either may be wrong, or agrees with neither.
  for (const third of [['Paribu', 'TRY', 4100, 45, 1e5], ['Paribu', 'TRY', 4100, 5, 900], ['Paribu', 'TRY', 4045, 5, 1e5], ['Paribu', 'TRY', 4300, 5, 1e5], ['HTX', 'USDT', 4100, 5, 1e6]]) { shift += 3600000; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 4100, 5, 1e6], third]; r = await of('STETH'); assert.equal(r.status, 'cannot_determine', third.join(' ')); assert.match(r.answer, /do not agree/) }
  // Exchange rows are minutes old: together they do not outvote the one price of this moment.
  shift += 3600000; live.STETH = 4100; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 3994, 5, 1e6]]
  assert.equal((await of('STETH')).status, 'cannot_determine')
  // A stated price is judged by the venues that agree.
  shift += 3600000; delete live.STETH; rows[10] = [['Gate', 'USDT', 3990, 5, 1e6], ['Bybit', 'USDT', 4100, 5, 1e6], ['Bitget', 'USD', 3994, 5, 1e5]]
  assert.match((await put('STETH', { claim: { figure: 4050, compare: 'above' } })).answer, /^No/)
})

test('after a sudden move two live sources that agree decide', async () => {
  live.BTC = 95000; feeds['0xc907E116054Ad103354f2D350FD2514433D57F6f'] = 95100
  let r = await of('BTC'); assert.deepEqual([r.price_usd, r.venues.length], [95050, 2])
  shift += 3600000; live.BTC = 70000; r = await of('BTC'); assert.equal(r.status, 'cannot_determine')
})

test('renamed tickers, and the two sides of a shared one', async () => {
  let r = await of('MATIC'); assert.deepEqual([r.price_usd, r.symbol, r.name], [0.5, 'POL', 'Polygon']); assert.match(r.answer, /MATIC was renamed POL/)
  r = await of('Bitcoin SV'); assert.deepEqual([r.symbol, r.status], ['BSV', 'answered'])
  for (const [s, words] of [['LUNA', /Terra Classic/], ['DUO', /Duo One.*Duo Two/], ['Bitcoin (ETH)', /different assets/], ['NOSUCH', /not a cryptocurrency/]]) { r = await of(s); assert.equal(r.status, 'cannot_determine', s); assert.match(r.answer, words) }
  assert.equal((await of('Terra Classic')).symbol, 'LUNC'); assert.equal((await of('Sonic (S)')).symbol, 'S'); assert.equal((await of('EUR')).status, 'invalid_input')
  assert.equal((await of('LUNC')).venues.some(v => v.venue === 'Bybit'), false)
})

test('a small coin never gets the price of a large one with its ticker', async () => {
  for (const s of ['Sola Token', 'Lition', 'Proof of Liquidity']) assert.equal((await of(s)).status, 'cannot_determine', s)
  assert.equal((await of('Lighter')).price_usd, 2.61)
})

test('wrapped and staked tokens have their own price', async () => {
  assert.equal((await of('stETH')).price_usd, 3988.008); assert.equal((await of('WBTC')).name, 'Wrapped Bitcoin')
})

test('a stated price gets a yes or a no', async () => {
  const say = async (figure, compare, more) => (await put('BTC', { claim: { figure, compare }, ...more })).answer
  assert.match(await say(90000, 'above'), /^Yes, it is above 90000: 100010 US dollars/); assert.match(await say(120000, 'above'), /^No, it is not above 120000: /)
  assert.match(await say(100500, 'equal'), /^Yes, 100500 is right to within 1%.*counts as right if it is within 1%/); assert.match(await say(110000, 'equal'), /^No, 110000 is 10% too high/)
  assert.match(await say(40000, 'above', { amount: 0.5 }), /^Yes, it is above 40000: 0\.5 BTC is worth 50005 US dollars now/)
})

test('amounts, several assets and other currencies', async () => {
  let r = await put('ETH', { amount: 2.5 }); assert.deepEqual([r.price_usd, r.value_usd, r.amount], [4000.5, 10001.25, 2.5])
  assert.equal((await put('ETH', { amount: -1 })).status, 'invalid_input')
  r = await of('BTC, ETH, NOSUCH'); assert.equal(r.price_usd, 100010); assert.equal(r.prices.length, 2); assert.match(r.answer, /^Current prices: Bitcoin \(BTC\) 100010 US dollars, Ethereum \(ETH\) 4000\.5 US dollars\..*"NOSUCH" is not/)
  assert.match((await of('SOL/EUR')).answer, /in US dollars, not EUR/)
  r = await price.run({ topic: 'current_price', assets: [{ name: 'BTC', amount: null, claim: null }], money: 'euros', more: true }); assert.match(r.answer, /^100010 US dollars.*not euros\..*outside this service/)
})

test('what is not a current price is refused', async () => {
  assert.equal((await price.run({ topic: 'other', assets: [], money: null, more: false })).status, 'invalid_input')
  assert.equal((await price.run({ topic: 'current_price', assets: [], money: null, more: false })).status, 'cannot_determine')
  assert.equal(direct({}), null); assert.match((await price.run(direct({ symbol: 'BTC', query: 'Is it above 5?' }))).answer, /Only the symbol was used/)
})

test('what the readers report must be in the question', () => {
  const f = (name, amount = null, claim = null, money = null) => ({ topic: 'current_price', assets: [{ name, amount, claim }], money, more: false }), q = 'Is 0.5 Ethereum (ETH) worth more than 1,500 dollars?'
  assert.equal(price.check(f('Ethereum (ETH)', 0.5, { figure: 1500, compare: 'above' }), q), null)
  assert.ok(price.check(f('Solana'), q)); assert.ok(price.check(f('ETH', 0.7), q)); assert.ok(price.check(f('ETH', 0.5, { figure: 1600, compare: 'above' }), q)); assert.ok(price.check(f('ETH', null, null, 'EUR'), q))
  assert.equal(price.key(f('Ethereum (ETH)')), price.key(f('eth')))
})

test('a long or crafted name is refused at once', async () => {
  for (const symbol of ['a'.repeat(59000), ' '.repeat(59000) + 'x', `a${' '.repeat(3000)}b`, 'a' + ' ('.repeat(1500), 'a' + ' /'.repeat(29000), ', '.repeat(29000) + 'x', 'a' + ' '.repeat(290) + 'b', 'a' + ' ('.repeat(145), 'a' + '[ '.repeat(145)]) {
    const begun = realNow(), r = await of(symbol); assert.notEqual(r.status, 'answered'); assert.ok(r.answer.length < 1000); assert.ok(realNow() - begun < 1000, `${symbol.slice(0, 5)} ${realNow() - begun} ms`)
  }
  const name = 'a' + ' ('.repeat(20000), begun = realNow(); assert.ok(price.check({ topic: 'current_price', assets: [{ name, amount: null, claim: null }], money: null, more: false }, name)); assert.ok(realNow() - begun < 1000)
})

test('a source that answers with nonsense counts as down', async () => {
  for (const host of ['api.coinlore.net', 'api.hyperliquid.xyz']) for (const reply of [null, {}, [], 'x', { data: {} }, [{ universe: 5 }, 5]]) { shift += 3600000; broken = new Map([[host, reply]]); const r = await of('BTC'); assert.equal(r.status, 'answered', JSON.stringify(reply)) }
})

test('a price without a usable time does not count', async () => {
  const usual = Date.prototype.toISOString
  rows[10] = [['Gate', 'USDT', 3990, NaN, 1e6], ['Bybit', 'USDT', 3994, -600, 1e6]]
  Date.prototype.toISOString = function () { return isNaN(this) ? 'never' : usual.call(this) }
  try { assert.equal((await of('STETH')).status, 'cannot_determine') } finally { Date.prototype.toISOString = usual }
})

test('nothing costs nothing', async () => { assert.match((await put('ETH', { amount: 0 })).answer, /worth 0 US dollars now/) })

test('a name in another script counts only if the sources confirm what it stands for', async () => {
  for (const [name, known, symbol] of [['ビットコイン', 'Bitcoin (BTC)', 'BTC'], ['以太坊', 'Ethereum (ETH)', 'ETH'], ['리플', 'XRP (XRP)', 'XRP'], ['Биткоин', 'Bitcoin (BTC)', 'BTC'], ['بيتكوين', 'Bitcoin (BTC)', 'BTC'], ['ビットコイン/USD', 'Bitcoin (BTC)', 'BTC'], ['币安人生', null, '币安人生'], ['比特币', 'Bitcoin (BTC)', 'BTC']]) {
    const r = await put(name, { known }); assert.deepEqual([r.status, r.symbol], ['answered', symbol], name); if (known) assert.ok(r.answer.includes(`"${name}" was read as`))
  }
  for (const [name, known] of [['ビットコイン', null], ['ビットコイン', 'Bitcoin'], ['ビットコイン', 'Bitcoin (ETH)'], ['ルナ', 'Terra (LUNA)'], ['ビーム', 'Beam (BEAM)'], ['デュオ', 'Duo One (DUO)'], ['ナニカ', 'No Such Coin (NSC)'], ['币安人生', 'Bitcoin (BTC)'], ['Foobarcoin', 'Bitcoin (BTC)']]) assert.equal((await put(name, { known })).status, 'cannot_determine', `${name} ${known}`)
  const f = known => ({ topic: 'current_price', assets: [{ name: 'ビットコイン', known, amount: null, claim: null }], money: null, more: false })
  assert.equal(price.check(f('Bitcoin (BTC)'), 'ビットコインの価格は?'), null); assert.equal(price.key(f('Bitcoin (BTC)')), price.key(f('BTC (BTC)'))); assert.notEqual(price.key(f('Bitcoin (BTC)')), price.key(f('Ethereum (ETH)')))
})

test('a network and its coin written together', async () => {
  for (const [name, symbol] of [['stellar lumens', 'XLM'], ['ripple xrp', 'XRP'], ['polygon pol', 'POL'], ['Bitcoin BTC', 'BTC'], ['stellar xlm lumens', 'XLM'], ['Wrapped Bitcoin WBTC', 'WBTC'], ['ethereum eth/usd', 'ETH']]) assert.equal((await of(name)).symbol, symbol, name)
  for (const name of ['terra luna', 'bitcoin ethereum', 'solana usdt', 'bitcoin gold', 'polygon eth']) assert.equal((await of(name)).status, 'cannot_determine', name)
})

test('no price is given for an asset that is only guessed at', async () => {
  assert.equal((await of('Pepe Coin (PEPE)')).symbol, 'PEPE')
  for (const name of ['Bitcoin Hyper (HYPER)', 'Bitcoin Wide (WIDE)', 'Beam (BEAM)', 'APXUSD', 'Terra', 'Foo (BTC)', 'DUO (Duo)']) assert.equal((await of(name)).status, 'cannot_determine', name)
  assert.equal((await of('BTC USD')).symbol, 'BTC'); assert.equal((await of('Terra (LUNA)')).answer.includes('stands for'), false)
})

test('no yes or no where the figure does not allow one', async () => {
  assert.match((await put('BTC', { claim: { figure: 100000, compare: 'above' } })).answer, /^Too close to call, as 100000 lies between/)
  const r = await price.run({ topic: 'current_price', assets: [{ name: 'BTC', known: null, amount: null, claim: { figure: 90000, compare: 'above' } }], money: 'euros', more: false })
  assert.match(r.answer, /^100010 US dollars.*not euros, so the stated figure was not checked/)
  assert.match((await put('BTC/EUR', { claim: { figure: 90000, compare: 'above' } })).answer, /^100010 US dollars/)
})

// One claim as the readers would report it, through the same steps as in reader.mjs.
const read = async (q, name, figure, compare = 'equal', more = {}) => {
  const f = { topic: 'current_price', assets: [{ name, known: null, amount: null, claim: { figure, compare } }], money: null, more: false, ...more }, fault = price.check(f, q)
  return fault ? { fault } : { key: price.key(f), answer: (await price.run(f)).answer }
}

test('a price stated in cents is judged in dollars, however it was read', async () => {
  rows[6] = []; live.POL = 0.12; feeds['0x081195B56674bb87b2B92F6D58F7c5f449aCE19d'] = 0.12
  for (const said of ['12 cents', '12 US cents', '12¢', '12 ct', '12 Cent', '12 centimes', '12 céntimos', '12 centavos', '12 centesimi', '12 центов', '12セント', 'twelve cents', '12.0 cents']) {
    const q = `Polygon at ${said}, right?`, [a, b] = [await read(q, 'Polygon', 12), await read(q, 'Polygon', 0.12)]
    assert.equal(a.fault ?? b.fault, undefined, said); assert.equal(a.key, b.key, said); assert.match(a.answer, /^Yes, 0\.12 is right to within 1%/, said); assert.match(b.answer, /^Yes, 0\.12 is right/, said)
  }
  assert.match((await read('Is POL above 9.5 cents?', 'POL', 9.5, 'above')).answer, /^Yes, it is above 0\.095: /); assert.match((await read('Is POL above 1 cent?', 'POL', 1, 'above')).answer, /^Yes, it is above 0\.01: /)
  assert.match((await read('Is POL below 12 dollars?', 'POL', 12, 'below')).answer, /^Yes, it is below 12: /)
  for (const [q, figure, dollars] of [['Is POL above six cents?', 6, 0.06], ['Is POL above six cents now?', 6, 0.06], ['Is POL above two cents, and rising?', 2, 0.02], ['Is POL above twenty-five cents today', 25, 0.25], ['Is POL above twenty five cents', 25, 0.25], ['Is POL above a cent?', 1, 0.01]]) for (const n of [figure, dollars]) assert.match((await read(q, 'POL', n, 'above')).answer ?? 'refused', dollars > 0.12 ? /^No, it is not above 0\.25: / : new RegExp(`^Yes, it is above ${dollars}: `), `${q} ${n}`)
  // The French hundreds are not cents.
  for (const q of ['Le BTC est-il au-dessus de cinq cents dollars ?', 'Le BTC est-il au-dessus de six cents dollars ?']) for (const n of [500, 600, 0.05, 0.06]) { const r = await read(q, 'BTC', n, 'above'); assert.ok(r.fault || /above (500|600): /.test(r.answer), `${q} ${n} ${r.answer}`) }
  assert.ok((await read('POL at 12 cents?', 'POL', 1200)).fault); assert.ok((await read('POL at 12 dollars?', 'POL', 0.12)).fault)
})

test('cents of another currency are not judged in dollars', async () => {
  for (const said of ['12 euro cents', '12 eurocents', '12 pence', '12 öre', '12 Rappen']) for (const figure of [12, 0.12]) assert.match((await read(`Is Polygon above ${said}?`, 'Polygon', figure, 'above')).answer, /^0\.5 US dollars .*so the stated figure was not checked/, said)
})

test('a figure written once in cents and once in dollars is taken only where it is clear', async () => {
  const q = 'Is POL at 12 cents and SOL above 12 dollars?', asset = (name, figure, compare) => ({ name, known: null, amount: null, claim: { figure, compare } }), f = (...assets) => ({ topic: 'current_price', assets, money: null, more: false })
  const right = f(asset('POL', 0.12, 'equal'), asset('SOL', 12, 'above')); assert.equal(price.check(right, q), null); assert.equal(right.assets[1].claim.figure, 12)
  assert.ok(price.check(f(asset('POL', 12, 'equal'), asset('SOL', 12, 'above')), q))
})

test('long questions full of numbers are checked quickly', () => {
  const q = `POL at 12 cents? ${'one 12,5 cents '.repeat(3800)}`, begun = realNow(); price.check({ topic: 'current_price', assets: [{ name: 'POL', known: null, amount: null, claim: { figure: 12, compare: 'equal' } }], money: null, more: false }, q)
  assert.ok(realNow() - begun < 1000, `${realNow() - begun} ms`)
})

test('bad rows from a source are skipped', async () => {
  const bad = [null, 5, 'x', {}, { id: '90', symbol: null, name: null, nameid: null, rank: 1 }, { id: '91', symbol: 'BTC', name: null, rank: 1 }, { id: '92', symbol: 7, name: 'Bitcoin', rank: 1 }, { id: '93', symbol: 'BTC', name: 'Bitcoin', rank: null }]
  shift += 7 * 3600000; ASSETS.unshift(...bad)
  try { await of('BTC'); await new Promise(r => setTimeout(r, 50)); const r = await of('BTC'); assert.deepEqual([r.status, r.name, r.venues.length], ['answered', 'Bitcoin', 5]) } finally { ASSETS.splice(0, bad.length) }
  shift += 3600000; broken = new Map([['api.hyperliquid.xyz', [{ universe: [null, 5, {}, { name: null }, { name: 'BTC' }, { name: 'ETH' }] }, [null, { oraclePx: '1' }, { oraclePx: '1' }, { oraclePx: '1' }, { oraclePx: '100000' }, null]]]])
  let r = await of('BTC'); assert.deepEqual([r.status, r.venues.length], ['answered', 5])
  shift += 3600000; broken = new Map([['api.coinlore.net', { data: [null, 5, {}, { name: null }, { name: 'Binance', quote: 'USD', price: '100000', volume_usd: 1e9, time: new Date(Date.now()).toISOString() }] }]])
  r = await of('BTC'); assert.deepEqual([r.status, r.venues.map(v => v.venue).includes('Binance')], ['answered', true])
})

// The tickers and one-word names in the sources' lists that are everyday words.
const EVERYDAY = 'one gas just near flow safe mask sun win hot id ip om link dot sand grass super dog cat move play game open core base time real people story deep magic band sign now me we us it in at any all the act form take most some more this map gold cash moon star fun rose cake hunt auction prompt drift power trust hero bear river virtual form mode'.split(' ')
const fault = (name, q) => price.check({ topic: 'current_price', assets: [{ name, known: null, amount: null, claim: null }], money: null, more: false }, q)

test('capitals for emphasis never make an ordinary word a ticker', () => {
  for (const w of EVERYDAY) for (const W of [w, w.toUpperCase(), w[0].toUpperCase() + w.slice(1)]) for (const q of [`What would ${W.toUpperCase()} of them cost me, the coin with the shiba dog?`, `The second largest coin by market value: is it ${W} yet, and what does it trade at?`, `I want just ${W} of the coins from Ripple, what is the price?`, `Bitcoin is ${W} right now, what is its price?`]) assert.ok(fault(W, q), `${W}: ${q}`)
  for (const [name, q] of [['ONE', 'What does just ONE of them cost, the coin Vitalik founded?'], ['ONE', 'What is just ONE token of Cardano worth?'], ['ONE', 'I only want ONE coin, the one with the dog. Price?'], ['ONE', 'What is the price of ONE bitcoin?'], ['ONE/USDT', 'What is the price of ONE USDT?'], ['ONEUSDT', 'What is the price of ONE USDT?'], ['ONE', 'How much is ONE?'], ['ONE', 'HOW MUCH IS ONE COIN OF THE DOG KIND?'], ['ONE', 'Bitcoin (ONE) please'], ['SAFE', 'Is Ripple a SAFE coin?'], ['HOT', 'the HOT coin with the dog, what does it cost'], ['BEST', 'What is the BEST coin right now?'], ['THIS', 'What is THIS token worth?'], ['GAS', 'What is the gas token of Ethereum worth?'], ['DOG', 'price of the dog coin'], ['NEAR', 'Is the price NEAR 5 dollars?'], ['NEAR', 'Is the token near 5 dollars?'], ['IN', 'What is the symbol IN the list worth?'], ['UNO', '¿Cuánto vale solo UNO de los tokens de Cardano?'], ['EINS', 'Was kostet nur EINS von den Coins mit dem Hund?'], ['GOLD', 'Is GOLD above 2000 dollars?'], ['HOT', 'Is the coin HOT now?'], ['ONE', 'What is the #ONE coin worth?'], ['GOLD', 'What does a GOLD coin cost?'], ['EEN', 'Hoeveel is EEN ada waard?'], ['ONE', 'Combien vaut ONE jeton de Cardano ?'], ['near', 'gas'], ['gas', 'gas price'], ['SOLO', '¿Cuánto vale SOLO un token de Cardano?'], ['HYPE', 'Is Dogecoin all HYPE, or what is it worth?'], ['ONE (one)', 'price of ONE of the dog coins'], ['near', 'trading near 50000 dollars, the largest coin']]) assert.ok(fault(name, q), `${name}: ${q}`)
})

test('a sign at the word settles that the coin is meant', async () => {
  await of('BTC')
  for (const w of EVERYDAY) { const W = w.toUpperCase(); for (const q of [`$${W}`, `What is $${W} worth?`, `what is $${w} at`, `#${W} price?`, `${W}/USD`, `What does ${W}/USDT trade at?`, `${W}-USD please`, `What does the coin with the ticker ${W} cost?`, W, w]) for (const name of [W, w]) assert.equal(fault(name, q), null, `${name}: ${q}`) }
  for (const w of ['near', 'flow', 'mask', 'sun', 'link', 'dot', 'sand', 'one', 'gas', 'safe', 'hot', 'just', 'win', 'id', 'ip', 'core']) { const W = w.toUpperCase(); for (const q of [`price of ${W} token`, `What is the price of the ${W} token?`, `How much is the ${W} coin worth now?`, `What does the token ${W} cost?`]) assert.equal(fault(W, q), null, q) }
  for (const [name, q] of [['near', 'price of near token'], ['Bitcoin (BTC)', 'Bitcoin (BTC)'], ['Flow (FLOW)', 'What is Flow (FLOW) worth?'], ['Harmony (ONE)', 'Price of Harmony (ONE)?'], ['ONE', 'Price of Harmony ONE?'], ['ONE', 'Harmony (ONE), what is it worth, just the price?'], ['NEAR', 'How is NEAR Protocol doing?'], ['FLOW', '¿Cuánto vale el token FLOW?'], ['FLOW', 'Was kostet der FLOW Token heute?'], ['NEAR', 'NEARトークンの価格は?'], ['btc', 'is btc above 5 dollars'], ['sol', 'how much is sol'], ['SEI', 'price of SEI'], ['Compound', 'What is Compound worth?'], ['Avalanche', 'price of Avalanche?'], ['ethereum', 'one ethereum please'], ['Solana', 'just ONE Solana']]) assert.equal(fault(name, q), null, `${name}: ${q}`)
  // A field that holds the ticker needs no sign.
  assert.equal(direct({ symbol: 'ONE' }).assets[0].name, 'ONE')
})

// The words above that count, point or join, and those that name a metal or money: these always need a sign.
const JOINING = 'one just id in at now me we us it any all the most some more this gold cash'.split(' '), PLAIN = EVERYDAY.filter(w => !JOINING.includes(w))
const plain = X => [`What is ${X} worth?`, `what is ${X} worth`, `price of ${X}`, `What is the price of ${X} right now?`, `How much is ${X}?`, `how much does ${X} cost today`, `What is ${X} trading at?`, `${X} in USD`, `Is ${X} above 0.30?`, `Is ${X} worth more than 5 dollars?`, `${X} is above 10 dollars`, `What are 2.5 ${X} worth?`, `Prices of BTC, ${X} and ETH please`, `What are ${X} and ETH worth?`,
  `¿Cuánto vale ${X}?`, `precio de ${X} hoy`, `Combien vaut ${X} ?`, `le prix du ${X}`, `Was kostet ${X}?`, `Wie viel ist ${X} wert?`, `Kurs von ${X}`, `Quanto vale ${X} adesso?`, `prezzo di ${X}`, `Qual é o preço de ${X} agora?`, `Hoeveel is ${X} waard?`, `Vad kostar ${X}?`, `Hva koster ${X}?`, `Hvad koster ${X}?`, `Mennyit ér ${X}?`, `Сколько стоит ${X}?`, `цена ${X}`, `${X}の価格は?`, `${X}はいくら`, `${X}的价格是多少`, `${X} 가격 얼마예요?`,
  `asset: ${X}`, `{"asset":"${X}","want":"price_usd"}`, `symbol=${X} field=price`, `| asset | price |\n| ${X} | ? |`]
const both = (name, q) => price.check({ topic: 'current_price', assets: [name, ...['BTC', 'ETH'].filter(x => q.includes(x))].map(name => ({ name, known: null, amount: null, claim: null })), money: null, more: false }, q)

test('an ordinary word in capitals is a ticker where it is itself what the price is asked of', () => {
  for (const w of PLAIN) for (const q of plain(w.toUpperCase())) assert.equal(both(w.toUpperCase(), q), null, q)
  for (const [name, q] of [['DOT', 'DOT price'], ['LINK', "What's the LINK price today?"], ['HYPE', 'how much is HYPE'], ['LINK', 'WHAT IS LINK WORTH?'], ['NEAR', 'NEAR price?'], ['LINK', 'LINK-Kurs heute'], ['FLOW', 'Prices: LINK, NEAR, FLOW'], ['LINK', 'What is LINK worth on Binance?'], ['LINK', 'Does LINK trade above 10 dollars?'], ['NEAR', 'True or false: NEAR trades at 2 dollars']]) assert.equal(price.check({ topic: 'current_price', assets: (q.startsWith('Prices') ? ['LINK', 'NEAR', 'FLOW'] : [name]).map(name => ({ name, known: null, amount: null, claim: null })), money: null, more: false }, q), null, q)
})

test('elsewhere in the sentence, in lower case or beside another coin it is not', () => {
  for (const w of JOINING) for (const q of plain(w.toUpperCase()).filter(q => !q.includes('symbol'))) assert.ok(both(w.toUpperCase(), q), q)
  for (const w of PLAIN) for (const q of [`is ${w} above 0.30`, `what is ${w} worth if bitcoin falls`, `price of ${w} and other things`, `how much is ${w} on my list`, `I put it ${w} there, what is the price`, `what is 5 ${w} worth to you`]) assert.ok(both(w, q), q)
  for (const w of PLAIN) { const W = w.toUpperCase(); for (const q of [`Should I hold it ${W} the top, and what is the price?`, `Bitcoin is ${W} at 90000 dollars, right?`, `What is ${W} worth, the coin with the dog?`, `Price of ${W} Dogecoin?`, `How much is ${W} of them?`, `What does Bitcoin cost, is it ${W}?`, `The price is ${W} 5 dollars`, `Is the price ${W} above 5 dollars?`, `How much is it ${W}?`, `How much is ${W}, the one Vitalik founded?`, `What is ${W} worth, the second largest cryptocurrency?`, `Bitcoin: how much is ${W}?`]) assert.ok(both(W, q), q) }
  for (const [name, q] of [['GAS', 'What is the GAS price now?'], ['GAS', 'What is the price of GAS on Ethereum?'], ['SAFE', 'What is the SAFE price to buy at?'], ['HOT', 'What is HOT right now?'], ['SAFE', 'Is SAFE worth buying?'], ['ASK', 'What is the ASK price?'], ['HOT', '| Dogecoin | HOT | 0.3 |']]) assert.ok(fault(name, q), q)
})

test('in any case it is a ticker if the whole question is only its price, time, currency and politeness', () => {
  // What gas, power or time costs is another question, and a real or open price is not that of a coin.
  const loose = PLAIN.filter(w => !['gas', 'power', 'time'].includes(w))
  for (const w of loose) for (const q of [`price of ${w} please`, `what's ${w} at today`, `how much is ${w} in usd`, `what is ${w} worth?`, `What is ${w[0].toUpperCase() + w.slice(1)} worth right now?`, `can you tell me the current price of ${w}, thanks`, `cuánto vale ${w} hoy por favor`, `combien vaut ${w} aujourd'hui svp`, `was kostet ${w} gerade bitte`, `quanto costa ${w} adesso per favore`, `quanto custa ${w} agora em dólares`, `hoeveel is ${w} nu waard`, `vad kostar ${w} idag`, `hvad koster ${w} nu`, `hva koster ${w} i dag`, `mennyit ér most a ${w}`, `сколько стоит ${w} сейчас`, `${w}の価格を教えてください`, `${w}现在多少钱`, `${w} 가격 알려주세요`]) assert.equal(fault(w, q), null, q)
  for (const w of ['link', 'dot', 'flow', 'sand', 'near', 'mask', 'sun', 'hype', 'cake']) for (const q of [`${w} price`, `${w} price today`, `what's the ${w} price in dollars please`, `current ${w} price`]) assert.equal(fault(w, q), null, q)
  for (const [name, q] of [['gas', 'what is gas worth'], ['gas', 'gas price today'], ['real', 'real price please'], ['open', "what's the open price today"], ['sell', 'sell price'], ['SELL', 'What is the SELL price?'], ['near', 'price near'], ['swap', 'swap in usd please'], ['one', 'how much is one'], ['just', 'just price please'], ['it', 'how much is it'], ['hot', "what's hot right now"], ['link', 'price of link and dot'], ['dot', 'how much is the dog coin dot'], ['fire', 'hvad koster fire']]) assert.ok(fault(name, q), q)
})

test('a dollar token traded in dollar tokens is a pair as one word', async () => {
  assert.equal(fault('AUSD', 'AUSDUSDT'), null)
  assert.equal(fault('AUSDUSDT', 'AUSDUSDT'), null)
  assert.equal(identify('AUSDUSDT', index([{ id: '1', symbol: 'AUSD', name: 'AUSD', nameid: 'ausd', rank: 390 }])).asset?.symbol, 'AUSD')
})

test('an amount written as a word counts in any language, and one is the default', () => {
  const f = (name, amount) => ({ topic: 'current_price', assets: [{ name, known: null, amount, claim: null }], money: null, more: false })
  for (const [amount, q] of [[1, 'Quanto vale un Bitcoin?'], [1, 'Mennyit ér egy Bitcoin?'], [1, 'Bitcoin'], [2, 'Was sind zwei Bitcoin wert?'], [3, 'Сколько стоят три Bitcoin?'], [0.5, 'Combien vaut un demi Bitcoin ?'], [0.5, 'What is half a Bitcoin worth?'], [2000000, '¿Cuánto valen dos millones de Bitcoin?'], [2.5, 'Was kosten zweieinhalb Bitcoin?'], [30000, '3万 Bitcoinはいくら?']]) assert.equal(price.check(f('Bitcoin', amount), q), null, `${amount}: ${q}`)
  for (const [amount, q] of [[2, 'Quanto vale un Bitcoin?'], [2, 'What do I need to buy a Bitcoin?'], [7, 'Was sind zwei Bitcoin wert?']]) assert.ok(price.check(f('Bitcoin', amount), q), `${amount}: ${q}`)
  assert.equal(price.key(f('Bitcoin', 1)), price.key(f('Bitcoin', null))); assert.notEqual(price.key(f('Bitcoin', 2)), price.key(f('Bitcoin', null)))
})
