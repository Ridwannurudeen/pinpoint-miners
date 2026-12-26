import { getJson, limiter, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText, blockNumber } from './reader.mjs'

// Two servers of the same open-source explorer. If one does not answer, the other is asked, and stays first from then on.
const HOSTS = ['https://mempool.space/api', 'https://mempool.emzy.de/api']
let host = 0
const api = async path => {
  const used = host
  for (const h of [used, 1 - used]) {
    try { const out = await getJson(HOSTS[h] + path, { timeout: 6000, tries: 1 }); host = h; return out } catch (e) { if (!(e instanceof SourceError)) throw e }
  }
  return getJson(HOSTS[used] + path, { tries: 1 })
}
const lim = limiter({ parallel: 6 })
const page = memo(top => lim(() => api(`/v1/blocks/${top}`)))
const priceAt = memo(ts => lim(() => api(`/v1/historical-price?currency=USD&timestamp=${ts}`)))
const HASHES = 2 ** 32
const BITCOIN = /^(bitcoin|btc)\b(?!\s*(cash|sv|gold|diamond|testnet))/i

export const subsidyAt = h => { const n = Math.floor(h / 210000); return n >= 64 ? 0 : Math.floor(50e8 / 2 ** n) }
export const hashprice = (sats, difficulty) => sats * 86400 * 1e15 / (difficulty * HASHES)

async function window144(height) {
  // Pages are aligned so neighbouring questions share cached calls.
  const low = Math.max(0, height - 143), tops = []
  for (let t = Math.floor(height / 15) * 15 + 14; t >= low; t -= 15) tops.push(t)
  const tip = await api('/blocks/tip/height')
  const blocks = (await Promise.all(tops.map(t => page(Math.min(t, tip))))).flat()
  const byHeight = new Map(blocks.map(b => [b.height, b]))
  const out = []
  for (let h = low; h <= height; h++) { const b = byHeight.get(h); if (!b) throw new Error(`block ${h} missing from source`); out.push(b) }
  return out
}

const PER = { th: [1e-3, 'TH/s'], ph: [1, 'PH/s'], eh: [1e3, 'EH/s'] }, BASIS = { block: "from that block's own subsidy and fees", none: 'from the subsidy alone, without fees' }
const round = (x, d) => Number(x.toFixed(d)), exact = x => Number(x.toPrecision(12)), dollars = x => `$${x.toFixed(2)}`

async function run(f) {
  const { topic, coin, when, date, hashes } = f, heights = [...new Set(f.heights.map(blockNumber))]
  if (topic === 'other') return invalid('This service reports what bitcoin mining power earns at a block height.')
  if (coin !== null && !BITCOIN.test(coin)) return unknown(`Only Bitcoin is covered, not ${coin}.`, [`a data source for ${coin}`])
  if (heights.some(h => h < 0 || !Number.isInteger(h))) return invalid('A block height must be a whole number, zero or higher.', ['a valid block height'])
  const bad = hashes.find(h => !/^[0-9a-f]{64}$/i.test(h)); if (bad) return invalid(`"${bad}" is not a valid block hash: it needs 64 hexadecimal characters.`, ['a valid block hash'])
  const day = when === 'date' && date ? Date.parse(date) / 1000 : null
  if (day !== null && day < Date.UTC(2009, 0, 3) / 1000) return invalid('Bitcoin started on 3 January 2009, so there is no earlier hashprice.', ['a later date'])
  if (day !== null && day * 1000 > Date.now()) return unknown(`${date} has not happened yet, so its hashprice is not known.`, ['a past date'])
  if (!heights.length && !hashes.length && when !== 'now' && day === null) return unknown('No block height or exact date was given, and the answer depends on it.', ['the block height'])
  if (heights.length + hashes.length > 5) return unknown('Up to five blocks can be compared at a time.', ['five blocks or fewer'])
  const tip = await api('/blocks/tip/height')
  for (const h of hashes) {
    const b = await api(`/block/${h.toLowerCase()}`); if (!b) return unknown(`No Bitcoin block has the hash ${h}.`, ['a known block hash'])
    if (!heights.includes(b.height)) heights.push(b.height)
  }
  if (when === 'now') heights[0] ??= tip
  if (day !== null && !heights.length) {
    // The last block of that day (UTC), so that the 144 blocks before it are about that day's.
    const end = day + 86400; heights.push(end * 1000 > Date.now() ? tip : (await api(`/v1/mining/blocks/timestamp/${end - 1}`)).height)
  }
  const late = heights.find(h => h > tip); if (late !== undefined) return unknown(`Block ${late} has not been mined yet; the latest is ${tip}.`, [`Bitcoin reaching block ${late}`])
  if (heights.length === 1) return at(heights[0], f)
  const each = (await Promise.all(heights.map(h => at(h, { ...f, claim: null })))).sort((a, b) => b.result - a.result)
  const [top, next] = each, gap = top.result && next.result ? `Block ${top.block_height} is ${Number((100 * (top.result / next.result - 1)).toPrecision(2))}% (${Number((top.result - next.result).toPrecision(6))} ${top.result_unit}) above block ${next.block_height}. ` : ''
  return { ...top, answer: `${gap}Highest first: ${each.map(r => r.answer).join(' ')}`, compared: each.map(r => ({ block_height: r.block_height, result: r.result, result_unit: r.result_unit })) }
}

async function at(height, { when, date, hashes, fees: wanted, money, per, claim, fleet, fleet_unit, joules_per_th: joules, usd_per_kwh: power, usd_per_btc: given }) {
  const blocks = await window144(height), b = blocks.at(-1)
  if (hashes.length === 1 && blocks.length && b.id !== hashes[0].toLowerCase() && when === 'height') return unknown(`Block ${hashes[0]} is not in Bitcoin's main chain.`, ['a block in the main chain'])
  const subsidy = subsidyAt(height), fees = b.extras.totalFees
  const meanFees = blocks.reduce((s, x) => s + x.extras.totalFees, 0) / blocks.length
  const basis = when === 'date' && wanted === 'block' ? 'mean_144' : wanted, average = `with fees averaged over the last ${blocks.length} blocks`
  const all = { block: hashprice(subsidy + fees, b.difficulty), mean_144: hashprice(subsidy + meanFees, b.difficulty), none: hashprice(subsidy, b.difficulty) }, main = all[basis]
  const p = given === null ? await priceAt(b.timestamp).catch(() => null) : null, row = p?.prices?.[0]
  const usd = given ?? (row?.USD > 0 && Math.abs(row.time - b.timestamp) < 2 * 86400 ? row.USD : null)
  if (usd === null && (money === 'usd' || power !== null)) return unknown(`No dated bitcoin price is available for block ${height}; it is ${round(main, 2)} sats per PH/s per day.`, ['a bitcoin price for that time'])
  const [scale, rate] = PER[per], unit = `${{ sats: 'sats', btc: 'BTC', usd: 'USD' }[money]} per ${rate} per day`
  const inUnit = x => { const v = x * scale * { sats: 1, btc: 1e-8, usd: usd / 1e8 }[money]; return money === 'sats' && per !== 'th' ? round(v, 2) : Number(v.toPrecision(7)) }
  const plain = v => v < 1e-6 && v > 0 ? v.toFixed(14).replace(/0+$/, '') : String(v)
  const result = inUnit(main), inUsd = main / 1e8 * usd, size = fleet === null ? null : fleet * PER[fleet_unit][0]
  let said = claim ? judge(claim, result, money === 'usd' ? 0.02 : 0.005) : ''
  if (said.startsWith('No') && claim.compare === 'equal' && basis === 'block' && judge(claim, inUnit(all.mean_144), 0.005).startsWith('Yes')) said = `${claim.figure} is the figure ${average}, not with that block's own fees: `
  const share = fees + subsidy ? round(100 * fees / (fees + subsidy), 1) : 0
  let more = basis === 'block' ? `; ${plain(inUnit(all.mean_144))}${money === 'sats' && per === 'ph' ? ' sats' : ''} ${average}. Fees were ${share}% of the block's reward.` : '.'
  if (size !== null) more += ` ${fleet} ${PER[fleet_unit][1]} would earn ${Math.round(main * size)} sats per day${usd ? ` (${dollars(inUsd * size)})` : ''} before costs.`
  // Joules per terahash x 1000 TH x 24 h / 1000 is the kWh one PH/s uses in a day.
  const kwh = joules === null ? null : joules * 24
  if (kwh !== null && power !== null) {
    const cost = kwh * power, left = inUsd - cost
    more = `${more} Power at ${joules} J/TH and $${power} per kWh costs ${dollars(cost)} per PH/s per day against ${dollars(inUsd)} earned.${size === null ? '' : ` For the fleet that is ${dollars(cost * size)} of power, leaving ${dollars(left * size).replace('$-', '-$')} of ${dollars(inUsd * size)} a day.`}`
    said ||= `${left > 0 ? 'Yes, it covers the power' : 'No, it does not cover the power'}: ${left > 0 ? `${dollars(left)} is left` : `${dollars(-left)} is lost`} per PH/s per day${size === null ? '' : ` (${dollars(Math.abs(left) * size)} for the fleet)`}, before pool fees and hardware. `
  } else if (kwh !== null && usd) more += ` At ${joules} J/TH the power is paid for up to $${(inUsd / kwh).toFixed(4)} per kWh.`
  if (given !== null) more += ` Dollar figures use the bitcoin price in the question, $${given}.`
  return answered(
    `${said}${plain(result)} ${unit} at Bitcoin block ${height}${when === 'date' ? `, the last of ${date} (UTC)` : ''}${usd && money !== 'usd' ? ` (about ${dollars(inUsd)}${per === 'ph' ? '' : ' per PH/s'})` : ''}, ${BASIS[basis] ?? average}${more}`,
    { result, result_unit: unit, block_height: height, difficulty: b.difficulty, subsidy_sats: subsidy, fees_sats: fees, fee_share_percent: share, mean_fees_sats: round(meanFees, 1), hashprice_sats_per_ph_day: exact(all.block), hashprice_144_block_sats_per_ph_day: exact(all.mean_144), hashprice_btc_per_ph_day: exact(all.block / 1e8),
      hashrate_eh_s: exact(b.difficulty * HASHES / 600 / 1e18), hashprice_usd_per_ph_day: usd ? round(all.block / 1e8 * usd, 4) : null, btc_usd: usd, method: '(subsidy + fees of the block) x 86400 x 1e15 / (difficulty x 2^32)' },
    `block ${height} (${new Date(b.timestamp * 1000).toISOString()})`, `https://mempool.space/block/${b.id}`)
}

export const hashpriceAt = {
  effort: 'low',
  schema: S.obj({ topic: S.one('mining_revenue', 'other'), coin: S.maybeText, when: S.one('height', 'now', 'date', 'not_stated'), heights: S.list(S.text), hashes: S.list(S.text), date: S.maybeText, fees: S.one('block', 'mean_144', 'none'), money: S.one('sats', 'btc', 'usd'), per: S.one('th', 'ph', 'eh'), claim: CLAIM, fleet: S.maybeNumber, fleet_unit: S.one('th', 'ph', 'eh'), joules_per_th: S.maybeNumber, usd_per_kwh: S.maybeNumber, usd_per_btc: S.maybeNumber }),
  guide: `Service: reports bitcoin hashprice (what a unit of hashing power earns per day), with the difficulty, subsidy, fees and hashrate behind it, at a block height or date.
- topic: "mining_revenue" if the question asks for hashprice, miner earnings per unit of hashrate, whether mining covers its power cost, or the difficulty, subsidy, fees or estimated hashrate at a block, even if the block is missing or impossible; "other" for anything else.
- coin: the coin asked about as written, or null if none is named.
- when: "height" if a block height or block hash is given in any form; "now" if the question asks for the current or latest value, or asks in the present tense with no time given; "date" if it gives a date or period instead of a height; "not_stated" if it refers to a past or particular block without giving its height.
- heights: each block height asked about, copied exactly as written ("709,632", "0xad400", "800 thousand", "minus 500"). If one height is written in two ways, give both. Do not convert it. Leave out numbers that are not block heights.
- hashes: each block hash given, copied exactly, malformed ones included; else empty.
- date: YYYY-MM-DD if when is "date" and one exact day is given, else null.
- fees: "mean_144" if it asks for fees averaged over a day or 144 blocks; "none" if it asks to leave fees out; otherwise "block".
- money and per: the unit the question wants the hashprice in, or the unit its claimed figure is stated in: "sats", "btc" or "usd" per "th" (TH/s), "ph" (PH/s) or "eh" (EH/s). If it names none, "sats" and "ph". The size of a fleet does not set the unit.
- claim: about the hashprice. ${CLAIM_GUIDE} A question whether mining pays is not a claim.
- fleet and fleet_unit: the size of the asker's own mining power as written, 50 and "ph" for 50 PH/s; else null and "ph".
- joules_per_th: the machines' power use in J/TH (the same as W per TH/s) if given, else null.
- usd_per_kwh: the power price in dollars per kWh, 0.05 for 5 cents, if given, else null.
- usd_per_btc: the bitcoin price in dollars the question says to use, if given, else null.`,
  check: (f, q) => {
    const h = f.heights.find(x => !inText(x, q) || Number.isNaN(blockNumber(x))) ?? f.hashes.find(x => !inText(x, q)); if (h !== undefined) return `block ${h} is not in the question`
    if ((f.when === 'height') !== (f.heights.length + f.hashes.length > 0) && f.topic !== 'other') return 'the time and the height do not agree'
    if (f.date !== null && !(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(f.date) && (q.includes(f.date.slice(0, 4)) || q.includes(f.date.slice(2, 4))))) return `date ${f.date} is not in the question`
    const n = [f.claim?.figure, f.fleet, f.joules_per_th, f.usd_per_btc].find(x => x != null && !numberInText(x, q)); if (n !== undefined) return `${n} is not in the question`
    if (f.usd_per_kwh !== null && !numberInText(f.usd_per_kwh, q) && !numberInText(round(f.usd_per_kwh * 100, 6), q)) return `${f.usd_per_kwh} is not in the question`
    return f.coin === null || BITCOIN.test(f.coin) || inText(f.coin, q) ? null : `coin ${f.coin} is not in the question`
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [BITCOIN.test(f.coin ?? 'btc') ? 'btc' : f.coin.toLowerCase(), f.when === 'now', [...new Set(f.heights.map(blockNumber))].sort(), f.hashes.map(h => h.toLowerCase()).sort(), f.date, f.fees, f.money, f.per, f.claim, f.fleet, f.fleet === null || f.fleet_unit, f.joules_per_th, f.usd_per_kwh, f.usd_per_btc]),
  run
}
