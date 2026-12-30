import { getJson, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, inText, numberInText, blockNumber, CLAIM, CLAIM_GUIDE } from './reader.mjs'

// ---- Currencies ----

const CURRENT = new Set(`AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNH CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GGP GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS IMP INR IQD IRR ISK JEP JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG`.split(' '))
// Code, its successor, the date it was replaced, and how many of it made one of the successor.
const WITHDRAWN = new Map(`ATS EUR 1999-01-01 13.7603, BEF EUR 1999-01-01 40.3399, DEM EUR 1999-01-01 1.95583, ESP EUR 1999-01-01 166.386, FIM EUR 1999-01-01 5.94573, FRF EUR 1999-01-01 6.55957, IEP EUR 1999-01-01 0.787564, ITL EUR 1999-01-01 1936.27, LUF EUR 1999-01-01 40.3399, NLG EUR 1999-01-01 2.20371, PTE EUR 1999-01-01 200.482, GRD EUR 2001-01-01 340.75, SIT EUR 2007-01-01 239.64, CYP EUR 2008-01-01 0.585274, MTL EUR 2008-01-01 0.4293, SKK EUR 2009-01-01 30.126, EEK EUR 2011-01-01 15.6466, LVL EUR 2014-01-01 0.702804, LTL EUR 2015-01-01 3.4528, HRK EUR 2023-01-01 7.5345, BGN EUR 2026-01-01 1.95583, ANG XCG 2025-03-31 1, CUC CUP 2021-01-01 0.0416667, SLL SLE 2022-07-01 1000, VEF VES 2018-08-20 100000, MRO MRU 2018-01-01 10, STD STN 2018-01-01 1000, BYR BYN 2016-07-01 10000, ZMK ZMW 2013-01-01 1000, GHC GHS 2007-07-01 10000, ROL RON 2005-07-01 10000, TRL TRY 2005-01-01 1000000, ZWL ZWG 2024-04-08 2498.7242`
  .split(', ').map(s => { const [code, to, date, factor] = s.split(' '); return [code, { to, date, factor: Number(factor) }] }))
const CRYPTO = /^(btc|xbt|eth|weth|sol|xrp|ada|doge|ltc|bnb|bch|dot|link|avax|trx|matic|pol|shib|xlm|xmr|usdt|usdc|dai|eurc|eurt|pyusd|busd|bitcoins?|ethereum|ether|solana|ripple|cardano|dogecoin|litecoin|tether|usd coin|monero|polkadot|satoshis?|sats|cryptos?|cryptocurrency|stablecoins?|xau|xag|xpt|xpd|gold|silver)$/i

const flat = s => s.normalize('NFKC').toLowerCase().replace(/[“”"'’`]/g, '').replace(/\s+/g, ' ').replace(/^(the|a|an|one) /, '').trim()
const ALIAS = new Map()
const alias = (words, codes) => { for (const w of words.split('|')) ALIAS.set(w, codes.split(' ')) }
for (const code of [...CURRENT, ...WITHDRAWN.keys()]) {
  const named = n => new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'name', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n).replace(/^\d+ /, '')
  for (const w of [named(1), named(2), new Intl.DisplayNames('en', { type: 'currency' }).of(code)]) alias(flat(w), code)
  alias(code.toLowerCase(), code)
}
alias('$|us$|usd$|$us|dollar|dollars|buck|bucks|greenback|u.s. dollar|u.s. dollars|american dollar|american dollars|united states dollar|united states dollars', 'USD')
alias('€|euro|euros', 'EUR'); alias('£|pound|pounds|sterling|pound sterling|pounds sterling|quid|british pound|british pounds|uk pound|uk pounds', 'GBP')
alias('c$|ca$|can$|cad$|$ca|$can|canadian|loonie|loonies', 'CAD'); alias('a$|au$|aud$|aussie dollar|aussie dollars', 'AUD'); alias('nz$|kiwi dollar|kiwi dollars', 'NZD')
alias('hk$', 'HKD'); alias('s$|sg$', 'SGD'); alias('r$|real|reais|reals', 'BRL'); alias('nt$', 'TWD'); alias('mx$|mex$', 'MXN')
alias('yen|jp¥', 'JPY'); alias('yuan|renminbi|rmb|cn¥|chinese renminbi|onshore yuan|onshore renminbi', 'CNY'); alias('offshore yuan|offshore renminbi|offshore rmb|offshore chinese yuan', 'CNH'); alias('¥', 'JPY CNY')
alias('krona|kronor|swedish krona|swedish kronor|svenska kronor|swedish crown|swedish crowns', 'SEK'); alias('norwegian crown|norwegian crowns|norska kronor|norske kroner', 'NOK'); alias('danish crown|danish crowns|danska kronor|danske kroner', 'DKK')
alias('krone|kroner', 'NOK DKK'); alias('kr|kr.|crown|crowns|scandinavian krona|scandinavian kronor', 'SEK NOK DKK ISK')
alias('czech crown|czech crowns|koruna|korunas|kč', 'CZK'); alias('franc|francs|swiss franc|swiss francs|sfr', 'CHF'); alias('cfa|cfa franc|cfa francs|fcfa', 'XOF XAF')
alias('₹|indian rupee|indian rupees', 'INR'); alias('rupee|rupees|rs|₨', 'INR PKR LKR NPR MUR'); alias('peso|pesos', 'MXN ARS CLP COP PHP DOP UYU CUP'); alias('₱', 'PHP')
alias('dinar|dinars', 'KWD BHD JOD IQD RSD DZD TND LYD'); alias('dirham|dirhams', 'AED MAD'); alias('riyal|riyals|rial|rials', 'SAR QAR OMR IRR YER'); alias('shilling|shillings', 'KES TZS UGX SOS')
alias('won|₩|원', 'KRW'); alias('元', 'CNY TWD'); alias('ruble|rubles|rouble|roubles|₽|рубль|рубля|рублей', 'RUB'); alias('lira|liras|₺', 'TRY'); alias('zloty|zlotys|zlotych|zł', 'PLN'); alias('forint|forints|ft', 'HUF'); alias('baht|฿', 'THB')
alias('shekel|shekels|₪|nis', 'ILS'); alias('ringgit|rm', 'MYR'); alias('rupiah|rp', 'IDR'); alias('rand', 'ZAR'); alias('naira|₦', 'NGN'); alias('cedi|cedis|₵', 'GHS'); alias('hryvnia|₴', 'UAH'); alias('dong|₫', 'VND')
alias('leu|lei', 'RON MDL'); alias('lev|leva', 'BGN'); alias('kuna', 'HRK'); alias('deutsche mark|deutsche marks|deutschmark|deutschmarks|d-mark|german mark', 'DEM'); alias('taka|৳', 'BDT'); alias('soles|peruvian soles', 'PEN')
alias('us-dollar|dólar|dólares|dolar|dollaro|dollari|доллар|доллара|долларов|ドル|米ドル|美元|달러', 'USD'); alias('eur€|евро|ユーロ|欧元|유로', 'EUR'); alias('円|日本円|日元|엔', 'JPY'); alias('人民币|人民币元|人民元', 'CNY')
const ASSUMED = /^(\$|dollars?|bucks?|£|pounds?|francs?|krona|kronor|liras?|rubles?|yuan|reals?|dólar(es)?|dolar|dollar[oi]|доллар(а|ов)?|ドル|달러)$/

// What a wording stands for. `hint` is the code two readers agreed on; it settles only a wording this table leaves open.
export function currencyOf(text, hint = null) {
  if (text.length > LONGEST) return { fault: unknown('The wording given for a currency is too long to be one.', ['a known currency name or three-letter code']) }
  const t = flat(text), codes = ALIAS.get(t), sub = codes ? null : subunit(t)
  // "US cents" and "pence" name their currency; whose "cents" are meant is for the hint to say.
  if (sub?.code) return { code: sub.code, note: '' }
  if (codes?.length === 1) return { code: codes[0], note: ASSUMED.test(t) ? `"${text.trim()}" was read as ${plural(codes[0])}.` : '' }
  if (CRYPTO.test(t) || CRYPTO.test(hint ?? '')) return { fault: invalid(`${text} is not a national currency; this service covers currencies issued by states, not cryptocurrencies or metals.`, ['a national currency']) }
  if (codes?.includes(hint)) return { code: hint, note: `"${text.trim()}" was read as ${plural(hint)}.` }
  if (codes) return { fault: unknown(`"${text}" can mean several currencies (${codes.join(', ')}), so no rate was looked up.`, [`which currency "${text}" means`]) }
  if (hint !== null && (CURRENT.has(hint) || WITHDRAWN.has(hint))) return { code: hint, note: '' }
  return { fault: unknown(`"${text}" is not a currency this service knows.`, ['a known currency name or three-letter code']) }
}

const count = x => new Intl.NumberFormat('en-US', { maximumSignificantDigits: 15 }).format(x)
const name = (code, n) => new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'name', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n).replace(/^\d+ /, '')
const plural = code => name(code, 2)
const said = (x, code) => `${count(x)} ${name(code, x === 1 ? 1 : 2)}`
export const digitsOf = code => new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits
// An amount of money, with all its decimals if it has any: 1,393.90.
const money = (x, code) => `${Number.isInteger(x) ? count(x) : new Intl.NumberFormat('en-US', { minimumFractionDigits: digitsOf(code), maximumFractionDigits: 15 }).format(x)} ${name(code, x === 1 ? 1 : 2)}`
const sig = x => Number(x.toPrecision(6))
// Rounded to the currency's smallest unit; an amount of less than a hundred of those keeps four significant digits instead.
export function inUnits(x, code) {
  const d = digitsOf(code)
  return Math.abs(x) * 10 ** d < 100 ? Number(x.toPrecision(4)) : Number(x.toFixed(d))
}

// ---- Sources ----

const HOUR = 3600000, DAY = 24 * HOUR
// Market feeds that anyone can read on the Polygon chain: how many dollars one unit costs, and the move in percent after which a new figure is written.
// Every feed also writes at least one figure a day. Without this table the service falls back to the two daily sources.
export const FEEDS = {
  EUR: ['0x73366Fe0AA0Ded304479862808e02506FE556a98', 0.01], CAD: ['0xACA44ABb8B04D07D883202F99FA5E3c53ed57Fb5', 0.01], GBP: ['0x099a2540848573e94fb1Ca0Fa420b00acbBc845a', 0.01],
  AUD: ['0x062Df9C4efd2030e243ffCc398b652e8b8F95C6f', 0.05], SGD: ['0x8CE3cAc0E6635ce04783709ca3CC4F5fc5304299', 0.1], CHF: ['0xc76f762CedF0F78a439727861628E0fdfE1e70c2', 0.1],
  SEK: ['0xbd92B4919ae82be8473859295dEF0e778A626302', 0.3], JPY: ['0xD647a6fC9BC6402301583C91decC5989d8Bc382D', 0.3], NZD: ['0xa302a0B8a499fD0f00449df0a490DedE21105955', 0.3],
  CNY: ['0x04bB437Aa63E098236FA47365f0268547f6EAB32', 0.3], PLN: ['0xB34BCE11040702f71c11529D00179B2959BcE6C0', 0.3], MXN: ['0x171b16562EA3476F5C61d1b8dad031DbA0768545', 0.3],
  BRL: ['0xB90DA3ff54C3ED09115abf6FbA0Ff4645586af2c', 0.3], ILS: ['0x8d5eB34C509261533235b91350d359EdcB969D33', 0.3], TRY: ['0xd78325DcA0F90F0FFe53cCeA1B02Bb12E1bf8FdB', 0.3],
  KRW: ['0x24B820870F726dA9B0D83B0B28a93885061dbF50', 0.3], PHP: ['0x218231089Bebb2A31970c3b77E96eCfb3BA006D1', 0.1], IDR: ['0x80a5cb83ce268Ed11a6EFC4bBF0beC39dF35Db21', 0.3], COP: ['0xfAA9147190c2C2cc5B8387B4f49016bDB3380572', 0.3]
}
// PublicNode (publicnode.com/terms, Automated Access) and BlockVectra (blockvectra.com/en/terms, sections 14 and 22)
// allow automated use without a key; the Polygon endpoint already listed is kept as the third node.
const NODES = ['https://polygon-bor-rpc.publicnode.com', 'https://api.blockvectra.com/v1/polygon_mainnet/public', 'https://rpc-mainnet.matic.quiknode.pro']
// Currencies with a fixed official rate to one that has a feed.
const PEG = { XOF: ['EUR', 655.957], XAF: ['EUR', 655.957], KMF: ['EUR', 491.96775], XPF: ['EUR', 1000 / 8.38], BAM: ['EUR', 1.95583], CVE: ['EUR', 110.265], GIP: ['GBP', 1], FKP: ['GBP', 1], SHP: ['GBP', 1], JEP: ['GBP', 1], GGP: ['GBP', 1], IMP: ['GBP', 1], BND: ['SGD', 1] }
const FEED_AGE = 26 * HOUR, TABLE_AGE = 6 * DAY, APART = 0.03

const wait = ms => new Promise(r => setTimeout(r, ms))
const iso = ms => new Date(ms).toISOString()

async function node(url, address) {
  const r = await getJson(url, { timeout: 6000, tries: 1, body: { jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: address, data: '0xfeaf968c' }, 'latest'] } })
  if (!/^0x[0-9a-f]{320}$/i.test(r?.result ?? '')) throw new SourceError(`${new URL(url).host}: no usable reply`)
  const word = i => Number(BigInt('0x' + r.result.slice(2 + 64 * i, 66 + 64 * i))), at = word(3) * 1000
  if (!(word(1) > 0 && word(1) < 1e15) || at > Date.now() + 5 * 60000 || at < Date.now() - FEED_AGE) throw new SourceError(`${new URL(url).host}: a figure that is too old or impossible`)
  return { rate: 1e8 / word(1), at, round: r.result.toLowerCase() }
}
// A figure counts once two nodes report the same round with the same price and time, so that no single node can make one up.
const feed = memo(code => new Promise((done, fail) => {
  const votes = new Map(), faults = []
  Promise.all(NODES.map(async u => {
    try {
      const x = await node(u, FEEDS[code][0]), n = (votes.get(x.round) ?? 0) + 1
      votes.set(x.round, n); if (n === 2) done(x)
    } catch (e) { faults.push(e.message) }
  })).then(() => fail(new SourceError(`no two nodes agree on the ${code} feed${faults.map(m => `; ${m}`).join('')}`)))
}), 100, 15000)

const MIRRORS = ['https://latest.currency-api.pages.dev/v1/currencies/usd.min.json', 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json']
const TABLES = {
  async market() {
    let last
    for (const u of MIRRORS) try {
      const t = await getJson(u, { timeout: 7000, tries: 1 })
      if (t?.usd?.eur > 0) return new Map(Object.entries(t.usd).map(([k, rate]) => [k.toUpperCase(), { rate, date: t.date }]))
      throw new SourceError(`${new URL(u).host}: no rates in the reply`)
    } catch (e) { last = e }
    throw last
  },
  async banks() {
    const t = await getJson('https://api.frankfurter.dev/v2/rates?base=USD', { timeout: 8000 })
    if (!Array.isArray(t) || !t.length) throw new SourceError('api.frankfurter.dev: no rates in the reply')
    return new Map(t.map(r => [r.quote, { rate: r.rate, date: r.date }]))
  }
}
const SOURCE = { market: 'currency-api daily rates', banks: 'Frankfurter, a blend of central-bank reference rates' }
const usable = rate => Number.isFinite(rate) && rate > 0
// If a table cannot be fetched, the last good one still counts: every rate carries its own date, and one that is too old is never used.
const kept = {}
const table = memo(async key => {
  try { return kept[key] = await TABLES[key]() } catch (e) { if (kept[key]) return kept[key]; throw e }
}, 10, 30 * 60000)
async function daily(key, code) {
  const r = (await table(key)).get(code)
  const age = Date.now() - Date.parse(r?.date)
  return usable(r?.rate) && age < TABLE_AGE && age > -DAY ? r : null
}

// The currency market is shut from 17:00 New York time on Friday to 17:00 on Sunday, and for Christmas Day and New Year's Day.
export function marketClosed(ms) {
  const [y, m, d, h] = new Intl.DateTimeFormat('sv', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).format(ms).match(/\d+/g).map(Number)
  const day = new Date(Date.UTC(y, m - 1, d, h + 7))
  return [0, 6].includes(day.getUTCDay()) || ['12-25', '01-01'].includes(day.toISOString().slice(5, 10))
}

const LIVE = 'live mid-market rate', LATEST = 'latest mid-market rate, not live', DAILY = 'daily reference rate', PAST = 'historical daily reference rate', RANK = [LIVE, LATEST, DAILY, PAST]

// How many of a currency one US dollar buys now, or { fault }.
async function perDollar(code) {
  if (code === 'USD') return { rate: 1, type: LIVE, at: Infinity, sources: [], step: 0, checked: true }
  const slow = Promise.allSettled([daily('market', code), daily('banks', code)])
  const lead = async () => {
    if (PEG[code]) {
      const [root, factor] = PEG[code], r = await perDollar(root)
      return r.fault ? null : { ...r, rate: r.rate * factor, sources: [`${r.sources[0]} and the fixed rate of ${count(sig(factor))} ${code} per ${root}`] }
    }
    if (!FEEDS[code]) return null
    const { rate, at } = await feed(code)
    return { rate, at, type: Date.now() - at < HOUR && !marketClosed(Date.now()) ? LIVE : LATEST, sources: [`Chainlink ${code}/USD market feed on Polygon`], step: FEEDS[code][1] }
  }
  const [now] = await Promise.allSettled([lead()])
  // With a market figure in hand the cross-check may not hold up the answer for long.
  const dailies = await (now.value ? Promise.race([slow, wait(4000).then(() => [])]) : slow)
  const table = dailies.map((r, i) => r.value && { rate: r.value.rate, type: DAILY, at: Date.parse(r.value.date), sources: [SOURCE[['market', 'banks'][i]]], step: 0 }).filter(Boolean)
  const all = now.value ? [now.value, ...table] : table
  if (!all.length) {
    const down = [now, ...dailies].filter(r => r.status === 'rejected')
    if (down.length) throw new SourceError(down.map(r => r.reason.message).join('; '))
    return { fault: unknown(`No source has a current rate for ${plural(code)} (${code}).`, [`a current rate for ${code}`]) }
  }
  const [first, ...rest] = all, near = rest.filter(r => Math.abs(r.rate / first.rate - 1) <= APART)
  if (rest.length && !near.length) return { fault: unknown(`The sources disagree on ${plural(code)}: one US dollar buys ${all.map(r => `${count(sig(r.rate))} (${r.sources[0]}, ${iso(r.at).slice(0, 10)})`).join(' or ')}, so no rate is given.`, [`a rate for ${code} on which two sources agree`]) }
  // A pegged rate can come from the same table as the figure beside it, and that is no second source.
  const second = near.find(r => !first.sources[0].startsWith(r.sources[0]))
  return { ...first, checked: !!second, by: second?.sources[0] }
}

// The rate on a past day: the European Central Bank's fixing if it covers the currencies, otherwise the blend of all central banks.
const past = memo(async key => {
  const [date, quotes] = key.split(' '), url = `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${quotes}&date=${date}`
  const [ecb, blend] = await Promise.all([getJson(`${url}&providers=ECB`, { timeout: 8000 }), getJson(url, { timeout: 8000 })])
  const complete = t => Array.isArray(t) && quotes.split(',').every(q => t.some(r => r?.quote === q && usable(r.rate)))
  return complete(ecb) ? { rows: ecb, source: 'European Central Bank euro reference rates (free of charge at ecb.europa.eu), via Frankfurter' } : complete(blend) ? { rows: blend, source: SOURCE.banks } : null
}, 2000, HOUR)

// How many of `to` one `from` buys: { rate, type, at, basis, source } or { fault }.
async function quote(from, to, date) {
  if (from === to) return { rate: 1, type: 'same currency', at: Date.now(), basis: 'The two currencies are the same.', source: 'no rate needed', perUsd: {} }
  if (date) {
    const need = [...new Set([from, to])].filter(c => c !== 'USD'), got = await past(`${date} ${need.join(',')}`)
    if (!got) return { fault: unknown(`No source has a rate between ${from} and ${to} for ${date}.`, [`a published rate for ${date}`]) }
    const per = c => c === 'USD' ? 1 : got.rows.find(r => r.quote === c).rate, on = got.rows.map(r => r.date).sort()[0]
    return { rate: per(to) / per(from), type: PAST, at: Date.parse(on), basis: `This is the daily reference rate of ${on}${on === date ? '' : `, the last one published before ${date}`}, not a live quote.`, source: got.source, perUsd: { [from]: per(from), [to]: per(to) } }
  }
  const [a, b] = await Promise.all([perDollar(from), perDollar(to)]), bad = [a, b].find(x => x.fault)
  if (bad) return bad
  const type = RANK[Math.max(RANK.indexOf(a.type), RANK.indexOf(b.type))], at = Math.min(a.at, b.at), step = Math.max(a.step, b.step), sources = [...new Set([...a.sources, ...b.sources])]
  const when = `${iso(at).slice(0, 10)} ${iso(at).slice(11, 16)} UTC`
  const basis = type === DAILY ? `This is a daily reference rate dated ${iso(at).slice(0, 10)}, not a live quote.`
    : type === LIVE ? `This is the live mid-market rate at ${when}.`
      : `This is the latest mid-market rate, set ${when}, not a live quote: ${marketClosed(Date.now()) ? 'the currency market is closed' : `the feed adds a figure after a move of ${step}% or once a day`}.`
  const alone = [a, b].filter(x => !x.checked).length ? ' No second source was available to check it.' : ''
  return { rate: b.rate / a.rate, type, at, step: a.step + b.step, basis: basis + alone, source: sources.join(' and ') + ([a, b].some(x => x.by) ? `, checked against ${[...new Set([a.by, b.by].filter(Boolean))].join(' and ')}` : ''), perUsd: { [from]: a.rate, [to]: b.rate } }
}

// ---- Amounts ----

// The longest field, and the longest run of digits in a question, that is looked at. The server takes far longer texts, and the patterns below are not made for them.
export const LONGEST = 300

// Scale words of many languages with what they multiply by; a word that means different things in different languages has every meaning, the likeliest first.
const SCALE = new Map()
for (const [words, ...by] of [
  ['hundred hundreds hundra hundre hundert honderd cien cem сто yüz', 100], ['k thousand thousands grand tusen tusind tausend tsd duizend mille mila tysiąc tysiące tysięcy tys tisíc tis ezer tuhat tuhatta mie mii bin ribu rb nghìn ngàn тысяча тысячи тысяч тыс тисяча тисячі тисяч тис хиляди χιλιάδες ألف الف آلاف هزار हज़ार हजार אלף พัน', 1e3], ['mil', 1e6, 1e3], ['หมื่น', 1e4],
  ['lakh lakhs lac lacs लाख แสน', 1e5], ['m mm mn mio mln million millions miljon miljoner millionen miljoen millioner millón millones milhão milhões milione milioni milion miliony milionów milionů milioane millió miljoona miljoonaa milyon juta jt triệu миллион миллиона миллионов млн мільйон мільйони мільйонів милиона εκατομμύριο εκατομμύρια مليون ملايين میلیون मिलियन מיליון ล้าน', 1e6], ['crore crores करोड़', 1e7],
  ['b bn mrd mia md mld milliard milliards miljard miljarder milliarde milliarden milliarder miliardo miliardi miliard miliardy miliardów miliarda miliarde milliárd miljardi miljardia bilhão bilhões milyar miliar tỷ миллиард миллиарда миллиардов млрд мільярд мільярди мільярдів مليار ملياري میلیارد', 1e9], ['billion billions', 1e9, 1e12], ['tn trillion trillions triliun trilyon biljon biljoner billionen biljoen billón billones', 1e12]
]) for (const w of words.split(' ')) SCALE.set(w.normalize('NFKC'), by)
// Names of a hundredth (or another share) of a currency, some of which tell the currency too.
const SUB = new Map()
for (const [words, by, code] of [
  ['cent cents c ct cts ¢ centimes centime céntimo céntimos centimo centimos centavo centavos cêntimo cêntimos centesimo centesimi цент цента центов центи центів λεπτό λεπτά sentti senttiä santim sen セント 센트 分 סנט سنت सेंट', 0.01], ['角', 0.1],
  ['eurocent eurocents eurosent евроцент евроцента евроцентов ユーロセント 유로센트 欧分', 0.01, 'EUR'], ['dollarcent dollarcents 米セント 美分', 0.01, 'USD'], ['p pence penny pennies пенс пенсов пенса', 0.01, 'GBP'], ['öre ören', 0.01, 'SEK'], ['øre', 0.01], ['grosz grosze groszy', 0.01, 'PLN'],
  ['haléř haléře haléřů', 0.01, 'CZK'], ['fillér', 0.01, 'HUF'], ['rappen räppli', 0.01, 'CHF'], ['kuruş kurus', 0.01, 'TRY'], ['копейка копейки копеек kopeck kopecks kopek kopeks kopeken', 0.01, 'RUB'], ['копійка копійки копійок', 0.01, 'UAH'], ['paisa paise पैसा पैसे', 0.01, 'INR'],
  ['bani', 0.01, 'RON'], ['stotinki', 0.01, 'BGN'], ['agorot agora', 0.01, 'ILS'], ['halala halalas', 0.01, 'SAR'], ['satang สตางค์', 0.01, 'THB'], ['fils', 0.001], ['millimes', 0.001, 'TND'], ['銭', 0.01, 'JPY']
]) for (const w of words.split(' ')) SUB.set(w.normalize('NFKC'), { word: w, by, code })
const UNSPACED = new RegExp(`^(${[...SUB.keys()].filter(w => /[\p{sc=Han}\p{sc=Katakana}\p{sc=Hangul}]/u.test(w)).sort((a, b) => b.length - a.length).join('|')})`, 'u')
const AMERICAN = /^(u\.?s\.?a?\.?|united states|amer\S+|amér\S+|амер\S+)$/
// The one currency a word before "cents" tells: "US", "euro", "Canadian".
const whose = w => { const c = AMERICAN.test(w) ? ['USD'] : ALIAS.get(w) ?? ALIAS.get(`${w} dollars`); return c?.length === 1 ? c[0] : null }
// The subunit a lower-case text starts with, with up to two words that tell whose it is: { word, by, code } or null.
function subunit(rest) {
  const t = rest.trim().split(/[\s-]+/, 3).map(w => w.replace(/^\(|[.,;:?!)]+$/g, '')), cjk = rest.trim().match(UNSPACED)
  if (cjk) return SUB.get(cjk[1])
  for (let n = 0; n < t.length; n++) {
    const sub = SUB.get(t[n]), before = t.slice(0, n).join(' ')
    if (sub && (!n || t[n].length > 2 && whose(before))) return n ? { ...sub, code: whose(before) } : sub
  }
  return null
}
const share = (sub, code) => sub.word === 'fils' && ['AED', 'YER'].includes(code) ? 0.01 : sub.by
// Digits of every script as 0 to 9, halves and quarters as decimals, one kind of minus sign.
const ascii = s => s.replace(/(\d?)\s?([½¼¾])/g, (_, d, f) => `${d || 0}${{ '½': '.5', '¼': '.25', '¾': '.75' }[f]}`).normalize('NFKC').replace(/[−–]/g, '-').replace(/٫/g, '.').replace(/٬/g, ',')
  .replace(/\p{Nd}/gu, c => { const p = c.codePointAt(0), row = p & ~15; return String(/\p{Nd}/u.test(String.fromCodePoint(row)) ? p - row : p - row - 6) })
// East Asian numbers count in ten thousands: 3万5千, 1億2000万, 三十五, 만, 억.
const DIGIT = '〇零一二三四五六七八九', KOREAN = '영일이삼사오육칠팔구', SMALL_UNIT = { 十: 10, 百: 100, 千: 1e3, 십: 10, 백: 100, 천: 1e3 }, BIG_UNIT = { 万: 1e4, 萬: 1e4, 億: 1e8, 亿: 1e8, 兆: 1e12, 만: 1e4, 억: 1e8, 조: 1e12 }
const digitOf = c => '两兩'.includes(c) ? 2 : KOREAN.includes(c) ? KOREAN.indexOf(c) : Math.max(0, DIGIT.indexOf(c) - 1)
const ONE_DIGIT = `[${DIGIT}两兩${KOREAN}]`, UNITS = `[${Object.keys({ ...SMALL_UNIT, ...BIG_UNIT }).join('')}]`
const EASTERN = `(?:(?:\\d[\\d.,]*\\s?|${ONE_DIGIT})?${UNITS}+\\s?)+(?:\\d[\\d.,]*|${ONE_DIGIT})?`
function eastern(s) {
  let total = 0, part = 0, n = null
  for (const [t] of s.matchAll(new RegExp(`\\d[\\d.,]*|${ONE_DIGIT}|${UNITS}`, 'g'))) {
    if (SMALL_UNIT[t]) { part += (n ?? 1) * SMALL_UNIT[t]; n = null } else if (BIG_UNIT[t]) { total += (part + (n ?? 0) || 1) * BIG_UNIT[t]; part = 0; n = null } else n = /\d/.test(t) ? Number(t.replace(/,/g, '')) : digitOf(t)
  }
  return total + part + (n ?? 0)
}
const WESTERN = "\\d{1,3}(?:[ '’_]\\d{3})+(?!\\d)(?:[.,]\\d+)?|\\d[\\d.,]*(?:e\\+?\\d{1,2}(?!\\d))?|\\.\\d+"
const AMOUNT = new RegExp(`^(\\D*?)(?:(${EASTERN})|(${WESTERN}))(.*)$`, 's')
const MINUS = /^(minus|negative|menos|moins|meno|минус|マイナス|负|負|마이너스)(?=[\s\d])\s*/

// The plain numbers a written one can stand for: "1,234" is 1234 before 1.234, and "1.234" the other way round.
function readings(written) {
  const num = written.replace(/[ '’_]/g, '').replace(/[.,]+$/, ''), marks = num.match(/[.,]/g) ?? []
  if (/e/.test(num) || !marks.length) return [Number(num)]
  const last = Math.max(num.lastIndexOf('.'), num.lastIndexOf(',')), grouped = Number(num.replace(/[.,]/g, '')), decimal = Number(`${num.slice(0, last).replace(/[.,]/g, '')}.${num.slice(last + 1)}`)
  if (new Set(marks).size === 2) return marks.indexOf(marks.at(-1)) === marks.length - 1 ? [decimal] : []
  if (marks.length > 1) return /^\d{1,3}([.,]\d{2,3})*[.,]\d{3}$/.test(num) ? [grouped] : []
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(num)) return marks[0] === ',' ? [grouped, decimal] : [decimal, grouped]
  return [decimal]
}
// ---- Numbers in words ----

// Per language: 0 to 19; 20 to 90; hundred; thousand; "and"; the decimal mark; a half; other values. A slash parts spellings, a dash means there is no such word.
const TONGUES = [
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen;twenty thirty forty fifty sixty seventy eighty ninety;hundred;thousand;and;point;half;',
  'null ein/eins/eine/einen/einem/einer zwei/zwo drei vier fünf/fuenf sechs sieben acht neun zehn elf zwölf/zwoelf dreizehn vierzehn fünfzehn/fuenfzehn sechzehn siebzehn achtzehn neunzehn;zwanzig dreißig/dreissig vierzig fünfzig/fuenfzig sechzig siebzig achtzig neunzig;hundert;tausend;und;komma;halb/halbe/halben/halber/halbes;anderthalb 1.5',
  'nul een/één twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien;twintig dertig veertig vijftig zestig zeventig tachtig negentig;honderd;duizend;en/ën;komma;half/halve;anderhalf 1.5 anderhalve 1.5',
  'zéro/zero un/une deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize - - -;vingt/vingts trente quarante cinquante soixante septante huitante/octante nonante;cent/cents;mille;et;virgule;demi/demie;',
  'cero un/uno/una/ún dos/dós tres/trés cuatro cinco seis/séis siete ocho nueve diez once doce trece catorce quince dieciséis/dieciseis diecisiete dieciocho diecinueve;veinte/veinti treinta cuarenta cincuenta sesenta setenta ochenta noventa;cien/ciento/cientos/cientas;mil;y;coma/punto;medio/media;quinientos 500 quinientas 500 setecientos 700 setecientas 700 novecientos 900 novecientas 900',
  'zero um/uma dois/duas três/tres quatro cinco seis sete oito nove dez onze doze treze quatorze/catorze quinze dezesseis/dezasseis dezessete/dezassete dezoito dezenove/dezanove;vinte trinta quarenta cinquenta sessenta setenta oitenta noventa;cem/cento;mil;e;vírgula/virgula/ponto;meio/meia;duzentos 200 duzentas 200 trezentos 300 trezentas 300 quatrocentos 400 quinhentos 500 quinhentas 500 seiscentos 600 setecentos 700 oitocentos 800 novecentos 900',
  'zero un/uno/una due tre/tré quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove;venti/vent trenta/trent quaranta/quarant cinquanta/cinquant sessanta/sessant settanta/settant ottanta/ottant novanta/novant;cento;mille/mila;e;virgola;mezzo/mezza;',
  'noll en/ett två/tva tre fyra fem sex sju åtta/atta nio tio elva tolv tretton fjorton femton sexton sjutton arton nitton;tjugo trettio fyrtio femtio sextio sjuttio åttio nittio;hundra;tusen;och;komma;halv/halvt;',
  'nul en/et/én/ét to tre fire fem seks syv otte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten;tyve tredive fyrre halvtreds tres halvfjerds firs halvfems;hundrede/hundred;tusind/tusinde;og;komma;halv/halvt;halvanden 1.5 halvandet 1.5',
  'null en/ett/én/ei to tre fire fem seks sju/syv åtte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten;tjue/tyve tretti/tredve førti femti seksti sytti åtti nitti;hundre;tusen;og;komma;halv/halvt;halvannen 1.5',
  'nolla yksi kaksi kolme neljä viisi kuusi seitsemän kahdeksan yhdeksän kymmenen yksitoista kaksitoista kolmetoista neljätoista viisitoista kuusitoista seitsemäntoista kahdeksantoista yhdeksäntoista;kaksikymmentä kolmekymmentä neljäkymmentä viisikymmentä kuusikymmentä seitsemänkymmentä kahdeksankymmentä yhdeksänkymmentä;sata/sataa;tuhat/tuhatta;-;pilkku;puoli;puolitoista 1.5',
  'zero jeden/jedno/jedna/jednego dwa/dwie trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście;dwadzieścia trzydzieści czterdzieści pięćdziesiąt sześćdziesiąt siedemdziesiąt osiemdziesiąt dziewięćdziesiąt;sto;tysiąc/tysiące/tysięcy;i;przecinek;pół;dwieście 200 trzysta 300 czterysta 400 pięćset 500 sześćset 600 siedemset 700 osiemset 800 dziewięćset 900 półtora 1.5',
  'ноль один/одна/одно/одного два/две три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать;двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто;сто;тысяча/тысячи/тысяч;-;целых/запятая;половина;двести 200 триста 300 четыреста 400 пятьсот 500 шестьсот 600 семьсот 700 восемьсот 800 девятьсот 900 полтора 1.5 полторы 1.5'
].map(line => {
  const [low, tens, hundred, thousand, and, point, half, other] = line.split(';'), words = new Map(), add = (w, v) => { if (w !== '-') for (const x of w.split('/')) words.set(x, v) }
  low.split(' ').forEach((w, n) => add(w, n)); tens.split(' ').forEach((w, n) => add(w, 20 + 10 * n))
  add(hundred, 100); add(thousand, 1000); add(and, 'and'); add(point, 'point'); add(half, 0.5)
  for (const [, w, v] of other.matchAll(/(\S+) (\S+)/g)) add(w, Number(v))
  return { words, part: new RegExp([...words.keys()].sort((a, b) => b.length - a.length).join('|'), 'uy') }
})
// "zweiundzwanzig" as [2, 'and', 20]; null if the word is not made of number words alone.
function parts({ words, part }, w) {
  if (words.has(w)) return [words.get(w)]
  const all = []
  for (part.lastIndex = 0; part.lastIndex < w.length;) { const m = part.exec(w); if (!m) return null; all.push(words.get(m[0])) }
  return typeof all[0] === 'number' && all.at(-1) !== 'and' ? all : null
}
// The value of a run of parts from the first on, and how many of them it takes: "two hundred and five", "zwei Komma fünf", "one and a half".
function sum(run) {
  let total = 0, part = null, last = 0, n = 0, joined = false, scale = 0
  for (; n < run.length; n++) {
    const v = run[n], r = (part ?? 0) % 100
    if (v === 'and') { if (part === null && !total) break; joined = true; continue }
    if (v === 'point') {
      if (part === null) break
      const tail = []; let k = n + 1
      while (Number.isInteger(run[k]) && run[k] < 100 && tail.length < 6) tail.push(run[k++])
      if (!tail.length) break
      const zeros = tail.findIndex(x => x > 0), rest = tail.slice(zeros < 0 ? tail.length : zeros)
      part = Number(`${part}.${tail.every(x => x < 10) ? tail.join('') : '0'.repeat(Math.max(zeros, 0)) + rest.reduce((a, b) => a === 4 && b === 20 ? 80 : a + b, 0)}`)
      n = last = k; joined = false
      if (run[n] >= 1000) { part *= run[n]; last = n + 1 }
      break
    }
    if (v >= 1000) {
      if (scale && v >= scale) { total = (total + (part ?? 0)) * v } else total += (part ?? 1) * v
      part = null; scale = v
    } else if (v === 100) { if (part !== null && !(part > 0 && part < 10 || part > 10 && part < 20)) break; part = (part ?? 1) * 100
    } else if (v === 1 && run[n + 1] === 0.5 && part !== null) continue
    else if (part === null || r === 0 && part > 0 && v < 100 || r >= 20 && r % 10 === 0 && v < 10 && v > 0 || r > 0 && r < 10 && v >= 20 && joined || r === 10 && v >= 7 && v < 10 || (r === 60 || r === 80) && v >= 10 && v < 20 || v === 0.5 && Number.isInteger(part)) part = (part ?? 0) + v
    else if (r === 4 && v === 20) part += 76
    else break
    joined = false; last = n + 1
  }
  return last ? { value: Number((total + (part ?? 0)).toPrecision(15)), used: last } : null
}
// Every number written in words in a lower-case text: { value, start, end }, in each language that can read it.
function spelled(s) {
  const tokens = [...s.matchAll(/\p{L}[\p{L}\p{M}]*/gu)].map(m => ({ w: m[0], start: m.index, end: m.index + m[0].length })), out = []
  for (const tongue of TONGUES) {
    const known = new Map(); let run = []
    const close = () => { while (run.length) { const x = typeof run[0].v === 'number' ? sum(run.map(p => p.v)) : null; if (x) out.push({ value: x.value, start: run[0].start, end: run[x.used - 1].end, only: x.used === 1 ? run[0].w : null }); run = run.slice(x?.used ?? 1) } }
    for (const t of tokens) {
      if (!known.has(t.w)) known.set(t.w, t.w.length > 60 ? null : parts(tongue, t.w))
      let vs = known.get(t.w)
      if (run.length && (run.length > 40 || !/^[\s-]*$/.test(s.slice(run.at(-1).end, t.start)))) close()
      if (!vs && run.length && t.w.length > 2 && SCALE.get(t.w)?.[0] >= 1000) vs = [SCALE.get(t.w)[0]]
      // "One and a half", "half a million"
      if (!vs && ['and', 0.5].includes(run.at(-1)?.v) && /^an?$/.test(t.w)) { run.at(-1).end = t.end; continue }
      // "Un cent" is one cent; a hundred is "cent" alone.
      if (t.w === 'cent' && run.at(-1)?.v === 1 || t.w === 'cents' && !run.length) vs = null
      if (vs) for (const v of vs) run.push({ v, ...t }); else if (run.length) close()
    }
    close()
  }
  return out
}

const ARTICLE = /^(an?|en|ett|et|eine?|einen|une?|un[oa]|uma?|een)$/i
// The values an amount can stand for, the likeliest first, and whatever is written with it, such as a currency.
export function amounts(text) {
  if (text.length > LONGEST) return { values: [], unit: '' }
  if (ARTICLE.test(text.trim())) return { values: [1], unit: '' }
  let s = ascii(text).trim().toLowerCase().replace(/(\d\s?)tkr\b/, '$1tusen kr').replace(/(\d\s?)mn?kr\b/, '$1miljoner kr')
  const sign = /^\W{0,2}-/.test(s) || MINUS.test(s) ? -1 : 1
  s = s.replace(MINUS, '').replace(/-/, sign < 0 ? '' : '-')
  const m = s.match(AMOUNT)
  let before, rest, numbers
  if (m) { [before, rest, numbers] = [m[1], m[4], m[2] ? [eastern(m[2])] : readings(m[3])] } else {
    const words = spelled(s).filter(w => w.only !== 'cent' || !/\S\s*$/.test(s.slice(0, w.start))).sort((a, b) => a.start - b.start || b.end - a.end), long = words.filter(w => w.start === words[0].start && w.end === words[0].end), whole = blockNumber(s.replace(/^a /, 'one '))
    const one = s.match(/^(an?|en|ett|et|eine?|une?|un[oa]|uma?|een)\s+/)
    if (long.length) [before, rest, numbers] = [s.slice(0, long[0].start).replace(/^an?\s+$/, ''), s.slice(long[0].end), [...new Set(long.map(w => w.value))]]
    else if (one) [before, rest, numbers] = ['', s.slice(one[0].length), [1]]
    else if (!Number.isNaN(whole)) [before, rest, numbers] = ['', '', [whole]]
    else return { values: [], unit: '' }
    // "Six cents" is 0.06 before it is the French 600, and "cinq cents" the other way round.
    const cents = long[0] && s.slice(long[0].start, long[0].end).match(/^(.+)\scents$/)
    if (cents && !rest.trim()) {
      const few = amounts(cents[1]).values[0], both = [few, 100 * numbers[0]], known = TONGUES[0].words.has(cents[1])
      const plain = (known ? both : both.reverse()).map(v => sign * v)
      return { values: plain.map(v => Number((v / 100).toPrecision(15))), unit: before.trim(), sub: SUB.get('cents'), plain }
    }
  }
  // "Mil millones" and "mil milhões" are thousands of millions; "mil" alone has two meanings.
  before = before.trim(); rest = rest.trim().replace(/^mil(?=\s+mil[lhõ])/, 'mille')
  const mil = /^mil(?![\p{L}\p{M}])/u.test(rest)
  let scales = [1], words = 0
  if (/^\d/.test(rest)) return { values: [], unit: '' }
  // Three scale words are enough for any amount, and each may double the number of readings.
  for (let w; words++ < 3 && (w = rest.match(/^([\p{L}\p{M}]+)\.?\s*/u)) && SCALE.has(w[1]); rest = rest.slice(w[0].length)) scales = SCALE.get(w[1]).flatMap(by => scales.map(x => x * by))
  const times = by => scales.flatMap(x => numbers.map(v => Number((sign * v * x * by).toPrecision(15)))).filter(Number.isFinite), sub = /^[cp]\$/.test(rest) ? null : subunit(rest)
  if (sub) return { values: times(sub.by), unit: before || (sub.code ?? '').toLowerCase(), sub, plain: times(1) }
  // "One dollar and ten cents"
  const more = rest.match(/^(\D{1,30}?)[\s,]+(?:(?:and|und|och|og|et|y|e|en|i)\s+)?(\d.*|\p{L}.*)$/su)
  if (more && ALIAS.has(flat(more[1]))) { const x = amounts(more[2]); if (x.sub && x.values[0] > 0 && x.values[0] < 1) return { values: times(1).map(v => Number((v + sign * x.values[0]).toPrecision(15))), unit: more[1] } }
  return { values: times(1), unit: [before, rest].filter(Boolean).join(' '), mil }
}
// What "mil" multiplies by: a thousand in Spanish and Portuguese, a million in English, Czech and Romanian; null if neither the currency nor the wording tells.
const MIL = [[1e3, 'ARS BOB BRL CLP COP CRC CUP DOP GTQ HNL MXN NIO PAB PEN PYG UYU VES AOA CVE MZN STN', /dólar|libra|iene|franco|corona|peso|rea(l|is)$/], [1e6, 'GBP AUD CAD NZD CZK RON', /dollar|pound|buck|quid/]]
const milOf = (code, wording) => (MIL.find(([, codes]) => codes.split(' ').includes(code)) ?? MIL.find(([, , words]) => words.test(wording)))?.[0] ?? null
// The amount in the main unit. `wording` is how its currency is written, which may name the subunit: "80" with "US cents".
function inMain(text, value, wording, code) {
  const a = amounts(text), by = wording && subunit(flat(wording)), at = value === null ? 0 : (a.plain ?? a.values).indexOf(value), size = x => Number(x.toPrecision(15))
  if (a.sub) { const i = value === null ? 0 : a.values.indexOf(value); return i >= 0 ? size(a.plain[i] * share(a.sub, code)) : at >= 0 ? size(value * share(a.sub, code)) : value }
  return by && at >= 0 && a.values.length ? size(a.values[at] * share(by, code)) : value ?? a.values[0]
}

// ---- One request ----

const today = () => iso(Date.now()).slice(0, 10)
// The day asked about as YYYY-MM-DD, null for now, or { fault }. Whether a written date lies ahead is decided here, not by the reader.
function dayOf({ time, date }) {
  if (time === 'now') return null
  if (time === 'yesterday') return iso(Date.now() - DAY).slice(0, 10)
  if (time === 'future' && !date) return { fault: unknown('A future exchange rate is not known, and this service makes no forecasts.', ['a date that is not in the future']) }
  if (time === 'unclear' || !date) return { fault: unknown('The question asks for a past rate without one exact day, so no past rate was looked up.', ['the exact date']) }
  const full = date.length === 10 ? date : [0, 1].map(n => `${Number(today().slice(0, 4)) - n}-${date}`).find(d => d <= today())
  if (new Date(`${full}T00:00Z`).toString() === 'Invalid Date' || iso(Date.parse(full)).slice(0, 10) !== full) return { fault: invalid(`${full} is not a real date.`, ['a valid date']) }
  if (full > today()) return { fault: unknown(`${full} has not come yet, so its exchange rate is not known.`, ['a date that is not in the future']) }
  return full === today() ? null : full
}

// What an item means, however it was written down: { from, to, day, amount, claim, claim_on, notes }, or { fault } if it cannot be answered.
// Readings are compared by this, and the answer is worked out from it. `kind` is "fx" for a rate, "convert" for an amount.
function settle(item, kind) {
  const want = [['from', item.from_code], ['to', item.to_code]].map(([k, hint]) => item[k] === null ? kind === 'fx' ? { code: 'USD', note: '' } : { fault: unknown(k === 'to' ? 'No currency to convert into was given.' : 'No currency to convert from was given.', [k === 'to' ? 'the currency to convert into' : 'the currency to convert from']) } : currencyOf(item[k], hint))
  const bad = want.find(x => x.fault); if (bad) return bad
  const [from, to] = want.map(x => x.code), notes = want.map(x => x.note)
  if (kind === 'fx' && from === 'USD' && to === 'USD' && (item.from === null || item.to === null)) return { fault: unknown('Only the US dollar is named; the other currency of the pair is missing.', ['the other currency']) }
  if (kind === 'fx' && from === to) return { fault: invalid(`Both currencies are ${from}; a rate needs two different ones.`, ['two different currencies']) }
  const day = dayOf(item); if (day?.fault) return day
  for (const code of [from, to]) {
    const w = WITHDRAWN.get(code)
    if (w && !(day && day < w.date)) return { fault: unknown(`${plural(code)} (${code}) no longer exist: ${plural(w.to)} (${w.to}) replaced them on ${w.date} at ${count(w.factor)} ${code} for 1 ${w.to}, so there is no current rate.`, [`a currency in use; ask for ${w.to} instead`]) }
  }

  let amount = null
  if (item.amount !== null) {
    const { unit, mil } = amounts(item.amount), own = unit && currencyOf(unit).code
    amount = inMain(item.amount, item.value, item.from, from)
    // A value given by the reader has been checked against the question; text sent as a field has not. "100 pounds" may be short for the Egyptian pounds in `from`.
    if (own && own !== from && !(item.value !== null && ASSUMED.test(flat(unit)))) return { fault: invalid(`The amount is given in ${own} but the currency to convert from is ${from}.`, ['one currency to convert from']) }
    if (amount === undefined || item.value === null && unit && !own && !ALIAS.get(flat(unit))?.includes(from)) return { fault: invalid(`"${item.amount}" is not a readable amount.`, ['an amount as a number']) }
    if (mil && item.value === null) {
      const by = milOf(from, `${flat(unit)} ${flat(item.from ?? '')}`.trim()), both = [amount / 1000, amount].map(count).join(' or ')
      if (!by) return { fault: unknown(`"${item.amount}" can mean ${both}, so nothing was converted.`, [`whether "${item.amount}" is ${both}`]) }
      amount = amount / 1e6 * by
    }
    if (!(Math.abs(amount) <= 1e18)) return { fault: invalid('The amount is too large to convert.', ['an amount of at most 1,000,000,000,000,000,000']) }
    if (amount < 0) return { fault: invalid(`${count(amount)} is negative; an amount to convert must be zero or more.`, ['an amount of zero or more']) }
  }
  // "One dollar" and "a dollar" ask for the plain rate, and there a stated result is a stated rate.
  const small = item.from !== null && subunit(flat(item.from)), cent = small && share(small, from)
  let { claim } = item
  if (claim) {
    const figure = inMain(item.claim_text ?? String(claim.figure), claim.figure, item.claim_text && item.to, to)
    if (figure !== claim.figure || item.claim_text && amounts(item.claim_text).sub) notes.push(`The stated figure was read as ${money(figure, to)}.`)
    claim = { ...claim, figure }
    if (cent && amount === null) amount = cent
  } else if (kind === 'fx' && cent && amount === cent) amount = null
  if (item.amount !== null && amount !== null && (small || amounts(item.amount).sub)) notes.push(`"${amounts(item.amount).sub ? item.amount : `${item.amount} ${item.from}`}" was read as ${money(amount, from)}.`)
  const single = amount === null || amount === 1, claim_on = claim && !single ? cent && amount === cent ? 'amount' : item.claim_on : 'rate'
  if (kind === 'fx' && single) amount = null
  if (kind === 'convert' && amount === null) { amount = 1; notes.push('No amount was given, so 1 was used.') }
  return { from, to, day, amount, claim, claim_on, notes, small, smallTo: item.to !== null && subunit(flat(item.to)) }
}
// The same text for every reading that leads to the same answer. A plain rate is answered in both directions, so the order of its pair decides nothing.
function meaning(item, kind) {
  const s = settle(item, kind); if (s.fault) return `refused: ${s.fault.status}`
  const pair = [s.from, s.to]
  return JSON.stringify([kind === 'fx' && s.amount === null && !s.claim ? pair.sort() : pair, s.amount, s.day, s.claim && [s.claim.figure, s.claim.compare, s.claim_on]])
}

// Gives { ok, head, basis, notes, fields, as_of, source } or a refusal.
async function one(item, kind) {
  const { fault, from, to, day, amount, claim, claim_on, notes, small, smallTo } = settle(item, kind); if (fault) return fault
  const q = await quote(from, to, day); if (q.fault) return q.fault
  const rate = sig(q.rate), back = sig(1 / q.rate), result = amount === null ? null : inUnits(amount * q.rate, to), was = day ? 'bought' : 'buys'
  let verdict = ''
  if (claim) {
    // A stated figure rarely has more than three digits, and a rate that is not live can be off by up to a percent.
    const real = claim_on === 'amount' ? result : rate, within = q.type === LIVE ? 0.005 : 0.01, { figure, compare } = claim
    verdict = judge(claim, real, within)
    if (compare === 'equal' && verdict.startsWith('No') && real === rate && judge(claim, back, within).startsWith('Yes')) verdict = `No, ${figure} is the pair the other way round (${plural(from)} per ${name(to, 1)}): `
    // A live feed can stand still while the market moves by less than its step.
    const edge = q.type === LIVE ? sig(q.step) : within * 100
    if (compare !== 'equal' && Math.abs(figure / real - 1) * 100 <= edge) notes.push(`That is within ${edge}% of ${figure}, ${q.type === LIVE ? 'less than the feed\'s own step, so the rate this minute' : 'so a live quote'} could fall on the other side.`)
  }
  if (smallTo) notes.push(`In ${smallTo.word}: ${count(sig((result ?? rate) / share(smallTo, to)))}.`)
  if (small && amount === null) notes.push(`1 ${small.word} is ${share(small, from)} ${plural(from)}, so it ${was} ${said(sig(q.rate * share(small, from)), to)}.`)
  const pair = `1 ${name(from, 1)} ${was} ${said(rate, to)}`
  const head = amount === null ? `${verdict}${pair}, and 1 ${name(to, 1)} ${was} ${said(back, from)}.` : `${verdict}${money(amount, from)} ${day ? 'was' : 'is'} ${money(result, to)} (${pair}).`
  const kinds = { rate_date: iso(q.at).slice(0, 10), rate_type: q.type }
  // For a rate, `rate` always is how many of the other currency one US dollar buys.
  const other = to === 'USD' ? from : to, per = q.perUsd[other]
  const fields = kind === 'fx' ? { rate: sig(per), currency: other, base: 'USD', inverse_rate: sig(1 / per), ...kinds } : { converted_amount: result, amount, from_currency: from, to_currency: to, rate, ...kinds }
  if (kind === 'fx' && from !== 'USD' && to !== 'USD') notes.push(`1 US dollar ${was} ${said(sig(per), other)}.`)
  return { ok: true, day, pair: `${from}/${to}${day ? ` on ${day}` : ''}`, head, basis: q.basis, notes: notes.filter(Boolean), fields, as_of: [LIVE, LATEST].includes(q.type) ? iso(q.at) : kinds.rate_date, source: q.source }
}

const UNABLE = { forecast: 'It makes no forecasts.', fees: 'Fees and the rates of particular banks, cards or shops are not known here.', advice: 'It gives no advice on when or what to trade.', other: 'This service gives the figures only; anything else in the question is left open.' }

const runs = (kind, list) => async ({ topic, items, unable = [], unread, long }) => {
  if (topic === 'other') return invalid(`This service gives ${kind === 'fx' ? 'exchange rates between' : 'conversions of an amount between'} national currencies; the question is about something else.`)
  if (long) return invalid(`A field is longer than ${LONGEST} characters.`, ['a currency and an amount in a few words'])
  if (unread) return unknown('The question says more than the fields do but does not name the currencies itself, so it could not be answered safely.', ['the currencies named in the question'])
  if (!items.length) return unknown('No currency was named.', ['the currencies'])
  if (items.length > 10) return unknown(`The question asks for ${items.length} rates; up to ten can be answered at a time.`, ['ten rates or fewer'])
  // A pair and its reverse are one rate; every refused part keeps its own reason.
  const each = items.filter((i, n) => settle(i, kind).fault || items.findIndex(j => meaning(j, kind) === meaning(i, kind)) === n)
  const done = await Promise.all(each.map(i => one(i, kind).catch(e => { if (!(e instanceof SourceError) || each.length === 1) throw e; return unknown(`The data source could not be read just now (${e.message}).`, ['a working data source']) })))
  // The fields describe the first current rate; a past one only if nothing else was asked.
  const good = done.filter(r => r.ok), refused = done.filter(r => !r.ok), first = good.find(r => !r.day) ?? good[0], uniq = a => [...new Set(a)]
  if (!first) return { ...(refused.find(r => r.status === 'cannot_determine') ?? refused[0]), answer: uniq(refused.map(r => r.answer)).join(' '), missing: uniq(refused.flatMap(r => r.missing)) }
  // Rates of different kinds or times are told apart by their pair.
  const bases = uniq(good.map(r => r.basis)), about = b => bases.length === 1 ? b : `${good.filter(r => r.basis === b).map(r => r.pair).join(', ')}: ${b}`
  const answer = [...good.map(r => r.head), ...bases.map(about), ...uniq(refused.map(r => r.answer)), ...uniq(good.flatMap(r => r.notes)), ...uniq(unable).map(u => UNABLE[u])].join(' ')
  return answered(answer, { ...first.fields, ...(each.length > 1 && { [list]: good.map(r => r.fields) }), missing: uniq(refused.flatMap(r => r.missing)) }, first.as_of, uniq(good.map(r => r.source)).join('; '))
}

// ---- Reading ----

const ITEM = S.obj({ from: S.maybeText, from_code: S.maybeText, to: S.maybeText, to_code: S.maybeText, amount: S.maybeText, value: S.maybeNumber, time: S.one('now', 'yesterday', 'date', 'unclear', 'future'), date: S.maybeText, claim: CLAIM, claim_text: S.maybeText, claim_on: S.one('rate', 'amount') })
// The currencies a text names beyond doubt, longest wording first, so that "Canadian dollar" is not also a US dollar.
const escaped = w => w.replace(/[.*+?^${}()|[\]\\$]/g, '\\$&')
// Letters of the scripts that put spaces between words; Japanese and Korean write a currency and what follows it as one.
const SPACED = '[\\p{sc=Latin}\\p{sc=Cyrillic}]'
const NAMES = new RegExp(`(?<!${SPACED})(?:${[...ALIAS.keys()].sort((a, b) => b.length - a.length).map(escaped).join('|')})(?!${SPACED})`, 'gu')
const named = q => {
  const codes = new Set([...flat(q).matchAll(NAMES)].map(([w]) => ALIAS.get(w)).filter(c => c.length === 1).map(c => c[0])), words = flat(q).split(/[\s-]+/)
  // "US cents" and "pence" name one too.
  words.forEach((w, n) => { for (const from of [n, n - 1, n - 2]) { const code = from >= 0 && SUB.has(w.replace(/[.,;:?!)]+$/, '')) && subunit(words.slice(from, n + 1).join(' '))?.code; if (code) codes.add(code) } })
  return codes
}
// Every value a number in the text can stand for, with the scale word after it. Of a text with hundreds of numbers only the first are looked at. `subs` are those followed by a subunit: the 80 of "80 cents", of which 0.8 is in `main`.
function figures(q) {
  const s = ascii(q).toLowerCase(), main = new Set(), subs = new Set(), add = (set, values) => { for (const v of values) set.add(Math.abs(v)) }
  let left = 400
  for (const m of s.matchAll(new RegExp(`${EASTERN}|${WESTERN}`, 'g'))) {
    if (!left--) break
    const a = amounts(s.slice(m.index, m.index + 60)), own = amounts(m[0]).values
    add(main, a.values); add(a.sub ? subs : main, a.sub ? [...own, ...a.plain] : own)
  }
  for (const { value, start, end, only } of spelled(s).slice(0, 400)) {
    // "to" is two in Danish and "once" eleven in Spanish, but not in an English question; "cents" is a hundred in French only after a number.
    if (/^(cents?|to|once|half)$/.test(only ?? '') && (only.startsWith('cent') || ENGLISH.test(q))) continue
    const a = amounts(`${value} ${s.slice(end, end + 60)}`)
    if (s.slice(start, end).endsWith(' cents')) add(main, amounts(s.slice(start, end)).values)
    add(main, a.values); add(a.sub ? subs : main, [value])
  }
  return { main, subs }
}
const ENGLISH = /\b(the|is|what|how|much|many|rate|does|worth|convert|in|for)\b/i
// A day written in words, such as "the fifth of May 2020".
const ORDINAL = /\b(first|second|third|(four|fif|six|seven|eigh|nin|ten|eleven|twelf|(thir|four|fif|six|seven|eigh|nine)teen|twentie|thirtie)th|christmas|new year'?s)\b/i
const powerOfTen = x => { const p = Math.log10(x); return p >= -2.001 && p <= 12.001 && Math.abs(p - Math.round(p)) < 1e-9 }
// Whether the value a reader gives is the amount it copied, and that amount is in the question. `wording` is the currency it is in.
function amountFits(amount, value, wording, q, { main, subs }) {
  const { values, unit, sub, plain = [] } = amounts(amount), size = Math.abs(value), written = main.has(size) || numberInText(value, q), strange = unit !== '' && !ALIAS.has(flat(unit))
  if (value === null) return values.length > 0 && !(strange && !/\d/.test(amount)) && (inText(amount, q) || main.has(Math.abs(values[0])))
  if (!inText(amount, q) && !written) return false
  // "80 cents" copied without the cents would be 80 dollars.
  if (!sub && !(wording && subunit(flat(wording))) && subs.has(size) && !main.has(size)) return false
  if (values.includes(value) || plain.includes(value) || !values.length) return values.length > 0 || !/\d/.test(amount)
  if (value < 0 ? values[0] > 0 && !/[-−–]\s?\p{Sc}?\s?\d|minus|negativ|menos|moins|meno|минус|マイナス|负|負|마이너스/iu.test(q) : values[0] < 0) return false
  // The scale word was left out of the copy, or it is one this table does not have; so are the words after "trois" in "trois quarts".
  if (strange && !/\d/.test(amount) && inText(amount, q)) return true
  return values.some(v => Math.abs(v) === size || v !== 0 && (written || strange && size > Math.abs(v)) && powerOfTen(size / Math.abs(v)))
}
// The start and the end of a very long text. Some characters grow eighteenfold when normalised, so it is measured again after that.
const ends = q => {
  const cut = s => s.length > 20000 ? `${s.slice(0, 10000)} ${s.slice(-10000)}` : s, short = cut(q), full = short.normalize('NFKC')
  return full.length > 20001 ? cut(full) : short
}
export const specOf = (kind, list) => ({
  effort: 'low',
  schema: S.obj({ topic: S.one('currency', 'other'), items: S.list(ITEM), unable: S.list(S.one('forecast', 'fees', 'advice', 'other')) }),
  guide: `Service: ${kind === 'fx' ? 'gives the exchange rate between two currencies' : 'converts an amount of money from one currency into another'}, today or on a past day.
- topic: "currency" if the question asks for an exchange rate or a conversion between currencies, even if a currency is missing, unknown, withdrawn or a cryptocurrency. It need not be a sentence: a log line, a ticket, a table, a note or a form that lacks a rate or needs one is a request for it. "other" for anything else.
- items: one entry for each rate or conversion asked for, in the order of the question. "100 USD in EUR and GBP" is two entries. A question that names several days for one pair has one entry for each day. A pair and its reverse are one entry.
- from and to: each currency exactly as written, with a word that tells which country's it is ("Canadian dollars", "$", "kr", "C$", "EUR"); null if none is written. A subunit is written as it is ("US cents", "öre"), with the code of its currency. A currency that is only referred to ("the other one", "that currency") is copied in those words, without a code. ${kind === 'fx' ? 'For a pair such as EUR/USD, from is the first and to the second. For "how many SEK does a dollar buy", from is the dollar. For "the krona against the dollar" from is the krona. If only one currency is named, put it in to and leave from null.' : 'from is the currency the amount is in, and to is the one wanted. If the question fixes the amount to be received ("how many dollars do I need for 500 euros"), from is the currency of that amount (euros). If only one currency is named, it is the one the amount is in: put it in from and leave to null.'}
- from_code and to_code: the three-letter ISO code each wording stands for, whatever its language, null if it is unknown or unclear. For a wording several countries share ("kr", "kroner", "pesos", "rupees"), give a code only if the question names the country or is written in a language that settles it (Swedish for SEK); otherwise null. "Dollar" on its own is USD and "pound" on its own is GBP, in any language.
- amount: the amount to convert exactly as written, with its sign and its scale word ("1.5 million", "2k", "1.234,56", "-50", "minus 50", "fifty"), without the currency but with a subunit ("80 cents", "50 öre"); null if none is given. ${kind === 'fx' ? 'For the rate of one unit ("1 USD", "a dollar") use null.' : 'For "1 USD", "a dollar" or "one dollar" it is that 1, "a" or "one".'}
- value: that amount as a plain number in the main unit (0.8 for "80 cents"), else null.
- time: "now" if the question asks for the current rate or gives no time; "yesterday"; "date" for one exact day, even if it seems to lie ahead; "unclear" for a past time that is not one exact day ("last week", "in 2019", 03/04/2020 where day and month could be swapped); "future" for a forecast or a coming time without a date.
- date: the exact day written in the question as YYYY-MM-DD, or MM-DD if no year is written; else null.
- claim: about ${kind === 'fx' ? 'the rate, as "to" per one "from": put the currencies in the order the figure is stated in, so in "is the euro at 1.10 dollars" from is the euro' : 'the converted amount or the rate'}. ${CLAIM_GUIDE}
- claim_text: the claimed figure exactly as written, with its scale word and its unit ("80 US cents", "1.10 dollars", "twee euro"); null if claim is null. In claim, figure is in the main unit: 0.8 for "80 US cents".
- claim_on: "amount" if the claimed figure is the converted amount, otherwise "rate".
- unable: anything else the question asks for: "forecast" (where a rate is heading), "fees" (charges, or the rate of a particular bank, card or shop), "advice" (whether or when to buy or sell), "other"; empty if there is nothing else.`,
  check: (f, question) => {
    if (f.items.length > 10) return null
    // No amount has hundreds of digits, and looking for one in such a run takes very long.
    const q = ends(question).replace(/[\d.,]+/g, m => m.length > LONGEST ? ' ' : m)
    const codes = named(q), found = figures(q), numbers = (ascii(q).match(/\d+/g) ?? []).map(Number)
    for (const i of f.items) {
      const t = [i.from, i.to].find(x => x !== null && !inText(x, q) && !codes.has(currencyOf(x).code)); if (t !== undefined) return `"${t}" is not in the question`
      if (i.time === 'date' ? i.date === null : i.time === 'now' && i.date !== null) return 'the time and the date do not agree'
      if (i.date !== null && ['date', 'future'].includes(i.time)) {
        const m = i.date.match(/^(\d{4})?-?(\d\d)-(\d\d)$/); if (!m) return `"${i.date}" is not a date`
        const [year, day] = [Number(m[1]), Number(m[3])], whole = numbers.includes(Number(i.date.replaceAll('-', '')))
        const inWords = ORDINAL.test(q) && !numbers.some(n => n >= 1 && n <= 31)
        if (!whole && (m[1] && !numbers.includes(year) && !numbers.includes(year % 100) || !numbers.includes(day) && !found.main.has(day) && !inWords)) return `date ${i.date} is not in the question`
      }
      if (i.amount !== null && !amountFits(i.amount, i.value, i.from, q, found)) return `${i.value} is not the amount "${i.amount}", or it is not in the question`
      if (i.claim && !amountFits(i.claim_text ?? String(i.claim.figure), i.claim.figure, i.claim_text && i.to, q, found)) return `${i.claim.figure} is not the claimed figure "${i.claim_text}", or it is not in the question`
    }
    return null
  },
  key: f => {
    const parts = f.topic === 'other' ? ['refused: invalid_input'] : f.items.length ? f.items.map(i => meaning(i, kind)) : ['refused: cannot_determine']
    if (parts.every(p => p === 'refused: invalid_input')) return 'refused: invalid_input'
    return JSON.stringify([...new Set(parts.filter(p => !p.startsWith('refused'))), ...parts.filter(p => p.startsWith('refused'))].sort())
  },
  run: runs(kind, list)
})

// ---- Fields sent on their own ----

export const text = x => typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
// The answer to fields of which one is too long to be a currency or an amount, or null.
export const tooLong = (...given) => given.some(x => typeof x === 'string' && x.length > LONGEST) ? { topic: 'currency', items: [], long: true } : null
export const item = more => ({ from: null, from_code: null, to: null, to_code: null, amount: null, value: null, time: 'now', date: null, claim: null, claim_text: null, claim_on: 'rate', ...more })
const PLAIN = new Set(`what whats is are the current currently live spot latest mid market midmarket rate rates exchange fx forex of for to in from a an one 1 per vs versus against please give me get now today todays right much many how do does will buy buys worth value convert conversion converted between and pair quote price currency tell show at i can you amount into equal equals`.split(' '))
const wordings = code => [...ALIAS].filter(([, codes]) => codes.includes(code)).map(([w]) => w).sort((a, b) => b.length - a.length)
const strip = (q, code) => wordings(code).reduce((s, w) => s.replace(new RegExp(`(?<![\\p{L}])${escaped(w)}(?![\\p{L}])`, 'gu'), ' '), q)
// The fields, or null if the question sent with them says more than they do, so that it must be read itself.
export function withQuestion(body, asked, codes, amount = null) {
  const q = text(body.query); if (!q) return asked
  if (q.length > LONGEST) return null
  let left = q.normalize('NFKC').toLowerCase().replace(/[’']/g, ''), all = true
  // The dollar comes last, or "Canadian dollar" would lose its second word first.
  for (const c of [...codes].sort((a, b) => (a === 'USD') - (b === 'USD'))) { const rest = strip(left, c); if (c !== 'USD' && rest === left) all = false; left = rest }
  const words = left.match(/[\p{L}\p{N}]+(?:[.,]\d+)*/gu) ?? []
  if (words.every(w => PLAIN.has(w) || amount !== null && amounts(w).values.includes(amount))) return asked
  return all ? null : { ...asked, unread: true }
}

const PAIR = /^([A-Za-z]{3})\s*[/\-_ ]?\s*([A-Za-z]{3})$/
export const fx = specOf('fx', 'rates')
export function direct(b) {
  const long = tooLong(b.currency); if (long) return long
  const currency = text(b.currency); if (!currency) return null
  const m = currency.match(PAIR), pair = m && !ALIAS.has(flat(currency)) && [m[1], m[2]].every(c => ALIAS.get(c.toLowerCase())?.[0] === c.toUpperCase())
  const [from, to] = pair ? [m[1], m[2]] : [null, currency]
  return withQuestion(b, { topic: 'currency', items: [item({ from, to })] }, ['USD', ...[from, to].filter(Boolean).map(c => currencyOf(c).code).filter(c => c && c !== 'USD')])
}
export const fields = ['rate', 'currency', 'base', 'inverse_rate', 'rate_type', 'rate_date']
