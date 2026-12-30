import { getJson, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText } from './reader.mjs'
import { amounts } from './fx.mjs'

// The exchange prices are collected every 5 to 25 minutes, small coins less often. An older one means a halted market or a source that stopped.
const MINUTE = 60000, FRESH = 30 * MINUTE, LONGEST = 300

// CoinLore collects the prices of each exchange every few minutes, under its own identifier for each asset.
const lore = async path => {
  const r = await getJson(`https://api.coinlore.net/api/v2/${path}`, { timeout: 12000 })
  if (!Array.isArray(r?.data)) throw new SourceError('api.coinlore.net: no list in the reply')
  return r
}
// Large exchanges only: many small ones list look-alike tokens or halted pairs under a known ticker.
// HTX and Poloniex are left out: on 26 December 2026 they were more than 1% off the median for 15% and 23% of the 170 largest assets, the others for at most 4%.
const EXCHANGES = { Binance: 'Binance', Coinbase: 'Coinbase', Kraken: 'Kraken', OKEX: 'OKX', Bybit: 'Bybit', Kucoin: 'KuCoin', Gate: 'Gate', Bitget: 'Bitget', 'MEXC Global': 'MEXC', Bitstamp: 'Bitstamp', Gemini: 'Gemini', Bitfinex: 'Bitfinex', Whitebit: 'WhiteBIT', BingX: 'BingX', XT: 'XT', Lbank: 'LBank', Phemex: 'Phemex' }
// Asked only if two venues differ and there is no third: both have markets of their own, in lira and on a chain, and are within 2% of the median for 90 of 90 and 16 of 16 assets checked on 26 December 2026.
const RESERVE = { Paribu: 'Paribu', 'Uniswap (v3)': 'Uniswap v3' }
const rowsOf = memo(id => lore(`coin/markets/?id=${id}`), 500, 20000)

// Hyperliquid publishes a price for each asset every few seconds: the median of the spot prices on nine exchanges, set by its validators.
const oracle = memo(async () => {
  const reply = await getJson('https://api.hyperliquid.xyz/info', { timeout: 8000, body: { type: 'metaAndAssetCtxs' } })
  if (!Array.isArray(reply?.[0]?.universe) || !Array.isArray(reply[1])) throw new SourceError('api.hyperliquid.xyz: no prices in the reply')
  const [meta, now] = reply, at = Date.now(), prices = new Map()
  // kPEPE is the price of 1000 PEPE.
  meta.universe.forEach((u, i) => { if (typeof u?.name === 'string' && !u.isDelisted && Number(now[i]?.oraclePx) > 0) { const k = /^k[A-Z]/.test(u.name); prices.set(k ? u.name.slice(1) : u.name, Number(now[i].oraclePx) / (k ? 1000 : 1)) } })
  return { at, prices }
}, 1, 5000)

// PublicNode (publicnode.com/terms, Automated Access) and BlockVectra (blockvectra.com/en/terms, sections 14 and 22)
// allow automated use without a key; the official BNB Chain and Arbitrum endpoints already listed are kept.
const RPCS = {
  Polygon: ['https://polygon-bor-rpc.publicnode.com', 'https://api.blockvectra.com/v1/polygon_mainnet/public'],
  'BNB Chain': ['https://bsc-dataseed.bnbchain.org', 'https://bsc-rpc.publicnode.com', 'https://api.blockvectra.com/v1/bsc_mainnet/public'],
  Arbitrum: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com', 'https://api.blockvectra.com/v1/arb_mainnet/public']
}
// Chainlink price contracts against the US dollar, with `decimals` decimals. `beat` is the longest time in seconds between two updates, `live` marks those that follow the price to within half a percent or better at least every 15 minutes. The others are renewed whenever the price moves by half a percent, so they can confirm a price, however old, but do not set it.
const FEEDS = Object.fromEntries([
  ['Arbitrum', 3600, false, 'LIT 0x569dCA98c58d7A89cEE87801805A8EaAf2C72B5b'], ['Arbitrum', 86400, false, 'MON 0x0225781042C46dB247e009FFEAd5aEf044f3E7BE', 18],
  ['Arbitrum', 86400, false, 'USDS 0x37833E5b3fbbEd4D613a3e0C354eF91A42B81eeB GHO 0xAE0d73C9a489084531deEdCa6765fA3396db49c1 EURC 0x671eE94eCE3c0D19D0F69CB1718aa9150daA8Ea6'],
  ['Polygon', 300, true, 'BTC 0xc907E116054Ad103354f2D350FD2514433D57F6f ETH 0xF9680D99D6C9589e2a93a78A04A279e509205945 BNB 0x82a6c4AF830caa6c97bb504425f6A66165C2c26e WBTC 0xDE31F8bFBD8c84b5360CFACCa3539B938dd78ae6 USDT 0x0A6513e40db6EB1b165753AD52E80663aeA50545 USDC 0xfE4A8cc5b5B2366C1B58Bea3858e81843581b2F7 DAI 0x4746DeC9e833A82EC7C2C1356372CcF2cfcD2F3D PAXG 0x0f6914d8e7e1214CDb3A4C6fbf729b75C69DF608 COMP 0x2A8758b7257102461BC958279054e372C2b1bDE6 GRT 0x3FabBfb300B1e2D7c9B84512fe9D30aeDF24C410 MANA 0xA1CbF3Fe43BC3501e3Fc4b573e822c70e76A7512 SNX 0xbF90A5D9B6EE9019028dbFc2a9E50056d5252894 BAT 0x2346Ce62bd732c62618944E51cbFa09D985d86D2 1INCH 0x443C5116CdF663Eb387e72C688D276e702135C87 CRV 0x336584C8E6Dc19637A5b36206B1c79923111b405 AXS 0x9c371aE34509590E10aB98205d2dF5936A1aD875'],
  ['BNB Chain', 900, true, 'POL 0x081195B56674bb87b2B92F6D58F7c5f449aCE19d SOL 0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323 XRP 0x93A67D414896A280bF8FFB3b389fE3686E014fda DOGE 0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8 ADA 0xa767f745331D267c7751297D982b050c93985627 TRX 0xF4C5e535756D11994fCBB12Ba8adD0192D9b88be DOT 0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592 XLM 0x27Cc356A5891A3Fe6f84D0457dE4d108C6078888 LTC 0x74E72F37A8c415c8f1a98Ed42E78Ff997435791D FIL 0xE5dbFD9003bFf9dF5feB2f4F445Ca00fb121fb83 CAKE 0xB6064eD41d4f67e353768aA239cA86f4F73665a1 TUSD 0xa3334A9762090E827413A7495AfeCE76F41dFc06']
].flatMap(([chain, beat, live, list, decimals = 8]) => list.match(/\S+ 0x\w+/g).map(e => { const [symbol, address] = e.split(' '); return [symbol, { chain, beat, live, address, decimals }] })))

async function call(chain, to, data) {
  const one = async url => {
    const r = await getJson(url, { timeout: 6000, tries: 1, body: { jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] } })
    if (!/^0x[0-9a-f]{320}$/i.test(r?.result ?? '')) throw new SourceError(`${new URL(url).host}: ${r?.error?.message ?? 'no result'}`)
    return r.result
  }
  try { return await Promise.any(RPCS[chain].map(one)) } catch (e) { throw new SourceError(e.errors.map(x => x.message).join('; ')) }
}
const feedOf = memo(async symbol => {
  const f = FEEDS[symbol], r = await call(f.chain, f.address, '0xfeaf968c'), word = i => BigInt(`0x${r.slice(2 + 64 * i, 66 + 64 * i)}`)
  const at = Number(word(3)) * 1000, price = Number(word(1)) / 10 ** f.decimals
  if (!(price > 0) || !(Math.abs(Date.now() - at) <= (f.beat + 600) * 1000)) throw new SourceError(`the Chainlink ${symbol} price on ${f.chain} is out of date`)
  return { venue: `Chainlink on ${f.chain}`, pair: `${symbol}/USD`, price, at, live: f.live }
}, 200, 10000)

// Tickers that changed one for one, under which people still ask.
const RENAMED = { MATIC: ['POL', 'MATIC was renamed POL, one for one'], TON: ['GRAM', 'Toncoin (TON) was renamed Gram (GRAM), one for one'], RNDR: ['RENDER', 'RNDR was renamed RENDER, one for one'], KLAY: ['KAIA', 'KLAY became KAIA, one for one'], FTM: ['S', 'Fantom (FTM) became Sonic (S), one for one'], EOS: ['A', 'EOS became Vaulta (A), one for one'] }
const SAME = { XBT: 'BTC', ETHER: 'ETH', RIPPLE: 'XRP', LUMENS: 'XLM', LUMEN: 'XLM', BINANCE: 'BNB', BNBCOIN: 'BNB', POLYGON: 'POL', TONCOIN: 'TON', MATICNETWORK: 'MATIC', FANTOM: 'FTM', BINANCECOIN: 'BNB', BNBCHAIN: 'BNB', THEGRAPH: 'GRT', HEDERA: 'HBAR', LIDOSTAKEDETHER: 'STETH', LIDOSTAKEDETH: 'STETH', STAKEDETH: 'STETH', XDCNETWORK: 'XDC', TETHERUSD: 'USDT', USDCOIN: 'USDC', BITTORRENT: 'BTT', AVALANCHE: 'AVAX', INTERNETCOMPUTER: 'ICP', WORLDCOIN: 'WLD', MAKERDAO: 'MKR', CRONOS: 'CRO', PUMPFUN: 'PUMP', INJECTIVE: 'INJ', COSMOSHUB: 'ATOM', VIRTUALSPROTOCOL: 'VIRTUAL', CURVE: 'CRV', CURVEDAO: 'CRV', TERRALUNACLASSIC: 'LUNC', AERODROME: 'AERO', ARTIFICIALSUPERINTELLIGENCEALLIANCE: 'FET', PINETWORK: 'PI', LEOTOKEN: 'LEO', KUCOINTOKEN: 'KCS', GATETOKEN: 'GT', HTXDAO: 'HTX', MONAD: 'MON', CANTON: 'CC', CANTONNETWORK: 'CC', LIGHTER: 'LIT', BITCOINSV: 'BSV', BCHSV: 'BSV', MIOTA: 'IOTA' }
// Where CoinLore files an asset under another ticker or name, or another asset under this one: the asset's own name and its CoinLore slug, null if it has none.
const FILED = { POL: ['Polygon', null], BSV: ['Bitcoin SV', 'bitcoin-cash-sv'], XDC: ['XDC Network', 'xinfin-network'], IOTA: ['IOTA', 'iota'], BTT: ['BitTorrent', 'bittorrent'], GRAM: ['Gram', 'toncoin'], PUMP: ['Pump.fun', '2024pump'], USD1: ['World Liberty Financial USD', 'psyche'], USDS: ['Sky Dollar', 'sperax-usd'], MON: ['Monad', null], LIT: ['Lighter', null], CC: ['Canton', null] }
// Tickers that stand for two assets people really do ask about.
const TWO = { TERRA: 'the new Terra (LUNA, from May 2022) or Terra Classic (LUNC)', LUNA: 'the new Terra (LUNA, from May 2022) or Terra Classic (LUNC)', UST: 'TerraUSD, now USTC, or another dollar token', HOT: 'Holo or Hydro Protocol', BEAM: 'Beam, the gaming token, or Beam, the privacy coin', SONIC: 'Sonic (S, formerly Fantom) or Sonic SVM (SONIC)' }
const MONEY = new Set('USD EUR GBP JPY CHF CAD AUD NZD SEK NOK DKK ISK PLN CZK HUF TRY RUB UAH INR CNY HKD SGD KRW BRL MXN ZAR NGN AED THB IDR PHP VND ILS'.split(' '))
const SIGNS = { '€': 'EUR', '£': 'GBP', '¥': 'JPY' }

// The assets that can still be priced if CoinLore cannot be reached.
const CORE = [['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['BNB', 'Binance Coin'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin'], ['ADA', 'Cardano'], ['TRX', 'TRON'], ['DOT', 'Polkadot'], ['XLM', 'Stellar'], ['LTC', 'Litecoin'], ['FIL', 'Filecoin'], ['COMP', 'Compound'], ['GRT', 'The Graph'], ['SNX', 'Synthetix'], ['CRV', 'Curve DAO Token'], ['AXS', 'Axie Infinity'], ['CAKE', 'PancakeSwap']]

const HOUR = 60 * MINUTE, flat = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
let book = null, loading = null
export function index(list) {
  const symbols = new Map(), names = new Map(), slugs = new Map(), add = (map, key, c) => map.set(key, [...(map.get(key) ?? []), c])
  // A row without a ticker, a name or a rank is of no use, and one bad row must not cost the others.
  for (const c of list.filter(c => [c?.symbol, c?.name].every(x => typeof x === 'string' && x) && typeof c.rank === 'number').sort((a, b) => a.rank - b.rank)) { add(symbols, c.symbol.toUpperCase(), c); add(names, flat(c.name), c); slugs.set(c.nameid, c) }
  return { symbols, names, slugs }
}
const load = () => loading ??= lore('assets/').then(r => {
  const listing = index(r.data)
  if (!listing.symbols.size) throw new SourceError('api.coinlore.net: no assets in the reply')
  return book = { at: Date.now(), ...listing }
}).finally(() => { loading = null })
const core = index(CORE.map(([symbol, name], rank) => ({ id: null, symbol, name, rank, nameid: symbol })))
// The list of assets is large and slow to fetch, so an old one is used while a new one is on its way.
async function directory() {
  if (!book) return load().catch(e => { if (!(e instanceof SourceError)) throw e; return { ...core, partial: true } })
  if (Date.now() - book.at > 6 * HOUR) load().catch(e => console.error('price', e.message))
  return book
}

// The coin a pair such as BTC/USD, eth-usdt or BTCUSD is about, and the money it is quoted in.
function splitPair(written, { symbols, names }) {
  const w = written.replace(/^\$/, ''), named = names.get(flat(w))?.[0].rank < 1000, m = w.match(/ ?([/_:-]) ?([a-z]{3,4})$/i), quote = m?.[2].toUpperCase()
  if (m?.index && (m[1] === '/' || !named) && (['USDT', 'USDC', 'XUSD', 'ZUSD', 'BTC'].includes(quote) || MONEY.has(quote))) return { coin: w.slice(0, m.index), quote }
  // Without a mark between them only a large coin is split off: APXUSD is a token of its own, not APX in dollars. Nothing but a pair ends in USDT or USDC.
  const glued = named || symbols.has(w.toUpperCase()) ? null : w.match(/^([a-z0-9]{2,10}?) ?(USDT|USDC|USD|EUR|GBP)$/i), key = glued?.[1].toUpperCase()
  return glued && (RENAMED[key] || FILED[key] || SAME[key] || symbols.get(key)?.[0].rank <= (/usd[tc]$/i.test(w) ? 1000 : 100)) ? { coin: glued[1], quote: glued[2].toUpperCase() } : { coin: w, quote: null }
}

// "Ethereum (ETH)" as its two parts, or null.
function nameAndTicker(s) {
  const i = /[)\]]$/.test(s) ? Math.max(s.lastIndexOf('('), s.lastIndexOf('[')) : -1, parts = [s.slice(0, Math.max(i, 0)).trim(), s.slice(i + 1, -1).trim()]
  return i > 0 && parts.every(Boolean) ? parts : null
}

// The asset meant by a ticker, a name, or both ("Ethereum (ETH)"). A string is the reason there is none.
export function identify(written, listing) {
  const { symbols, names, slugs, partial } = listing
  if (written.length > LONGEST) return { refuse: invalid(`The name is longer than ${LONGEST} characters.`, ['the ticker or name of a cryptocurrency']) }
  const { coin, quote } = splitPair(written.trim().replace(/\s+/g, ' '), listing), both = nameAndTicker(coin)
  const words = both ?? [coin.replace(/ (?:coin|token|price|crypto|cryptocurrency)$/i, m => names.has(flat(coin)) ? m : '')]
  const find = word => {
    let key = word.trim().replace(/^\$/, '').toUpperCase(), note = null
    const known = SAME[flat(word).toUpperCase()]
    key = known ?? key
    if (RENAMED[key]) [key, note] = RENAMED[key]
    if (FILED[key]) { const [name, slug] = FILED[key]; return [{ symbol: key, name, id: slug && slugs.get(slug)?.id, note, main: true }] }
    if (MONEY.has(key)) return []
    const same = symbols.get(key) ?? [], named = known ? [] : names.get(flat(word)) ?? []
    return [...new Map([...same, ...named].map(c => [c.id, c])).values()].sort((a, b) => a.rank - b.rank).map(c => ({ symbol: c.symbol, name: c.name, id: c.id, rank: c.rank, note, main: !FILED[c.symbol.toUpperCase()] && symbols.get(c.symbol.toUpperCase())[0] === c }))
  }
  const lists = words.map(find), key = words[0].trim().replace(/^\$/, '').toUpperCase()
  if (!both && MONEY.has(key)) return { refuse: invalid(`${key} is a national currency, not a cryptocurrency.`, ['a cryptocurrency']) }
  // The assets that every one of the lists holds.
  const shared = all => all[0].filter(a => all.every(l => l.some(b => a.id === b.id && a.symbol === b.symbol)))
  let found = lists[0], joined = false
  if (both) {
    found = shared(lists)
    // "Sonic (S)": the ticker decides if its asset's full name holds the other word.
    if (!found.length) found = [[0, 1], [1, 0]].flatMap(([i, j]) => words[j].length < 3 ? [] : lists[i].filter(a => a.symbol.toUpperCase() === words[i].toUpperCase() && flat(a.name).includes(flat(words[j]))))
    const vague = !found.length && words.map(w => w.toUpperCase()).find(w => TWO[w])
    if (vague) return { refuse: unknown(`${vague} stands for more than one asset: ${TWO[vague]}. Say which one is meant.`, ['the full name of the asset']) }
    if (!found.length && lists[0].length && lists[1].length) return { refuse: unknown(`"${words[0]}" and "${words[1]}" are different assets: ${lists[0][0].name} (${lists[0][0].symbol}) and ${lists[1][0].name} (${lists[1][0].symbol}).`, ['one asset']) }
    // If only one of the two is listed, its asset must have a name like the other one.
    const like = (a, word) => {
      const name = flat(a.name), other = flat(word)
      // A name that is the ticker again says little: "Pepe Coin" is PEPE, but "Bitcoin Hyper" need not be HYPER.
      if (name === flat(a.symbol)) return flat(word.replace(/ (?:coin|token|network|protocol|ledger)$/i, '')) === name
      return name.length > 2 && other.length > 2 && (name.includes(other) || other.includes(name))
    }
    if (!found.length) found = [[0, 1], [1, 0]].flatMap(([i, j]) => lists[i].filter(a => like(a, words[j])))
  } else if (!found.length) {
    // "stellar lumens", "polygon pol": taken apart in two or word by word, all parts must stand for one asset.
    const w = words[0].split(' ')
    if (w.length > 1 && w.length < 7) found = [...new Map([w, ...w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')])].flatMap(p => shared(p.map(find))).map(a => [`${a.id} ${a.symbol}`, a])).values()].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    joined = found.length > 0
  }
  if (!found.length) return { quote, unlisted: true, refuse: partial ? unknown(`The list of cryptocurrencies could not be read just now, so "${coin}" was not looked up.`, ['a working data source']) : unknown(`"${coin}" is not a cryptocurrency this service's sources list.`, ['a listed ticker or name']) }
  // A ticker that stands for two assets is settled only by a full name beside it that is not the ticker again.
  const shape = found[0].symbol.toUpperCase(), full = flat(found[0].name), twice = !both && !joined ? key : joined || full === flat(shape) || !words.some(w => flat(w) === full) ? shape : ''
  if (TWO[twice]) return { refuse: unknown(`${twice} stands for more than one asset: ${TWO[twice]}. Say which one is meant.`, ['the full name of the asset']) }
  // Small look-alikes share many tickers; a second asset counts only if it is of a comparable size.
  const rival = found[1]
  if (rival && rival.rank < 1000 && rival.rank < 5 * found[0].rank) return { refuse: unknown(`"${coin}" stands for more than one asset: ${found.slice(0, 3).map(c => `${c.name} (${c.symbol})`).join(', ')}. Say which one is meant.`, ['the full name of the asset']) }
  return { asset: found[0], quote }
}

// A name in another script, with the asset it stands for as the readers know it: "Name (TICKER)". It counts only if the sources list that name and ticker as one asset and the ticker fits no other.
const otherScript = s => /[^\p{Script=Latin}\P{L}]/u.test(s)
export function resolve(written, known, listing) {
  const own = identify(written, listing), ticker = known && known.length <= LONGEST && otherScript(written) && nameAndTicker(known)?.[1]
  if (!ticker || own.refuse && !own.unlisted) return own
  const meant = identify(known, listing), alone = identify(ticker, listing)
  if (meant.unlisted) return own
  if (meant.refuse ?? alone.refuse) return { refuse: meant.refuse ?? alone.refuse }
  if (own.asset?.id === meant.asset.id && own.asset?.symbol === meant.asset.symbol) return own
  if (own.asset && own.asset.rank < 1000) return { refuse: unknown(`"${written}" stands for more than one asset: ${own.asset.name} (${own.asset.symbol}) or ${meant.asset.name} (${meant.asset.symbol}).`, ['the ticker of the asset']) }
  return { asset: { ...meant.asset, note: [`"${written}" was read as ${meant.asset.name}`, meant.asset.note].filter(Boolean).join('. ') }, quote: own.quote }
}

const median = list => { const s = [...list].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }
const spread = list => (Math.max(...list) / Math.min(...list) - 1) * 100
const settle = p => p.then(value => ({ value }), error => { if (!(error instanceof SourceError)) throw error; return { error } })

// What each source says about one asset, with dollar tokens converted at their own price.
async function readings(asset) {
  // The other sources know an asset by its ticker alone, which stands for the largest asset that uses it.
  const [market, live, feed, usdt, usdc] = await Promise.all([settle(asset.id ? rowsOf(asset.id) : Promise.resolve(null)), settle(asset.main ? oracle('all') : Promise.resolve(null)), settle(asset.main && FEEDS[asset.symbol] ? feedOf(asset.symbol) : Promise.resolve(null)), settle(feedOf('USDT')), settle(feedOf('USDC'))])
  const now = Date.now(), sure = live.value?.prices.get(asset.symbol) ?? (feed.value?.live ? feed.value.price : null), rate = { USD: 1, USDT: usdt.value?.price, USDC: usdc.value?.price }, best = new Map(), third = new Map(), old = new Set()
  for (const m of market.value?.data ?? []) {
    if (!m) continue
    const venue = EXCHANGES[m.name] ?? RESERVE[m.name], reserve = !EXCHANGES[m.name], price = Number(m.price), volume = Number(m.volume_usd), at = Date.parse(m.time)
    if (!venue || !reserve && !['USD', 'USDT', 'USDC'].includes(m.quote) || m.quote === asset.symbol || !(price > 0) || !(volume >= 10000)) continue
    if (!(Math.abs(now - at) <= FRESH)) { if (!reserve) old.add(venue); continue }
    const usd = rate[m.quote] ? price * rate[m.quote] : Number(m.price_usd)
    // CoinLore sometimes mixes two assets with one ticker; a row a factor of two or more from the live price is the other one.
    if (sure && Math.abs(Math.log2(usd / sure)) >= 1) continue
    const list = reserve ? third : best
    if (!list.has(venue) || list.get(venue).volume < volume) list.set(venue, { venue, pair: `${asset.symbol}/${m.quote}`, price: usd, at, volume, live: false })
  }
  const exchanges = [...best.values()].sort((a, b) => b.volume - a.volume).slice(0, 8), chain = []
  if (live.value?.prices.has(asset.symbol)) chain.push({ venue: 'Hyperliquid oracle', pair: `${asset.symbol}/USD`, price: live.value.prices.get(asset.symbol), at: live.value.at, live: true })
  if (feed.value) chain.push(feed.value)
  return { exchanges, chain, third: [...third.values()], old: old.size, converted: rate, down: [market, live, feed].map(s => s.error?.message).filter(Boolean) }
}

// Seven significant digits, written out in full.
const tidy = x => Number(x.toPrecision(7))
// The digits of the field, without a sign or separators, so that a reader who copies the figure from the text gets the same number.
const money = x => { const v = tidy(x); return `${!v || v >= 1 ? v : v.toFixed(Math.min(20, 6 - Math.floor(Math.log10(v)))).replace(/0+$/, '')} US dollars` }
const minutes = ms => Math.max(1, Math.round(ms / MINUTE))

async function priceOf({ name: written, known, amount, claim }, listing) {
  const { refuse, asset, quote } = resolve(written, known, listing)
  if (refuse) return refuse
  const label = asset.name.toUpperCase() === asset.symbol ? asset.symbol : `${asset.name} (${asset.symbol})`, { exchanges: listed, chain, third, old, converted, down } = await readings(asset)
  let exchanges = listed, middle = exchanges.length ? median(exchanges.map(r => r.price)) : null, odd = null
  const sudden = chain.length > 1 && spread(chain.map(r => r.price)) <= 2 && chain.every(r => r.live)
  let venues = [...chain, ...exchanges]
  // Exchange rows are some minutes old. If two live sources agree and the market has just moved, those two decide; a larger gap points to different assets under one ticker.
  if (sudden && middle && venues.length > 2 && spread(venues.map(r => r.price)) > 2 && Math.abs(middle / median(chain.map(r => r.price)) - 1) < 0.1) venues = chain
  if (venues.length < 2) {
    if (down.length) throw new SourceError(down.join('; '))
    return unknown(venues.length ? `Only one venue (${venues[0].venue}) has a fresh price for ${label}, and at least two must agree.` : `No venue this service reads has a fresh price for ${label}${old ? '; the prices on record are more than 30 minutes old, as for a halted market' : ''}.`, [`a second venue with a fresh ${asset.symbol} price`])
  }
  // If all venues but one agree and it is clear which one that is, theirs is the price. The exchange rows are collected together and minutes old, so they do not outvote a live source: the market may just have moved.
  if (spread(venues.map(r => r.price)) > 2) {
    const all = venues.length > 2 ? venues : [...venues, ...third], without = all.filter(r => all.length > 2 && spread(all.filter(x => x !== r).map(x => x.price)) <= 2)
    if (without.length === 1 && !without[0].live) {
      [odd] = without; venues = all.filter(r => r !== odd); exchanges = venues.filter(r => !chain.includes(r)); middle = exchanges.length ? median(exchanges.map(r => r.price)) : null
    }
  }
  const gap = spread(venues.map(r => r.price)), low = venues.reduce((a, b) => b.price < a.price ? b : a), high = venues.reduce((a, b) => b.price > a.price ? b : a)
  if (gap > 2) return unknown(`The venues do not agree on ${label}: ${money(low.price)} on ${low.venue} against ${money(high.price)} on ${high.venue}, ${gap.toFixed(1)}% apart. ${gap > 20 ? 'They may list different assets under the same ticker' : 'The market may be halted, thin or moving fast'}, so no single price is given.`, [`venues that agree on ${asset.symbol} to within 2%`])
  // Two live sources give the current price and the exchange rows confirm it. With one live source or none, the median of the rows counts as well.
  const current = venues.filter(r => r.live), used = [...current.map(r => r.price), ...(middle && current.length < 2 ? [middle] : [])], slow = venues.find(r => chain.includes(r) && !r.live)
  const price = tidy(median(used)), size = amount ?? 1, worth = tidy(price * size), oldest = Math.min(...(current.length > 1 ? current : [...current, ...exchanges]).map(r => r.at))
  const quoted = exchanges.filter(r => venues.includes(r)), tokens = ['USDT', 'USDC'].filter(t => quoted.some(r => r.pair.endsWith(`/${t}`)) && converted[t])
  // A stated price between the lowest and the highest venue is neither above nor below the price for certain.
  const close = claim && claim.compare !== 'equal' && claim.figure >= low.price * size && claim.figure <= high.price * size
  const foreign = quote && !['USD', 'XUSD', 'ZUSD', 'USDT', 'USDC'].includes(quote)
  const said = !claim || foreign ? '' : close ? `Too close to call, as ${claim.figure} lies between the prices of the venues: ` : `${judge(claim, worth, 0.01).replace(/: $/, '')}: `
  const facts = `${amount === null ? `${money(price)} is the current price of ${label}` : `${amount} ${asset.symbol} is worth ${money(worth)} now, at ${money(price)} per ${label}`}, from ${venues.length} venues that agree to within ${Math.max(0.01, gap).toFixed(2)}%${current.length ? '' : `, up to ${minutes(Date.now() - oldest)} minutes old`}.${odd ? ` ${odd.venue} differs, with ${money(odd.price)}, and was left out.` : ''}`
  const notes = [
    asset.note && `${asset.note}.`,
    claim?.compare === 'equal' && !foreign && 'A stated figure counts as right if it is within 1%, because the price moves all the time.',
    quote && !['USD', 'XUSD', 'ZUSD'].includes(quote) && `This is in US dollars, not ${quote}.`,
    slow && `The price from ${slow.venue} is renewed each time the price moves by half a percent, last at ${new Date(slow.at).toISOString()}.`,
    tokens.length && `${tokens.map(t => `${t} pairs were converted at ${converted[t].toFixed(4)} US dollars`).join(' and ')}.`
  ].filter(Boolean).join(' ')
  const from = [exchanges.length && 'exchange prices provided by CoinLore (https://www.coinlore.com)', ...chain.map(r => r.venue)].filter(Boolean).join(', ')
  return answered(said + facts + (notes && ` ${notes}`), {
    price_usd: price, symbol: asset.symbol, name: asset.name, venues: venues.map(r => ({ venue: r.venue, pair: r.pair, usd: tidy(r.price), time: new Date(r.at).toISOString() })), spread_percent: Number(gap.toFixed(3)), ...(odd && { left_out: { venue: odd.venue, pair: odd.pair, usd: tidy(odd.price), time: new Date(odd.at).toISOString() } }), ...(amount !== null && { amount, value_usd: worth })
  }, new Date(oldest).toISOString(), from)
}

async function run({ topic, assets, money: wanted, more, note }) {
  if (topic === 'other') return invalid('This service gives the current US dollar price of a cryptocurrency. It has no past prices, forecasts, market caps or advice.')
  if (!assets.length) return unknown('No cryptocurrency was named, so there is no price to look up.', ['the ticker or name of a cryptocurrency'])
  const negative = assets.find(a => a.amount !== null && a.amount < 0); if (negative) return invalid('An amount cannot be negative.', ['an amount of zero or more'])
  const asked = [...new Map(assets.map(a => [JSON.stringify([a.name.toLowerCase(), a.amount]), a])).values()]
  if (asked.length > 10) return unknown(`The question names ${asked.length} assets; up to ten can be priced at a time.`, ['ten assets or fewer'])
  // A figure in another currency cannot be compared with a price in dollars.
  const listing = await directory(), foreign = wanted && !DOLLARS.test(wanted.trim()), each = await Promise.all(asked.map(a => priceOf(foreign ? { ...a, claim: null } : a, listing).catch(e => { if (!(e instanceof SourceError) || asked.length === 1) throw e; return unknown(`The price of ${a.name} could not be read just now (${e.message}).`, ['a working data source']) })))
  const other = foreign ? ` This service gives US dollars only, not ${SIGNS[wanted.trim()] ?? wanted.trim()}${asked.some(a => a.claim) ? ', so the stated figure was not checked' : ''}.` : ''
  const rest = other + (more ? ' The rest of the question is outside this service, which only gives current prices.' : '') + (note ?? '')
  const done = each.filter(r => r.status === 'answered'), best = done[0] ?? each.find(r => r.status === 'cannot_determine') ?? each[0]
  if (each.length === 1) return { ...best, answer: best.answer + rest }
  // The figures come first, as a reader may see only the start of a long reply.
  const sum = done.length === each.length && done.every(r => r.value_usd !== undefined) ? ` Together they are worth ${money(done.reduce((s, r) => s + r.value_usd, 0))}.` : ''
  const short = done.map(r => `${r.name} (${r.symbol}) ${money(r.price_usd)}`).join(', ')
  return { ...best, answer: `${done.length ? `Current prices: ${short}.${sum} ` : ''}${each.map(r => r.answer).join(' ')}${rest}`, missing: each.flatMap(r => r.missing), prices: done.map(r => ({ symbol: r.symbol, name: r.name, price_usd: r.price_usd, spread_percent: r.spread_percent })) }
}

export const fields = ['price_usd', 'symbol', 'name', 'venues', 'spread_percent']

const text = x => typeof x === 'number' ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
// The ticker sent as a field. If the question sent beside it could not be read, the answer says that only the ticker was used.
export function direct(b) {
  const symbol = text(b.symbol); if (!symbol) return null
  const query = text(b.query)
  return { topic: 'current_price', assets: (symbol.length > LONGEST ? [symbol.slice(0, LONGEST + 1)] : symbol.split(/[,;]/).map(s => s.trim())).filter(Boolean).map(name => ({ name, amount: null, claim: null })), money: null, more: false, note: query && query !== symbol ? ' Only the symbol was used here, not the question sent beside it.' : '' }
}

// Every figure in a question that is written in cents or another subunit, as { plain, value, code }: 12, 0.12 and the currency if the word tells it. The others are in `whole`.
function figures(question) {
  const s = question.normalize('NFKC').replace(/(?<!\d\s?)¢\s?(\d[\d.,]*)/g, '$1 ¢'), small = [], whole = []
  const keep = a => { if (a.sub) a.plain.forEach((plain, i) => small.push({ plain, value: a.values[i], code: a.sub.code })) }
  for (const { index } of [...s.matchAll(/(?<![\p{Nd}.,])\.?\p{Nd}/gu)].slice(0, 1000)) { const a = amounts(s.slice(index, index + 60)); keep(a); if (!a.sub) whole.push(...a.values) }
  // "Six cents" in words, up to four of them. In French that is 600, so there only what no other reading fits counts.
  const words = s.slice(0, 5000).split(/[\s-]+/).map(w => w.replace(/[?!.,;:)]+$/, ''))
  for (let i = 0; i < words.length; i++) for (let n = 2; n < 5; n++) {
    const a = amounts(words.slice(i, i + n).join(' ')), hundreds = a.plain?.length > 1
    if (!a.sub || /\d/.test(words[i]) || hundreds && (a.plain[0] > a.plain[1] || CURRENCY.test(words[i + n] ?? ''))) continue
    keep(hundreds ? { ...a, plain: [a.plain[0]], values: [a.values[0]] } : a)
  }
  return { small, whole }
}
const CURRENCY = /^(dollars?|euros?|livres?|francs?|usd|eur|gbp|chf|[$€£])/i
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.abs(b)
// Puts the figures of the claims in dollars, so that readings of "12 cents" as 12 and as 0.12 agree and neither is judged as 12 dollars. Returns why a figure cannot be placed, or null.
function toDollars(f, q) {
  const claims = f.assets.map(a => a.claim).filter(Boolean); if (!claims.length) return null
  const { small, whole } = figures(q)
  for (const claim of claims) {
    const n = claim.figure, asPlain = small.find(x => near(x.plain, n)), asValue = small.find(x => near(x.value, n)), elsewhere = whole.some(x => near(x, n))
    if (asPlain && (asValue || elsewhere)) {
      // Written both ways: clear only if another claim already has the one in cents.
      if (!claims.some(c => c !== claim && near(asPlain.value, c.figure))) return `${n} may be in cents or not`
      continue
    }
    const found = asPlain ?? (elsewhere ? null : asValue)
    if (!found) { if (numberInText(n, q) || spelledOut(n, q)) continue; return `${n} is not in the question` }
    claim.figure = found.value
    if (found.code && found.code !== 'USD' && (f.money === null || DOLLARS.test(f.money.trim()))) f.money = found.code
  }
  return null
}
const DOLLARS = /^(us ?d|us ?dollars?|dollars?|\$|usd[tc])$/i

// Whether a number stands in the text as a word or with digits of another script, in the languages fx.mjs knows.
function spelledOut(n, q) {
  const s = q.normalize('NFKC').slice(0, 5000), fits = a => !a.sub && a.values.some(v => near(v, Math.abs(n)))
  if ([...s.matchAll(/(?<!\p{Nd})\p{Nd}|[〇零一二三四五六七八九十百千万萬億亿两兩]/gu)].slice(0, 300).some(m => fits(amounts(s.slice(m.index, m.index + 60))))) return true
  // "To" is two in Danish and "once" eleven in Spanish, but not in an English question.
  const words = s.split(/\s+/).map(w => w.replace(/^[(¿¡"']+|[?!.,;:)"']+$/g, '')).slice(0, 400).filter(w => !(ENGLISH.test(q) && /^(to|once)$/i.test(w)))
  return words.some((_, i) => [1, 2, 3, 4].some(k => { const a = amounts(words.slice(i, i + k).join(' ')); return (!a.unit || CURRENCY.test(a.unit)) && fits(a) }))
}

const list = s => new Set(s.split(' ')), ENGLISH = /\b(the|is|what|how|much|of|worth|price|at|and|for)\b/i
// Tickers and names of listed assets that are ordinary words. Those of the first list count, point, hold a sentence together or name money, so in capitals they are there for emphasis; those of the second describe a coin, so "a safe coin" does not name one.
const JOINS = list('a an the one two three four five six seven eight nine ten zero half once i me my we us you he she they it its who what when where which why how is are was be am do does did can may will would should has have had get got go if in on at by to of off or and not no yes so as up out over under above below for from with than then there here now today just only still also very much many about around like per via id oil money cash dollar euro pound stock share ever dont stop never always again must need want tell give show really actually exact exactly current live latest right please thanks help true false price value worth cost coin crypto market total both half double once twice their our your his her')
const DESCRIBES = list('real open high low free rich rare safe super fast smart common ordinary usual useless lucky wise clear sharp bent radiant secret major red blue green black white pink hot dog cat fox frog bull bear goat banana fish game play meme joke anime people person friend baby gas stable virtual mega ultra nano micro turbo omni public wild ready bad golden busy solo inter handy fancy fair long short quick final true urgent average drop fall jump crash dump surge climb soar hit push break cross reach stay keep spike rally bounce floor'), COMMON = new Set([...JOINS, ...DESCRIBES])
const NOUNS = list('hype ape near link dot sand flow sun moon star fun win pay bank world time day house home food fuel fire water air ice ink art data alpha beta core base prime magic hero turbo note rose tree city band mask key sign act grass gift hold move trade buy sell swap chain block node wallet mind brain think dream hope love life power energy speed light cloud space rocket mars earth orbit wave ocean river storm wind rain snow wing bird lion tiger wolf shell ring rope step rise jet blast sweat steem hive cake sushi portal origin threshold ip om deep prom beat ray map form cap caps card edge gear drift bar quack auction hunt vow horizon flux mog edu prove collect bounty ace cookie blur pond vine take serv order recall hook brise saga mode sky apex gram layer jelly loom dent fuse cell gun area regent skate heart stream token top math woo burger chess atlas ask dag lime pirate expert reef hello jewel abyss soul route mist plot honey fact infra mystery proof pro skill wait watch eye peak selfie vision tower slice grift gains cook limo cot stik son spark story bounce wax swarm civic icon balance phoenix observer carry comedian peanut trust prompt pixel spell bone bat awe dodo audio meta fort roam velvet taker salt planet shred airdrop raider ham zap port index solve neon corn farm puffer badger broccoli whale dogs cow props bells swarms anyone wing chirp boson knight pump trias idol void')
// Words that pick out a coin or stand for a metal, so that no word such as token beside them makes them a ticker.
const PICKS = list('this that these those all any each some every most more less least best top good big new old first last next same other another gold silver bronze')
const FOREIGN = list('la le les el los las il lo gli der die das den dem det de du des que qui und et y och og ou per por para con mit auf von solo sólo mas más muy todo todos todas nada bien hoy ya ahora non oui tout tous seul plus moins sans nous vous est sont ont più meno tutto tutti oggi ora già molto poco nur mehr alle alles jetzt heute sehr hier ein eine einen ist sind só mais menos tudo hoje agora já muito bara alla inte kun ikke nu alleen geen niet nog een het')
// All that may stand in a question beside "ONE token" or "near token" if it is to be the name of the coin.
const ASKING = list('what whats s is are the of for how much does do did can you tell me please price prices value worth cost costs trade trades trading at in to now today right currently current live latest usd usdt usdc us dollar dollars above below over under than more less or and cuánto cuanto vale cuesta precio el del de la actual ahora hoy dólares combien vaut coûte prix du le actuel maintenant dollars was wie viel kostet ist wert der des preis von kurs jetzt heute quanto costa prezzo valore il ora oggi preço preco custa do o agora hoje hoeveel kost waard prijs van nu vad kostar priset på hvad koster prisen nå сколько стоит цена какая сейчас сегодня 의 은 는 이 가격 가격은 얼마 얼마인가요 얼마예요 지금 현재')
const COIN = '(?:crypto ?)?(?:coins?|tokens?|crypto(?:currency)?|protocol|jetons?|moneda|moeda|moneta|münze|монета|токена?|トークン|コイン|토큰|코인|代币|代幣|币|幣)', TICKER = '(?:ticker|symbol)'
// Whether the text uses the word as an ordinary one. Capitals alone settle nothing, they may be there for emphasis: the text must hold a sign that a coin is meant, such as $, a pair, the coin's other name, or the word ticker or token right at it. A word that is not of the first list may also be itself what the price is asked of.
function ordinary(name, q, assets) {
  // "AUSDUSDT" is written as a ticker, whatever is left without the dollars.
  const raw = name.trim().toLowerCase()
  if (/^\p{L}+usd[tc]?$/u.test(raw) && q.toLowerCase().split(/[^\p{L}\d]+/u).some(w => w.startsWith(raw))) return false
  const word = name.trim().replace(/^[$#]/, '').replace(new RegExp(`^(?:${COIN}|${TICKER}) | (?:price|${COIN}|${TICKER})$|[ /_-]?usd[tc]?$`, 'giu'), '').toLowerCase(), english = /\b(the|what|how|much|worth|price|of|above|below)\b/i.test(q)
  if (!/^\p{L}+$/u.test(word)) return false
  const strict = COMMON.has(word) || PICKS.has(word) || !english && (FOREIGN.has(word) || amounts(word).values.length > 0)
  if (!strict && !NOUNS.has(word)) return false
  const text = q.normalize('NFKC').trim().slice(0, 5000), W = `(?<![\\p{Script=Latin}\\d])${word}(?![\\p{Script=Latin}\\d])`
  const find = pattern => text.matchAll(new RegExp(pattern.replaceAll('WORD', W), 'giu')), has = pattern => !find(pattern).next().done
  if (has('^[^\\p{L}\\d]*WORD[^\\p{L}\\d]*$|\\$WORD|WORD ?[/_-] ?(?:usd[tc]?|btc|eth|eur)(?!\\p{L})|^WORD (?:to|vs) usd[tc]?[^\\p{L}\\d]*$')) return false
  // "The #ONE coin" is the first one.
  if (has(amounts(word).values.length ? `#WORD(?! ${COIN})` : '#WORD') || has(`(?<![\\p{Script=Latin}\\d])${word}usd[tc]?(?![\\p{L}\\d])`)) return false
  if (beside(word, has)) return false
  if (PICKS.has(word) && !has(`${TICKER}(?: is|:)? WORD`)) return true
  // Capitals mean nothing in a text that is all in capitals.
  const loud = !/\p{Ll}/u.test(text) && (text.match(/\p{Lu}{2,}/gu) ?? []).length > 1
  const end = '(?=\\s*(?:$|[^\\p{L}\\d\\s]|(?:cost|costs|worth|trade|trades|trading|price|now|today|right|currently|coin|token)(?!\\p{L})))'
  for (const m of find(`(?<!\\p{Script=Latin})(?:${TICKER}(?: is|:)?|${COIN} (?:called|named)) (?<word>WORD)${end}`)) if (!strict || !loud && m.groups.word === word.toUpperCase()) return false
  for (const m of find(`(?<!#)(?<word>WORD) ?(?:${COIN}|${TICKER})(?!\\p{Script=Latin})(?!,? (?:of|with|from|that|which|who|whose|on|in the|for|by|de|del|des|du|da|do|di|von|vom|mit|aus|der|die|que|qui|avec|con|com|che|van|met|from|с|от|из)(?!\\p{L}))|(?<!\\p{L})(?<!(?:this|that|a|any|my|your|which|is the|one) )${COIN} (?<after>WORD)(?! ?[\\d$€£]| (?:of|the|a|an|to|dollars?|usd|about|around|half)(?!\\p{L}))`)) {
    const capitals = !loud && (m.groups.word ?? m.groups.after) === word.toUpperCase()
    const rest = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).toLowerCase().match(/\p{L}+/gu) ?? []
    const alone = rest.every(w => ASKING.has(w) || /^[のはがをいくらですか価格値段今現在价格價多少钱錢是的]+$/u.test(w))
    if (strict ? capitals && alone : capitals || alone) return false
  }
  if (JOINS.has(word) || PICKS.has(word) || strict && !COMMON.has(word)) return true
  if (bare(word, text.replace(new RegExp(W, 'giu'), X))) return false
  if (loud && DESCRIBES.has(word)) return true
  return !asked(word, text.replace(new RegExp(W.replace(`)${word}(`, `)${word.toUpperCase()}(`), 'gu'), X), assets)
}

// The word in capitals, marked in the text, so that the patterns below find it in no other form.
const X = '\uE000'
const AND = '(?: ?[,&] ?(?:and |or )?| (?:and|or|und|oder|et|ou|y|o|e|och|og|eller|en|of|és|и) )', ITEM = '[$#]?[\\p{L}\\d]{1,20}(?: [\\p{L}\\d]{1,20})?', BEFORE = `(?:${ITEM}${AND}){0,10}(?:[\\d.,]+ ?)?${X}`, AFTER = `(?:${AND}${ITEM}){0,10}`
const DOLLAR = '(?:us |the )?(?:usd[tc]?|dollars?|dollari|dólares|dollár\\p{L}*|euros?|eur|gbp|доллар\\p{L}*|[$€£])'
const END = `(?=\\s*(?:$|[^\\p{L}\\d\\s'’/-]|(?:now|today|right now|currently|at the moment|please|costs?|trades?|is worth|worth|trading|at|on|per|vs|versus|compared|usd|ahora|hoy|actualmente|maintenant|aujourd|actuellement|en ce|jetzt|heute|gerade|aktuell|derzeit|momentan|wert|ora|adesso|oggi|agora|hoje|neste|nu|vandaag|waard|nå|idag|i dag|most|ma|сейчас|сегодня|(?:in|to|en|em|à|i|в) ${DOLLAR})(?!\\p{L})))`
const START = '(?:^|[.?!:;,\\n(¿¡"«“„] ?|(?<!\\p{L})(?:and|or|if|whether) )'
const PRICES = 'prices?|values?|quotes?|rates?|preise?|kurse?|cours|prix|precios?|prezz[io]|preços?|prijs|prijzen|koers|priser?|цен[аы]|курс'
// "The base price", "a safe price": not the price of a coin of that name.
const COMPOUND = list('gas ask base home house food fuel power energy water time buy sell trade order index peak cap')
// In lower case "open price" and "price drop" are those things too, and what gas or power costs is another question.
const QUALITY = list('real open high low free rich rare safe super fast smart common ordinary usual lucky secret major red blue green black white hot wild bad golden stable public fair long short quick final true urgent average drop fall jump crash dump surge climb soar hit push break cross reach stay keep spike rally bounce floor auction move swap hold'), GOODS = list('gas home house food fuel power energy water time')
// What a question may hold besides the coin and still be about nothing but its price: words that ask for a price, and those of time, currency and politeness.
const FILL = new Set([...ASKING, ...list('hva hi hello hey thanks thank thx pls plz kindly could would know let want need get give show check quote quotes rate cotación cotización valor euro euros eur gbp moment this spot por favor hola gracias dime puedes está cotiza actualmente en momento dólar combien svp s il te vous plaît plait bonjour merci aujourd hui en que prix cours valeur actuellement cuesta bitte hallo danke gerade aktuell aktuelle derzeit momentan im moment kosten sind in euro per favore ciao grazie adesso attuale quotazione vale dollari dólares em por favor olá obrigado obrigada atual cotação está graag alsjeblieft alstublieft hoeveel is vandaag koers waarde snälla tack idag i dag är värt värd hur mycket kurs kursen er verdt værd vær så snill vennligst takk tak hej hei hvor mye meget mennyi mennyit mennyibe ér kerül most ma a az kérem köszönöm ára árfolyama dollárban пожалуйста привет спасибо курс цену цены почем почём доллар долларах долларов в сейчас стоят 알려주세요 알려줘 부탁해요 오늘 시세 달러 달러로 의 가 얼마입니까 얼마야')].filter(w => !/^(above|below|over|under|than|more|less|or|and)$/.test(w)))
const ASKED = [
  `(?<!\\p{L})(?:(?:prices?|values?|costs?|worth|rates?|quotes?)(?: today| now| right now)? (?:of|for)|how much (?:is|are|does|do|would|for)|how much(?=[^.?!]{1,60} (?:costs?|is worth|trades? at)(?!\\p{L}))|(?:precios?|valor|cotización|cotizacion)(?: actual)? del?|a?\\s?cu[áa]nto (?:vale|valen|cuestan?|está|cotiza)|(?:prix|cours|valeur)(?: actuel(?:le)?)? (?:de|du|des)|combien (?:vaut|valent|coûte|coute|coûtent)|que vaut|(?:preis|preise|kurs|kurse|wert) (?:von|des|der|für)|(?:was|wie ?viel) koste[nt]|wie ?viel (?:ist|sind)(?=[^.?!]{0,60} wert)|(?:prezz[io]|valore|quotazione|costo)(?: attuale)? (?:di|del|della)|quanto (?:vale|valgono|costa|costano|custa|custam|valem|está)|(?:preços?|precos?|valor|cotação)(?: atual)? d[eoa]|(?:prijs|prijzen|koers|waarde) van|(?:hoeveel|wat) kost|(?:hoeveel|wat) is(?=[^.?!]{0,60} waard)|(?:pris(?:et|en)?|priser|kurs(?:en)?|värdet|verdien|værdien) (?:på|för|for|av|af|til)|(?:vad|hva|hvad) (?:kostar|koster)|hur mycket (?:kostar|är)|hvor (?:mye|meget) (?:koster|er)|mennyi(?:t|be)? (?:ér|kerül)(?: most)?(?: az?)?|цен[ауы]|курс|стоимость|сколько (?:сейчас )?сто[ия]т|поч[её]м) ${BEFORE}${AFTER}${END}`,
  `(?<!\\p{L})what(?:['’]s| is| are| does| do| would| will) ${BEFORE}${AFTER} (?:now |currently |right now )?(?:worth|trading|trades?|at|costs?|going for|go for|priced|valued|sell for|selling)(?!\\p{L})`,
  `(?<!\\p{L})(?:${PRICES})(?: \\p{L}+){0,3} ?: ?${BEFORE}${AFTER}${END}|^(?:${PRICES}) ${BEFORE}${END}`,
  `${START}${X} ?(?:now )?(?:in|to|en|em|à|i|в) ${DOLLAR}(?!\\p{L})`,
  `(?:${START}(?:(?:is|are|does|do|did|has|ist|kostet|está|è|vale|cuesta|costa|custa|kost|koster|kostar|стоит ли) )?|(?<!\\p{L})(?:that|dass|que|che|ob|att|at) )${X}(?: (?:is|now|currently|already|still|really|worth|ist|est|está|è|er|är)){0,3} (?:above|below|over|under|at|for|more|less|higher|lower|costs?|trades?|trading|worth|vaut|coûte|kostet|steht|vale|cuesta|costa|custa|kost|staat|kostar|koster|стоит|por encima|por debajo|más|menos|au-dessus|en dessous|plus|moins|über|unter|mehr|weniger|sopra|sotto|più|meno|acima|abaixo|mais|boven|onder|meer|minder|över|mer|mindre|выше|ниже|дороже|дешевле|больше|меньше)(?!\\p{L})[^.?!\\n]{0,40}?(?:\\d|${DOLLAR})`,
  `${X}(?: ?(?:の|は|的|의|은|는|이|가|现在|目前|今天|現在|今|いま|지금|현재|오늘)){0,4} ?(?:価格|値段|レート|相場|いくら|何ドル|价格|價格|多少|价|價|值|가격|시세|얼마)|${X}(?: (?:ára|árfolyama))`,
  `(?<!\\p{L})["']?(?:asset|symbol|ticker|coin|token|crypto|cryptocurrency|currency|base|instrument|market|activo|moneda|actif|währung|moeda|valuta)s?["']? ?[:=|\\t] ?["'[]*(?:${ITEM}["']?[,;/ ]+["']?){0,10}${X}(?:${END}|(?= \\p{L}+ ?[:=]))`
]
// "DOT price", but of a word that describes only at the start: "the safe price" is another thing.
const NAMED = `${X}(?:['’]s)?(?: (?:current|latest|live|spot|market))?[ -](?:${PRICES})(?!\\p{L})(?! (?:of|for|to|per)(?!\\p{L}))|${X}${AFTER} (?:prices|values|quotes|preise|kurse)(?!\\p{L})`
const ROW = `(?:^|[\\n|])[ \\t]*(?:[-*•>]|\\d+[.)])? ?["']?${X}["']?[ \\t]*(?:$|\\n|[|\\t]|[,;:=][ "']*[^\\p{L}\\s])`
// Words that say another coin is the one meant: "the coin with the dog", "the one Vitalik founded".
const CJK = /^[のはがをいくらですか価格値段今現在价格價多少钱錢是的现日天最新目前何ドル円美元で教えて下さいくだ请請问問告诉訴我一下吗嗎?]+$/u
const KIND = 'coin|token|cryptocurrency|jeton|cryptomonnaie|moneda|criptomoneda|moeda|criptomoeda|moneta|criptovaluta|kryptowährung|münze|munt|cryptomunt|kryptovaluta|kriptovaluta|монет[аыу]|криптовалют[аыу]|токен'
const DESCRIBED = `(?<!\\p{L})(?:${KIND})(?!\\p{L}|["']? ?[:=|\\t]| ?${X})|(?<!${X} ?)(?:コイン|トークン|代币|代幣|코인|토큰)(?! ?${X})|(?<!\\p{L})(?:(?:coins|tokens|cryptocurrencies|jetons|monedas|moedas|monete|münzen|network|blockchain|project|currency|one) (?:of|with|from|that|which|whose|behind|made|by|named)|the one|(?:one|any|each|all|some|\\d+) of|of (?:them|those|these)|found(?:ed|er)|invented|created|launched|mascot|logo|nicknamed|largest|biggest|smallest|oldest)(?!\\p{L})`

// Whether the question, in whatever case, is nothing but the price of the marked word.
function bare(word, text) {
  if (GOODS.has(word) || text.split(X).length !== 2 || /\p{Nd}/u.test(text) || !(text.toLowerCase().match(/\p{L}+/gu) ?? []).every(w => FILL.has(w) || CJK.test(w))) return false
  const has = pattern => new RegExp(pattern, 'iu').test(text)
  // "Swap in USD" asks for no price, and neither does "price near".
  return !COMPOUND.has(word) && !QUALITY.has(word) && has(NAMED) || ASKED.some((p, i) => i !== 3 && !((QUALITY.has(word) || word === 'near') && i === 2) && has(p))
}
// Whether the marked word is itself what the price is asked of, and no other coin is named or described as the one meant.
function asked(word, text, assets) {
  const has = pattern => new RegExp(pattern, 'iu').test(text)
  if (!text.includes(X) || has(DESCRIBED)) return false
  const row = has(ROW) && !text.split('\n').some(l => l.includes(X) && others(word, l, []).length)
  const priced = !COMPOUND.has(word) && has(DESCRIBES.has(word) ? `(?:${START}|(?<!\\p{L})(?:what['’]s|what is) )${NAMED}` : NAMED)
  return (row || priced || ASKED.some(has)) && !others(word, text, row ? null : assets).length
}
// The coins the text names besides the word, apart from those the reading holds too and those it only counts or trades in ("in ETH", "on Ethereum"). A null list lets all pass, as in a table.
function others(word, text, assets) {
  if (!assets) return []
  const { symbols, names } = book ?? core, asset = w => SAME[w.toUpperCase()] ?? (names.get(flat(w)) ?? core.names.get(flat(w)))?.find(c => c.rank <= 1000)?.symbol ?? (symbols.get(w.toUpperCase())?.[0].rank <= (w === w.toUpperCase() ? 300 : 30) ? w : null)
  const read = new Set(assets.flatMap(a => [a.name, ...(nameAndTicker(a.name) ?? [])]).flatMap(n => [flat(n), flat(asset(n) ?? n)]))
  const own = new Set((symbols.get(word.toUpperCase()) ?? []).map(c => c.name.toLowerCase()))
  return [...text.matchAll(/(?<before>\p{L}+)? ?(?<![\p{L}\d])(?<name>[\p{L}\d]{3,20})(?![\p{L}\d])/gu)].slice(0, 500).filter(({ groups: { before = '', name } }) => {
    const w = name.toLowerCase()
    if (COMMON.has(w) || NOUNS.has(w) || PICKS.has(w) || FOREIGN.has(w) || ASKING.has(w) || own.has(w) || MONEY.has(w.toUpperCase()) || Object.keys(EXCHANGES).some(e => e.toLowerCase() === w)) return false
    const symbol = asset(name)
    return symbol && !read.has(w) && !read.has(flat(symbol)) && !(word !== 'gas' && /^(?:in|on|to|vs|versus|against|than|with|en|em|à|sur|gegen|auf|su|på|contra|contre)$/i.test(before))
  })
}
// Whether the text has the coin's other name right at the word ("Harmony ONE", "NEAR Protocol"), as the sources list it.
function beside(word, has) {
  const { symbols, names } = book ?? core, plain = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const everyday = s => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).every(w => !w || w === word || COMMON.has(w) || NOUNS.has(w) || PICKS.has(w) || /^(coin|token)s?$/.test(w))
  return [...(symbols.get(word.toUpperCase()) ?? []), ...(names.get(word) ?? [])].flatMap(c => [c.name, c.symbol]).filter(s => s.length > 2 && s.length <= LONGEST && !everyday(s))
    .some(s => new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'iu').test(s) ? has(`(?<!\\p{Script=Latin})${plain(s)}(?!\\p{Script=Latin})`) : has(`(?<!\\p{Script=Latin})${plain(s)}[ ,/(\\[]{1,2}WORD|WORD[ ,/(\\[]{1,2}${plain(s)}(?!\\p{Script=Latin})`))
}

export const price = {
  effort: 'low',
  schema: S.obj({ topic: S.one('current_price', 'other'), assets: S.list(S.obj({ name: S.text, known: S.maybeText, amount: S.maybeNumber, claim: CLAIM })), money: S.maybeText, more: { type: 'boolean' } }),
  guide: `Service: gives the current price of cryptocurrencies in US dollars.
- topic: "current_price" if any part of the question asks what a cryptocurrency or token costs, trades at or is worth now, or compares its price now with a figure or another asset; also if no asset is named or it is unknown. "other" if no part does: a price on a past date or at a past time, a forecast, a market cap, a trading volume, a wallet balance, advice, or the price of something that is not a cryptocurrency.
- assets: one entry for each asset whose current price is asked for.
  name: as written: the ticker, the name, or the pair ("BTC", "Ethereum", "eth/usd"). If the question gives both name and ticker, write them as Name (TICKER). If it says which of two assets with the same ticker is meant, use the full name it gives. Never add a ticker or name from memory.
  known: only if name is written in a script other than Latin (Japanese, Chinese, Korean, Cyrillic, Arabic and so on): the English name and ticker of the asset it stands for, as "Bitcoin (BTC)". Null if name is in Latin letters, if you are not sure, or if the word fits more than one asset.
  amount: the number of coins if the question asks what an amount of the asset is worth ("0.5 BTC"), else null.
  claim: about the price of the asset, or about the value of the amount if there is one, in US dollars. ${CLAIM_GUIDE} A comparison with another asset is not a claim.
- money: the currency the question wants the price in, as written ("EUR", "euros"), or null if it names none or US dollars. Also if only the figure in a claim is in that currency.
- more: true if the question also asks for something other than current prices, else false.`,
  check: (f, q) => {
    for (const { name, amount } of f.assets) {
      if (name.length > LONGEST) return 'a name is too long'
      const lost = [name, ...(nameAndTicker(name) ?? [])], ok = lost.length === 1 ? inText(name, q) : inText(name, q) || lost.slice(1).every(p => inText(p, q))
      if (!ok) return `"${name}" is not in the question`
      // "Flow (FLOW)" in the question names the coin even if both words are ordinary.
      const both = nameAndTicker(name)
      if (!(both && inText(`${both[0]} (${both[1]})`, q)) && (both ?? [name]).every(p => ordinary(p, q, f.assets))) return `"${name}" is an ordinary word in the question, not clearly a coin`
      // One is what a price is for, whether it is written or not.
      if (amount !== null && amount !== 1 && !numberInText(amount, q) && !spelledOut(amount, q)) return `${amount} is not in the question`
    }
    return f.money === null || inText(f.money, q) ? toDollars(f, q) : `${f.money} is not in the question`
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [f.assets.map(a => JSON.stringify([flat(nameAndTicker(a.name)?.[1] ?? (a.known && otherScript(a.name) ? nameAndTicker(a.known)?.[1] : null) ?? a.name), a.amount === 1 ? null : a.amount, a.claim])).sort(), f.money !== null && !DOLLARS.test(f.money.trim()), f.more]),
  run
}
