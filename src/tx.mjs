import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { getJson, memo, invalid, unknown, answered, SourceError } from './lib.mjs'
import { S, inText, numberInText, blockNumber } from './reader.mjs'

// The first `full` nodes keep the whole history, shown with transactions from early, middle and recent blocks; the rest forget old ones, so their "unknown" proves nothing.
// BlockMachine was removed because its terms allow internal or personal use only. Polygon PoS and OP Mainnet are left
// with two full-history nodes each: no other keyless provider whose terms confirm automated use keeps their old
// transactions, so "not found" there rests on two full nodes instead of three. Ethereum, Arbitrum One, Base, BNB Smart
// Chain and Sepolia still have three. PublicNode and BlockVectra now have confirmed automated-use terms (publicnode.com/terms,
// blockvectra.com/en/terms sections 14 and 22); on Polygon PublicNode is a lookup node that forgets old transactions,
// on BNB Smart Chain BlockVectra replaces BlockMachine as the fourth, lookup-only node, and on Sepolia BlockVectra takes
// the third full slot that dRPC held.
const CHAINS = {
  ethereum: { name: 'Ethereum', id: 1, coin: 'ETH', explorer: 'https://etherscan.io', full: 3, rpcs: ['https://ethereum-public.nodies.app', 'https://mainnet.rpc.sentio.xyz', 'https://ethereum-rpc.publicnode.com'] },
  polygon: { name: 'Polygon PoS', id: 137, coin: 'POL', explorer: 'https://polygonscan.com', full: 2, rpcs: ['https://matic.rpc.sentio.xyz', 'https://api.blockvectra.com/v1/polygon_mainnet/public', 'https://polygon-bor-rpc.publicnode.com'] },
  arbitrum: { name: 'Arbitrum One', id: 42161, coin: 'ETH', explorer: 'https://arbiscan.io', full: 3, rpcs: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-public.nodies.app', 'https://arbitrum-one.rpc.sentio.xyz'] },
  base: { name: 'Base', id: 8453, coin: 'ETH', explorer: 'https://basescan.org', full: 3, opStack: true, rpcs: ['https://base-public.nodies.app', 'https://base.rpc.sentio.xyz', 'https://mainnet.base.org'] },
  optimism: { name: 'OP Mainnet', id: 10, coin: 'ETH', explorer: 'https://optimistic.etherscan.io', full: 2, opStack: true, rpcs: ['https://mainnet.optimism.io', 'https://optimism.rpc.sentio.xyz', 'https://optimism-public.nodies.app'] },
  bnb: { name: 'BNB Smart Chain', id: 56, coin: 'BNB', explorer: 'https://bscscan.com', full: 3, rpcs: ['https://bsc-dataseed.bnbchain.org', 'https://bsc.nodereal.io', 'https://bsc.rpc.sentio.xyz', 'https://api.blockvectra.com/v1/bsc_mainnet/public'] },
  // A testnet: its coin is test ETH and it is never presented as Ethereum mainnet. The last node answers lookups but gave no receipt for old transactions when checked, so the first three are the ones with full history.
  sepolia: { name: 'Sepolia', id: 11155111, coin: 'test ETH', explorer: 'https://sepolia.etherscan.io', full: 3, testnet: true, rpcs: ['https://ethereum-sepolia-public.nodies.app', 'https://sepolia.rpc.sentio.xyz', 'https://api.blockvectra.com/v1/eth_sepolia/public', 'https://ethereum-sepolia-rpc.publicnode.com'] }
}
// Contracts of well-known tokens, read from their issuers' or the chains' own pages on 26 December 2026: tether.to, the USDT0 deployments page, developers.circle.com and circle.com/blog, chainlog.skyeco.com, docs.wbtc.network, docs.arbitrum.io, docs.base.org, specs.optimism.io, Polygon's network file and the BNB Chain blog. A symbol proves nothing: any contract can call itself USDT.
const BRIDGED = 'the bridged USDC.e, not issued by Circle', LISTED = Object.fromEntries(Object.entries({
  ethereum: [['usdt', 6, '0xdac17f958d2ee523a2206206994597c13d831ec7'], ['usdc', 6, '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'], ['eurc', 6, '0x1abaea1f7c830bd89acc67ec4af516284b1bc33c'], ['weth', 18, '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2'], ['dai', 18, '0x6b175474e89094c44da98b954eedeac495271d0f'], ['usds', 18, '0xdc035d45d973e3ec169d2276ddab16f1e407384f'], ['wbtc', 8, '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599']],
  polygon: [['usdc', 6, '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359'], ['usdc usdce', 6, '0x2791bca1f2de4661ed88a30c99a7a9449aa84174', BRIDGED], ['usdt usdt0', 6, '0xc2132d05d31c914a87c6611c10748aeb04b58e8f'], ['weth', 18, '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619'], ['wpol', 18, '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270']],
  arbitrum: [['usdc', 6, '0xaf88d065e77c8cc2239327c5edb3a432268e5831'], ['usdc usdce', 6, '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8', BRIDGED], ['usdt usdt0', 6, '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9'], ['weth', 18, '0x82af49447d8a07e3bd95bd0d56f35241523fbab1']],
  base: [['usdc', 6, '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'], ['eurc', 6, '0x60a3e35cc302bfa44cb288bc5a4f316fdb1adb42'], ['weth', 18, '0x4200000000000000000000000000000000000006']],
  optimism: [['usdc', 6, '0x0b2c639c533813f4aa9d7837caf62653d097ff85'], ['usdc usdce', 6, '0x7f5c764cbc14f9669b88837ca1490cca17c31607', BRIDGED], ['usdt usdt0', 6, '0x01bff41798a0bcf287b996046ca68b395dbc1071'], ['weth', 18, '0x4200000000000000000000000000000000000006']],
  bnb: [['wbnb', 18, '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c'], ['wbtc', 8, '0x39665e85a68a4d7328b8799135e2ff301a0ca86f']],
  sepolia: []
}).map(([chain, list]) => [chain, new Map(list.map(([names, decimals, address, note]) => [address, { names: names.split(' '), symbol: names.split(' ')[0].toUpperCase(), decimals, note }]))]))
const KNOWN = new Set(Object.values(LISTED).flatMap(m => [...m.values()].flatMap(t => t.names)))
const plain = s => (s ?? '').normalize('NFKC').replace(/₮/g, 'T').toLowerCase().replace(/[^a-z0-9]/g, '')
// The full names these tokens go by.
const ALIAS = new Map(Object.entries({ usdt: 'tether tetherusd usdtether tetherusdt tetherusdollar', usdc: 'usdcoin circleusd circleusdc usdcoincircle', usdce: 'bridgedusdc usdcoinpos usdcoinbridged', usdt0: 'tether0', eurc: 'eurocoin circleeuro', weth: 'wrappedether wrappedethereum wrappedeth', dai: 'daistablecoin makerdai', usds: 'skydollar usdsstablecoin', wbtc: 'wrappedbitcoin wrappedbtc', wbnb: 'wrappedbnb', wpol: 'wrappedpol wrappedpolygon wmatic wrappedmatic' }).flatMap(([symbol, names]) => names.split(' ').map(n => [n, symbol])))
const ticker = s => { const whole = plain(s), short = plain((s ?? '').replace(/\(.*?\)/g, '')); return ALIAS.get(whole) ?? ALIAS.get(short) ?? (KNOWN.has(short) ? short : whole) }
const isCovered = c => Object.hasOwn(CHAINS, c), ALL = Object.keys(CHAINS), COVERED = ALL.map(c => CHAINS[c].name).join(', ')
const OTHER_IDS = { 5: 'Goerli', 25: 'Cronos', 61: 'Ethereum Classic', 100: 'Gnosis', 130: 'Unichain', 204: 'opBNB', 250: 'Fantom', 324: 'zkSync Era', 1101: 'Polygon zkEVM', 42170: 'Arbitrum Nova', 43114: 'Avalanche', 59144: 'Linea', 80002: 'Polygon Amoy', 81457: 'Blast', 84532: 'Base Sepolia', 534352: 'Scroll' }

// The covered chain a wording, a chain id or an explorer address stands for; null if it names none; any other chain keeps its own name.
export function chainOf(text) {
  const n = text.toLowerCase().trim().replace(/^https?:\/\/(www\.)?/, '').replace(/[\s_-]+/g, ' ').replace(/^(on |the )+/, ''), id = n.match(/^(?:eip ?155:|chain ?(?:id)?[ :=#]*|id[ :=#]*)?(0x[0-9a-f]+|\d+)$/)
  if (id) return ALL.find(c => CHAINS[c].id === Number(id[1])) ?? OTHER_IDS[Number(id[1])] ?? `chain id ${Number(id[1])}`
  if (/^(?:eth(?:ereum)?[ _-]*)?sepolia\b/.test(n)) return 'sepolia'
  if (/sepolia|goerli|holesky|hoodi|amoy|mumbai|nova\b|testnet|chapel|zkevm|classic|\betc\b|pow\b|opbnb|beacon chain|ropsten|rinkeby|kovan|mainnet beta/.test(n)) return text.trim()
  if (!n || /^(evm|any|all|auto|unknown|none|null|n\/?a|not (given|specified|stated)|unspecified|crypto|blockchain|chain|network)( (chain|network|blockchain|compatible))?$/.test(n)) return null
  if (/^(base|coinbase base)\b|basescan/.test(n)) return 'base'
  if (/^(op|optimism|optimistic|opt)\b|optimistic\.etherscan|explorer\.optimism/.test(n)) return 'optimism'
  if (/^(bnb|bsc|bep ?20|binance)\b|bscscan/.test(n)) return 'bnb'
  if (/^(polygon|matic|pol)\b|polygonscan/.test(n)) return 'polygon'
  if (/^arb(itrum|itrium)?\b|arbiscan/.test(n)) return 'arbitrum'
  if (/^(ethereum|etherium|ether|eth|erc ?20|mainnet|main net|l1|layer 1)\b|^etherscan/.test(n)) return 'ethereum'
  return /^https?:/i.test(text) ? null : text.trim()
}

// Waits in ms: before one more node is asked, before a failed one is asked again, for a second node to confirm a find or to contradict "unknown" (less once enough nodes say it), and the most for a named chain, for the other chains, for the details and for one request; then how long a node that refuses is left aside, and one that is only busy, and a factor on the call limits.
export const pace = { next: 1000, again: 1000, confirm: 3000, doubt: 5000, settle: 1500, first: 15000, rest: 10000, details: 10000, request: 15000, away: 300000, busy: 30000, budget: 1, leave: () => aside.clear() }

// Calls waiting for the same node travel in one request. A connection can take seconds to open, so many lookups at once must not open many.
// Each asker has a share of the queue, askers take turns, and a call whose time is up is dropped.
const lanes = new Map(), QUEUE = 60, SHARE = 20, LOOKUPS = 120, LOOKUPS_EACH = 40, asker = new AsyncLocalStorage(), running = new Map()
// A node that answers 401, 403 or 429 is left aside: for minutes, or for a short time if it answered just before. `most` calls fit in one request to a node, and `per` calls in so many ms to all chains of an operator.
const aside = new Map(), lastAnswer = new Map(), LIMITS = [[/sentio/, { most: 5 }], [/blockvectra/, { most: 10, per: [18, 6000], spent: [] }]]
class Aside extends SourceError {}
const limitOf = url => LIMITS.find(([re]) => re.test(url))?.[1] ?? { most: 20 }
function take(queue, most) {
  const served = new Map(), rank = queue.map(j => { const n = served.get(j.who) ?? 0; served.set(j.who, n + 1); return n })
  const jobs = []; let n = 0
  for (const [j] of queue.map((j, i) => [j, rank[i]]).sort((a, b) => a[1] - b[1])) { if (jobs.length && n + j.calls.length > most) break; jobs.push(j); n += j.calls.length }
  return jobs
}
function pump(url) {
  const lane = lanes.get(url)
  lane.queue = lane.queue.filter(j => j.until > Date.now())
  while (lane.queue.length && lane.active < 3) {
    const jobs = take(lane.queue, limitOf(url).most)
    lane.queue = lane.queue.filter(j => !jobs.includes(j))
    lane.active++
    send(url, jobs.flatMap(j => j.calls)).then(r => { for (const j of jobs) j.resolve(r.splice(0, j.calls.length)) }, e => jobs.forEach(j => j.reject(e))).finally(() => { lane.active--; pump(url) })
  }
}
async function send(url, calls) {
  const r = await getJson(url, { timeout: pace.request, tries: 1, body: calls.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params })) }).catch(e => {
    const code = e.message.match(/HTTP (401|403|429)$/)?.[1]; if (!code) throw e
    aside.set(url, Date.now() + (code === '429' && lastAnswer.get(url) > Date.now() - pace.away ? pace.busy : pace.away))
    const lane = lanes.get(url); for (const j of lane.queue.splice(0)) j.reject(new Aside(e.message))
    throw new Aside(e.message)
  })
  if (!Array.isArray(r)) throw new SourceError(`${host(url)}: ${r?.error?.message ?? 'no result'}`)
  lastAnswer.set(url, Date.now())
  return calls.map((_, i) => r.find(x => x.id === i) ?? { error: { message: 'no result' } })
}

// BlockVectra allows 3 calls a second (18 in 6 seconds, at most 10 in one request); past that the other nodes carry on.
const sparing = url => Boolean(limitOf(url).per)
function call(url, calls, wait) {
  const { most, per, spent } = limitOf(url)
  if (calls.length > most) return Promise.all(Array.from({ length: Math.ceil(calls.length / most) }, (_, i) => call(url, calls.slice(i * most, (i + 1) * most), wait))).then(r => r.flat())
  if (aside.get(url) > Date.now()) return Promise.reject(new Aside(`${host(url)}: left aside`))
  const lane = lanes.get(url) ?? { queue: [], active: 0 }, who = asker.getStore()
  lane.queue = lane.queue.filter(j => j.until > Date.now()); lanes.set(url, lane)
  if (lane.queue.length >= QUEUE || lane.queue.filter(j => j.who === who).length >= SHARE) return Promise.reject(new SourceError(`${host(url)}: queue full`))
  if (per) {
    while (spent[0] < Date.now() - per[1]) spent.shift()
    if (spent.length + calls.length > per[0] * pace.budget) return Promise.reject(new (per[1] > 10000 ? Aside : SourceError)(`${host(url)}: call limit`))
    spent.push(...calls.map(() => Date.now()))
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new SourceError(`${host(url)}: too slow`)), wait), settle = fn => v => { clearTimeout(timer); fn(v) }
    lane.queue.push({ who, calls, resolve: settle(resolve), reject: settle(reject), until: Date.now() + wait })
    setTimeout(pump, 5, url)
  })
}
const host = url => new URL(url).host
// What two nodes say alike. `fn` gives [what is compared, the value]. Null if they differ; if one node alone answers, its value only if `alone`; undefined if none does. Nodes that know the transaction are asked first.
const twice = (chain, hosts, alone, fn) => new Promise(resolve => {
  const order = [...hosts, ...CHAINS[chain].rpcs.filter(u => !hosts.includes(u))].filter(u => !(aside.get(u) > Date.now())).sort((a, b) => sparing(a) - sparing(b)), seen = new Map(), timers = []
  let next = 0, open = 0, over = false
  const end = v => { if (!over) { over = true; timers.forEach(clearTimeout); resolve(v) } }
  const give = () => end(!seen.size ? undefined : alone && seen.size === 1 ? [...seen.values()][0] : null)
  const ask = async () => {
    if (over || next === order.length) return
    open++
    try {
      const [key, value] = await fn(order[next++])
      if (seen.has(key)) return end(value)
      seen.set(key, value); if (alone && seen.size === 1) timers.push(setTimeout(give, pace.confirm))
      if (seen.size > 1 || open === 1) ask()
    } catch { ask() } finally { if (!--open && next === order.length) give() }
  }
  ask(); ask(); order.forEach((_, i) => timers.push(setTimeout(ask, pace.next * (i + 1)))); timers.push(setTimeout(give, pace.details))
})

// Before the Byzantium fork a receipt carried no status. A failed call then always burned its whole gas limit and left no logs, so anything else succeeded.
const outcome = ({ tx, receipt: r }) => r.status != null ? (BigInt(r.status) ? 'success' : 'failed') : BigInt(r.gasUsed) < BigInt(tx.gas) || r.logs.length ? 'success' : null
const factsOf = ({ tx, receipt: r }) => [r.blockHash, BigInt(r.blockNumber), r.from, r.to ?? '', BigInt(tx.value), BigInt(r.gasUsed), ...r.logs.map(l => [l.address, l.data ?? '0x', l.topics])].join().toLowerCase()
// Two nodes agree if these facts are the same and nothing that both give differs.
const BESIDES = { tx: ['nonce', 'input'], receipt: ['type', 'effectiveGasPrice', 'l1Fee', 'operatorFeeScalar', 'operatorFeeConstant', 'daFootprintGasScalar', 'blobGasUsed', 'blobGasPrice', 'contractAddress'] }
const same = (a, b) => factsOf(a) === factsOf(b) && Object.entries(BESIDES).every(([k, list]) => list.every(q => !a[k][q] || !b[k][q] || a[k][q].toLowerCase() === b[k][q].toLowerCase() || (HEX.test(a[k][q]) && HEX.test(b[k][q]) && BigInt(a[k][q]) === BigInt(b[k][q]))))
const mined = f => f.tx.blockNumber != null && f.receipt?.blockNumber != null

// True if a node's reply about this hash has the shape everything below relies on.
const HEX = /^0x[0-9a-f]{1,64}$/i, WORD = /^0x[0-9a-f]{64}$/i, DATA = /^0x[0-9a-f]*$/i, WALLET = /^0x[0-9a-f]{40}$/i
const is = (re, v) => typeof v === 'string' && re.test(v), maybe = (re, v) => v == null || is(re, v), seconds = v => is(HEX, v) && Number(v) < 1e11
function sound(hash, tx, r) {
  const place = o => Number.isSafeInteger(Number(o.blockNumber)) && is(HEX, o.blockNumber), opt = (o, ...keys) => keys.every(k => maybe(HEX, o[k]))
  if (!(is(WORD, tx.hash) && tx.hash.toLowerCase() === hash && is(WALLET, tx.from) && (tx.to === '' || maybe(WALLET, tx.to)) && is(HEX, tx.value) && is(HEX, tx.gas) && maybe(DATA, tx.input) && opt(tx, 'nonce', 'type', 'v', 'gasPrice', 'chainId') && (tx.blockNumber == null || place(tx)) && (tx.blockTimestamp == null || seconds(tx.blockTimestamp)))) return false
  return r == null || (place(r) && Number(r.blockNumber) === Number(tx.blockNumber ?? r.blockNumber) && is(WORD, r.blockHash) && is(WALLET, r.from) && (r.to === '' || maybe(WALLET, r.to)) && (r.contractAddress === '' || maybe(WALLET, r.contractAddress)) && is(HEX, r.gasUsed) && maybe(/^0x0*[01]$/, r.status)
    && opt(r, 'type', 'effectiveGasPrice', 'l1Fee', 'operatorFeeScalar', 'operatorFeeConstant', 'daFootprintGasScalar', 'blobGasUsed', 'blobGasPrice') && Array.isArray(r.logs) && r.logs.every(l => l && is(WALLET, l.address) && maybe(DATA, l.data) && Array.isArray(l.topics) && l.topics.every(t => is(WORD, t))))
}

// Asks the nodes of a chain until two agree. It starts with two and adds the next when one is slow, fails or does not know the hash; one that failed is asked again until time runs out.
// A find stands after a short wait for a second node; "unknown" needs three full nodes, or all that do not refuse, and a short wait for the others, or two and a longer one.
const poll = memo(async key => {
  const [chain, hash, limit] = key.split(':'), { rpcs, full } = CHAINS[chain], found = [], none = [], faults = []
  await new Promise(done => {
    const timers = new Set(), end = Date.now() + pace[limit]
    let open = rpcs.length, able = full, next = 0, over = false, closing = Infinity
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
    const finish = () => { over = true; timers.forEach(clearTimeout); done() }
    const close = ms => { if (closing > Date.now() + ms) { closing = Date.now() + ms; later(finish, ms) } }
    const start = () => { if (next < rpcs.length) ask(next++, 0) }
    const ask = async (i, tries) => {
      const url = rpcs[i], left = end - Date.now(); if (over || left <= 0) return
      const again = message => { faults.push(`${host(url)}: ${message}`); start(); later(() => ask(i, tries + 1), pace.again * 2 ** Math.min(tries, 2)) }
      let tx, receipt
      try {
        [tx, receipt] = await call(url, [['eth_getTransactionByHash', [hash]], ['eth_getTransactionReceipt', [hash]]], left)
        if (tx.result && !sound(hash, tx.result, receipt.result)) throw new SourceError('malformed reply')
      } catch (e) {
        if (over || !(e instanceof Aside)) return over || again(e.message)
        faults.push(e.message)
      }
      if (over) return
      // A node that keeps no history says so; asking it again is no use.
      const error = tx ? tx.error ?? receipt.error : { message: '' }, refused = !tx || (error && /archive|histor|token|prun/i.test(error.message))
      if (error && !refused) return again(error.message)
      if (refused && i < full) able--
      if (tx?.result) found.push({ url, tx: tx.result, receipt: receipt.result ?? null })
      else if (!error && !receipt.result && i < full) none.push(url)
      open--
      const good = found.filter(mined), sure = good.some(outcome)
      if (!open || (sure && good.some((a, i) => good.slice(i + 1).some(b => same(a, b))))) return finish()
      if (sure || (found.length && !good.length)) close(pace.confirm)
      else if (!found.length && none.length >= 2) close(none.length >= Math.min(3, able) ? pace.settle : pace.doubt)
      // A node with few calls a minute is kept for when three others do not answer.
      if (!sure && !(next < rpcs.length && sparing(rpcs[next]) && !found.length && none.length + next - rpcs.length + open >= 3)) start()
    }
    const tick = () => { if (none.length < 3) start(); if (next < rpcs.length) later(tick, pace.next) }
    start(); start(); later(tick, pace.next); later(finish, pace[limit])
  })
  // One node alone is not believed against two that deny it.
  const good = found.filter(mined), denied = none.length + (good.length ? found.length - good.length : 0) >= 2, torn = { kind: 'conflict', chain, hosts: [...found.map(f => f.url), ...none] }
  if (denied && good.length === 1) return torn
  if (!good.length) {
    const placed = found.find(f => f.tx.blockNumber != null)
    if (placed) return { kind: 'no_receipt', chain, block: Number(placed.tx.blockNumber) }
    if (found.length) return { kind: 'pending', chain, tx: found[0].tx, hosts: found.map(f => f.url) }
    return none.length >= 2 ? { kind: 'none', chain, hosts: none } : { kind: 'down', chain, why: faults.join('; ') }
  }
  const sides = good.map(a => good.filter(b => same(a, b))).sort((a, b) => b.length - a.length), group = sides[0], rival = sides.find(g => !group.includes(g[0]) || !g.every(f => group.includes(f)))
  const said = new Set(group.map(outcome).filter(Boolean))
  if (rival?.length === group.length || said.size > 1) return torn
  // Some nodes leave out some fields, so each is taken from whichever node has it.
  const merge = k => Object.assign({}, ...group.map(f => Object.fromEntries(Object.entries(f[k]).filter(([, v]) => v != null))))
  return { kind: 'mined', chain, tx: merge('tx'), receipt: merge('receipt'), outcome: [...said][0] ?? null, hosts: group.map(f => f.url) }
}, 500, 10000)

// A transaction signed for one chain id cannot exist elsewhere; an old one, with v of 27 or 28, can be replayed on every chain, whatever chainId a node adds to it.
const bound = tx => Number(tx.type ?? 0) > 0 || (tx.v != null ? Number(tx.v) >= 35 : tx.chainId != null)
function search(chains, hash, limit) {
  const polls = chains.map(c => poll(`${c}:${hash}:${limit}`))
  return Promise.any([...polls.map(p => p.then(r => r.kind === 'mined' && bound(r.tx) ? [r] : Promise.reject())), Promise.all(polls)])
}
// One caller may search every chain in full for UNKNOWN different hashes that nobody knows, each minute. A search takes its place when it starts and gives it back if the hash is known; one asked again keeps its place.
// Past that two nodes per chain are asked at most, which finds a known hash but cannot rule one out. One or two named chains come first and do not count; the search of the others does.
const strangers = new Map(), MINUTE = 60000, UNKNOWN = 20, CALLERS = 2000, CURBED = 'Too many unknown transaction hashes were asked just now, so this one was not searched for in full. Try again in a minute', PARTLY = 'The other chains were not searched in full, as too many unknown transaction hashes were asked just now.', SEP_SKIPPED = 'Sepolia could not be checked just now, as too many unknown transaction hashes were asked.'
// Whether one node knows the hash: the first of each chain or, a little later, the second, as the first can fail or be behind and a burst can fill the queue.
const glance = memo(async hash => {
  const nodes = ALL.map(c => CHAINS[c].rpcs.filter(u => !(aside.get(u) > Date.now())))
  const peek = i => Promise.any(nodes.filter(list => list[i]).map(async list => {
    const [tx] = await call(list[i], [['eth_getTransactionByHash', [hash]]], pace.confirm); if (!tx.result) throw new SourceError('not known')
  })).then(() => true, () => false)
  return await peek(0) || new Promise(r => setTimeout(r, pace.again)).then(() => peek(1))
}, 500, 10000)
async function seek(hash, named) {
  // Sepolia is searched when it is named, when Ethereum is named, or when no covered chain is named; in the last case, and for three or more named chains, only after the mainnet chains miss.
  const hit = r => r.kind !== 'none' && r.kind !== 'down', near = named.length < 3 ? named : [], wantsTest = !named.length || named.includes('ethereum') || named.includes('sepolia'),
    others = ALL.filter(c => !near.includes(c) && (wantsTest || !CHAINS[c].testnet)), first = near.length ? await search(near, hash, 'first') : []
  if (first.some(hit)) return { hits: first.filter(hit), misses: first.filter(r => !hit(r)) }
  const who = asker.getStore(), now = Date.now(), mine = strangers.get(who) ?? new Map(); for (const [h, at] of mine) if (at <= now - MINUTE) mine.delete(h)
  const over = !mine.has(hash) && mine.size >= UNKNOWN, testDue = wantsTest && !first.some(r => r.chain === 'sepolia')
  if (over && !await glance(hash)) return { hits: [], misses: first, curbed: true, unchecked: testDue ? ['sepolia'] : [] }
  if (!over && typeof who !== 'symbol') { mine.set(hash, now); strangers.delete(who); strangers.set(who, mine); if (strangers.size > CALLERS) strangers.delete(strangers.keys().next().value) }
  let rest
  if (!near.length && !named.includes('sepolia')) {
    const main = await search(others.filter(c => c !== 'sepolia'), hash, 'first'), found = main.filter(hit)
    rest = found.length || !wantsTest ? main : [...main, ...await search(['sepolia'], hash, 'first')]
  } else rest = await search(others, hash, near.length ? 'rest' : 'first')
  const hits = rest.filter(hit); if (hits.length) mine.delete(hash)
  return over && !hits.length ? { hits, misses: first, curbed: true, unchecked: [] } : { hits, misses: [...first, ...rest.filter(r => !hit(r))] }
}

export function units(n, decimals) {
  const s = String(n).padStart(decimals + 1, '0')
  return decimals ? (s.slice(0, -decimals) + '.' + s.slice(-decimals)).replace(/\.?0+$/, '') : s
}
const address = word => '0x' + word.slice(-40).toLowerCase()

// ERC-20, ERC-721 and ERC-1155 transfers written in the logs, known by the first four bytes of the event signature.
// `id` is set for NFTs; `loose` marks old contracts whose event does not say which kind it is. A transfer event that cannot be read gives null.
export function transfersIn(logs) {
  return logs.flatMap(({ address: token, topics, data }) => {
    const w = (data ?? '0x').slice(2).match(/.{64}/g) ?? [], t = { token: token.toLowerCase() }, n = x => BigInt('0x' + x), event = topics[0]?.slice(0, 10).toLowerCase()
    if (event === '0xddf252ad') {
      if (topics.length === 4) return [{ ...t, from: address(topics[1]), to: address(topics[2]), raw: 1n, id: BigInt(topics[3]) }]
      if (topics.length === 3 && w.length) return [{ ...t, from: address(topics[1]), to: address(topics[2]), raw: n(w[0]) }]
      if (topics.length === 1 && w.length === 3) return [{ ...t, from: address(w[0]), to: address(w[1]), raw: n(w[2]), loose: true }]
      return [null]
    }
    if (event === '0xc3d58168') return topics.length !== 4 || w.length < 2 ? [null] : [{ ...t, from: address(topics[2]), to: address(topics[3]), raw: n(w[1]), id: n(w[0]) }]
    if (event === '0x4a39dc06') {
      const list = i => { const at = w[i] ? n(w[i]) : 1n, from = at % 32n ? w.length : Number(at / 32n), size = w[from] ? Number(n(w[from])) : Infinity; return from + 1 + size <= w.length ? w.slice(from + 1, from + 1 + size) : null }
      const ids = list(0), amounts = list(1)
      return topics.length !== 4 || !ids || ids.length !== amounts?.length ? [null] : ids.map((id, i) => ({ ...t, from: address(topics[2]), to: address(topics[3]), raw: n(amounts[i]), id: n(id) }))
    }
    return []
  })
}

// An operation of a smart account can fail inside a transaction that succeeds: UserOperationEvent of ERC-4337 with success = false, or ExecutionFailure (against ExecutionSuccess) of a Safe. Says so in words, or null.
function innerFailure(logs) {
  const ops = logs.flatMap(({ address: from, topics, data }) => {
    const event = topics[0]?.slice(0, 10).toLowerCase(), w = (data ?? '0x').slice(2).match(/.{64}/g) ?? []
    if (event === '0x49628fd1' && topics.length === 4 && w.length === 4) return [{ who: address(topics[2]), ok: /[1-9a-f]/i.test(w[1]) }]
    return ['0x23428b18', '0x442e715f'].includes(event) && topics.length + w.length === 3 ? [{ who: from.toLowerCase(), ok: event === '0x442e715f' }] : []
  })
  const failed = ops.filter(o => !o.ok), who = [...new Set(failed.map(o => o.who))]
  return failed.length ? `${ops.length > 1 ? `${failed.length} of the ${ops.length} operations` : 'the operation'} inside it failed (wallet${who.length > 1 ? 's' : ''} ${who.slice(0, 3).join(' and ')}${who.length > 3 ? ` and ${who.length - 3} more` : ''})` : null
}

// symbol() is text or, in old contracts, 32 bytes. It is the contract's own claim, so it is kept short and free of control characters.
function symbolOf(hex) {
  const b = Buffer.from((hex ?? '').slice(2), 'hex'), raw = b.length > 64 ? b.subarray(64, 64 + parseInt(b.toString('hex', 32, 64), 16)) : b.length === 32 ? b : Buffer.alloc(0)
  return raw.toString('utf8').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '').trim().slice(0, 20).trim() || null
}
const tokens = new Map()
async function describe(chain, hosts, list) {
  if (tokens.size > 5000) tokens.clear()
  const wanted = [...new Set(list.map(t => t.token))].filter(t => !tokens.has(`${chain}:${t}`) && !LISTED[chain].has(t))
  const parts = Array.from({ length: Math.ceil(wanted.length / 8) }, (_, i) => wanted.slice(8 * i, 8 * i + 8))
  await Promise.all(parts.map(async part => {
    const read = await twice(chain, hosts, false, async url => {
      const r = await call(url, part.flatMap(to => ['0x95d89b41', '0x313ce567'].map(data => ['eth_call', [{ to, data }, 'latest']])), pace.details)
      const bad = r.find(x => x.error && !/revert|opcode|out of gas|jump|stack/i.test(x.error.message)); if (bad) throw new SourceError(bad.error.message)
      const said = part.map((_, i) => { const d = r[2 * i + 1].result; return { symbol: symbolOf(r[2 * i].result), decimals: d?.length === 66 && BigInt(d) <= 255n ? Number(d) : null } })
      return [JSON.stringify(said), said]
    })
    if (read) part.forEach((t, i) => tokens.set(`${chain}:${t}`, read[i]))
  }))
  return list.map(({ token, from, to, raw, id, loose }) => {
    const m = LISTED[chain].get(token) ?? tokens.get(`${chain}:${token}`), symbol = m?.symbol ?? null
    if (id !== undefined || (loose && m && m.decimals === null)) return { token, symbol, from, to, amount: String(id === undefined ? 1n : raw), token_id: String(id ?? raw) }
    return m?.decimals == null ? { token, symbol, from, to, amount: String(raw), raw_units: true } : { token, symbol, from, to, amount: units(raw, m.decimals) }
  })
}

// Everything the sender paid, in wei, and a note on what it is made of. Null if a component is missing.
export function feeOf(chain, tx, r) {
  const { opStack, coin, name } = CHAINS[chain], type = Number(r.type ?? tx.type ?? 0), price = r.effectiveGasPrice ?? tx.gasPrice, gas = BigInt(r.gasUsed), sum = n => `${units(n, 18)} ${coin}`
  if (opStack && type === 0x7e) return { wei: 0n, note: 'its gas was paid on Ethereum or by the network' }
  if (price == null) return null
  const l2 = gas * BigInt(price)
  if (opStack) {
    if (r.l1Fee == null) return null
    // blobGasUsed in these receipts is a data footprint, not a charge.
    const l1 = BigInt(r.l1Fee), scalar = BigInt(r.operatorFeeScalar ?? 0), operator = (r.daFootprintGasScalar != null ? gas * scalar * 100n : gas * scalar / 1000000n) + BigInt(r.operatorFeeConstant ?? 0)
    return { wei: l2 + l1 + operator, gas: l2, note: `${sum(l2)} for gas on ${name} and ${sum(l1)} for posting its data to Ethereum${operator ? `, plus an operator fee of ${sum(operator)}` : ''}` }
  }
  if (type === 3) {
    if (r.blobGasPrice == null || r.blobGasUsed == null) return null
    const blob = BigInt(r.blobGasUsed) * BigInt(r.blobGasPrice)
    return { wei: l2 + blob, gas: l2, note: `${sum(l2)} for gas and ${sum(blob)} for blobs` }
  }
  return { wei: l2, partial: type === 0x69, note: type === 0x69 ? 'without the ticket submission charge, which the receipt does not show' : chain === 'arbitrum' ? 'the charge for posting its data to Ethereum is inside the gas used' : null }
}

const KINDS = { 1: 'an access-list transaction (EIP-2930)', 2: 'an EIP-1559 transaction', 3: 'a blob transaction (EIP-4844)', 4: 'a set-code transaction (EIP-7702)', 0x64: 'an Arbitrum deposit from Ethereum', 0x65: 'an Arbitrum call sent from Ethereum', 0x66: 'an Arbitrum contract call sent from Ethereum', 0x68: 'an Arbitrum retryable ticket being redeemed', 0x69: 'an Arbitrum retryable ticket being submitted from Ethereum', 0x6a: 'an internal Arbitrum system transaction', 0x78: 'an Arbitrum transaction from before the Nitro upgrade', 0x7e: 'a deposit or system transaction, not signed by a user of this chain', 0x7f: 'a Polygon state-sync transaction' }

const SPENT = 'It used its whole gas limit, as a transaction that runs out of gas does, but so does one that hits an invalid instruction.', NO_CAUSE = 'Why it failed is not in the receipt'
// How a replay ended, in words: '' if it failed without a cause that can be told, null if the node did not run it. An error that burns all gas is no cause if the receipt shows gas left over. A contract writes its message itself, so it is kept short and cannot end its quotation.
function ending({ error }, spent) {
  if (!error) return 'does not fail'
  const message = String(error.message ?? ''), back = message.match(/revert(?:ed)?:?\s*(.*)/is)?.[1] ?? '', data = JSON.stringify(error.data ?? '').match(/0x[0-9a-f]{8,}/i)?.[0] ?? back.match(/^(?:custom error:? *)?(0x[0-9a-f]{8,})/i)?.[1]
  const b = Buffer.from(data?.slice(10) ?? '', 'hex'), plainly = /^0x08c379a0/i.test(data), said = [...(plainly ? b.toString('utf8', 64, 64 + parseInt(b.toString('hex', 32, 64), 16)) : data ? '' : back).replace(/["“”„«»＂]/g, "'").replace(/[^\p{L}\p{N}\p{P}\p{S}]+/gu, ' ').trim()]
  if (said.length) return `reverts with "${said.slice(0, 60).join('')}${said.length > 60 ? '…' : ''}"`
  if (data && !plainly) return `reverts with the error code ${data.slice(0, 10).toLowerCase()}`
  if (spent && /out ?of ?gas/i.test(message)) return 'runs out of gas'
  if (spent && /opcode|bad ?instruction/i.test(message)) return 'hits an invalid instruction'
  return /revert|out ?of ?gas|opcode|bad ?instruction|stack|jump|vm execution|write protection/i.test(message) ? '' : null
}
// Why a transaction failed: { cause, told }. Replays it on the state before its block until two nodes end alike; `told` is false if no cause is known.
async function reason({ chain, tx, receipt: r, hosts }) {
  const spent = BigInt(r.gasUsed) === BigInt(tx.gas), heard = [], said = await twice(chain, hosts, true, async url => {
    // The mark, which is never sent, gives replays a queue of their own: a node that refuses them still serves lookups.
    const [x] = await call(`${url}#replay`, [['eth_call', [{ from: tx.from, ...(tx.to && { to: tx.to }), value: tx.value, gas: tx.gas, data: tx.input }, '0x' + (Number(r.blockNumber) - 1).toString(16)]]], pace.details / 2)
    const end = ending(x, spent); if (end !== null) heard.push(end)
    if (!end) throw new SourceError('no cause')
    return [end, end]
  })
  const ran = said && `Replayed${heard.filter(h => h === said).length > 1 ? '' : ' by one node only'} on the state before its block, which an earlier transaction in that block may have changed, it ${said}.`, known = said && said !== 'does not fail'
  return { cause: [spent ? SPENT : !known && `${NO_CAUSE}${ran ? '' : heard.length ? ', and a replay did not show it' : ', and it could not be replayed just now'}.`, ran].filter(Boolean).join(' '), told: Boolean(spent || known) }
}

// The status as the Intent names it.
const STATUS = { success: 'confirmed', failed: 'reverted', pending: 'pending' }
async function view(hit) {
  const { chain, tx, receipt: r, hosts, outcome: status } = hit, wei = BigInt(tx.value), coin = CHAINS[chain].coin, kind = KINDS[Number(r?.type ?? tx.type ?? 0)]
  const base = { tx_hash: tx.hash.toLowerCase(), status: STATUS[status ?? 'pending'], from: tx.from.toLowerCase(), to: tx.to?.toLowerCase() || null, block_number: null, value_eth: Number(units(wei, 18)), chain, value_wei: String(wei), gas_used: null, fee_eth: null, timestamp: null, contract_created: null, confirmations: 0, token_transfers: null }
  if (!r) return { chain, coin, tx, receipt: null, status: 'pending', wei, fee: null, kind, count: 0, unread: 0, hosts, fields: base }
  const events = transfersIn(r.logs), logs = events.filter(Boolean), unread = events.length - logs.length, block = Number(r.blockNumber), fee = feeOf(chain, tx, r)
  const heard = [], [head, transfers, why] = await Promise.all([
    twice(chain, hosts, true, async url => {
      const [b, tip] = await call(url, [['eth_getBlockByNumber', [r.blockNumber, false]], ['eth_blockNumber', []]], pace.details)
      if (b.result?.hash?.toLowerCase() !== r.blockHash.toLowerCase() || !seconds(b.result.timestamp) || !is(HEX, tip.result)) throw new SourceError('no block')
      heard.push(b.result.timestamp); return [Number(b.result.timestamp), { time: b.result.timestamp, tip: Number(tip.result) }]
    }),
    describe(chain, hosts, logs.slice(0, 60)),
    status === 'failed' ? reason(hit) : null
  ])
  const time = head ? head.time : head === undefined ? tx.blockTimestamp : null
  return { chain, coin, tx, receipt: r, status, wei, fee, ...why, broken: status === 'success' ? innerFailure(r.logs) : null, kind, count: logs.length, unread, hosts, timed: head && heard.filter(t => t === head.time).length > 1, fields: {
    ...base, block_number: block, gas_used: Number(r.gasUsed), fee_eth: fee && Number(units(fee.wei, 18)), timestamp: time ? new Date(Number(time) * 1000).toISOString() : null,
    contract_created: !tx.to && status === 'success' ? r.contractAddress?.toLowerCase() ?? null : null, confirmations: head ? Math.max(1, head.tip - block + 1) : null, token_transfers: transfers } }
}

const when = iso => iso.replace('T', ' ').replace(/(:\d\d)\.\d+Z$/, '$1 UTC')
const money = (wei, coin, unit) => unit === 'wei' ? `${wei} wei (${units(wei, 18)} ${coin})` : unit === 'gwei' ? `${units(wei, 9)} gwei (${units(wei, 18)} ${coin})` : `${units(wei, 18)} ${coin}`
// An amount of a token, with its contract unless that is a listed one.
const amountOf = (t, chain) => `${t.amount} ${t.raw_units ? 'raw units of ' : ''}${t.symbol ?? 'an unnamed token'}${LISTED[chain].has(t.token) ? '' : ` (contract ${t.token})`}`
const moved = (t, chain) => `${amountOf(t, chain)}${t.token_id !== undefined ? ` (NFT id ${t.token_id})` : ''} from ${t.from} to ${t.to}`

// A hit found only on Sepolia is never shown as a mainnet transaction.
const TESTNET_COIN = 'Sepolia is a test network: its coin is test ETH, not real ETH.', STATUS_WORD = { success: 'Confirmed', failed: 'Reverted', pending: 'Pending' }
// The facts of one transaction in one sentence that opens with the word of its status field, for a caller who sent only the hash and reads the rest from the fields.
function headline(x) {
  const { fields: f, status, count: n } = x, one = x.hosts.length < 2, test = x.chain === 'sepolia'
  const [word, verb] = { success: ['Confirmed', 'succeeded'], failed: ['Reverted', 'failed'], pending: ['Pending', 'is not in a block yet'] }[status]
  const target = f.to ?? (f.contract_created ? `no address, as it created contract ${f.contract_created}` : 'no address, as it is a contract creation')
  const place = test ? `on the Sepolia testnet, not on Ethereum mainnet,${f.block_number === null ? '' : ` in block ${f.block_number}`}${f.timestamp ? ` at ${when(f.timestamp)}` : ''}` : `on ${CHAINS[x.chain].name}${f.block_number === null ? '' : ` in block ${f.block_number}`}${f.timestamp ? ` at ${when(f.timestamp)}` : ''}`
  const main = `${word}: the transaction ${verb} ${place}, from ${f.from} to ${target}, value ${money(x.wei, x.coin)}${status === 'failed' && x.wei ? ' (not moved)' : ''}.${test ? ` ${TESTNET_COIN}` : ''}`
  return [main, x.told && x.cause, n ? `It holds ${n} token transfer${n > 1 ? 's' : ''}.` : '', x.unread ? `${x.unread} transfer event${x.unread > 1 ? 's' : ''} could not be read.` : '',
    one && (status === 'pending' ? `It was seen pending by one node only (${host(x.hosts[0])}), so that is not confirmed.` : 'Only one node could confirm this.')].filter(Boolean).join(' ')
}
function summary(x, unit, short) {
  const { fields: f, coin, fee } = x, list = f.token_transfers, test = x.chain === 'sepolia'
  const verb = { success: 'succeeded', failed: 'failed (reverted)', pending: 'is pending, not yet in a block' }[x.status]
  const target = f.to ?? (f.contract_created ? `no address, as it created contract ${f.contract_created}` : 'no address, as it is a contract creation')
  const main = test
    ? `${STATUS_WORD[x.status]}: transaction ${f.tx_hash} on the Sepolia testnet, not on Ethereum mainnet, ${verb}${f.block_number === null ? '' : ` in block ${f.block_number}`}${f.timestamp ? ` at ${when(f.timestamp)}` : ''}: value ${money(x.wei, coin, unit)}${x.status === 'failed' && x.wei ? ' (not moved)' : ''}, from ${f.from} to ${target}. ${TESTNET_COIN}`
    : `Transaction ${f.tx_hash} on ${CHAINS[x.chain].name} ${verb}${f.block_number === null ? '' : ` in block ${f.block_number}`}${f.timestamp ? ` at ${when(f.timestamp)}` : ''}: value ${money(x.wei, coin, unit)}${x.status === 'failed' && x.wei ? ' (not moved)' : ''}, from ${f.from} to ${target}.`
  if (x.status === 'pending') return x.hosts.length > 1 ? main : `${main} It was seen pending by one node only (${host(x.hosts[0])}), so that is not confirmed.`
  const cost = fee ? `Fee paid ${money(fee.wei, coin, unit)}, gas used ${f.gas_used}${fee.note && !short ? ` (${fee.note})` : ''}.` : `Gas used ${f.gas_used}; the nodes do not give every part of the fee, so no total is stated.`
  const lone = x.hosts.length < 2 ? 'Only one node could confirm this.' : ''
  if (short) return [main, cost, lone].filter(Boolean).join(' ')
  const more = x.count > 3 ? `, and ${x.count - 3} more${x.count > list.length ? ` (the first ${list.length} are listed)` : ''}` : ''
  return [main, x.told && x.cause, cost, list.length ? `Token transfers (${x.count}): ${list.slice(0, 3).map(t => moved(t, x.chain)).join('; ')}${more}.` : '', x.unread ? `${x.unread} transfer event${x.unread > 1 ? 's' : ''} could not be read and ${x.unread > 1 ? 'are' : 'is'} not listed.` : '', x.kind && x.kind !== KINDS[2] ? `It is ${x.kind}.` : '',
    f.confirmations ? `${f.confirmations} confirmations.` : '', lone].filter(Boolean).join(' ')
}

// The exact value of an amount as written, as [digits, decimals]: 1,234.5 or 1.234,5 or 0,5 or 1e18. Null if it is not a number.
export function decimal(text) {
  const s = text.replace(/[\s_'’]/g, '').replace(/(?<=[\d.])[a-zΞ]+$/i, ''), exp = text.trim().match(/^([\d.]+)e\+?(\d{1,2})\b/i)
  if (exp) { const d = decimal(exp[1]); return d && [d[0] * 10n ** BigInt(exp[2]), d[1]] }
  if (/^0x/i.test(text.trim()) || /(\d|\s)(million|thousand|mln|mil|[km])\b/i.test(text)) { const n = blockNumber(text.replace(/\s*(ether|eth|pol|matic|bnb|gwei|wei|gas)$/i, '')); return Number.isInteger(n) && n >= 0 ? [BigInt(n), 0] : null }
  let t = s.replace(',', '.')
  if (s.includes(',') && s.includes('.')) t = s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.')
  else if (/^[1-9]\d{0,2}(,\d{3})+$/.test(s)) t = s.replace(/,/g, '')
  else if (/^[1-9]\d{0,2}(\.\d{3}){2,}$/.test(s)) t = s.replace(/\./g, '')
  const m = t.match(/^(\d*)(?:\.(\d+))?\.?$/)
  if (m && (m[1] || m[2])) return [BigInt(m[1] + (m[2] ?? '')), m[2]?.length ?? 0]
  const n = blockNumber(text); return Number.isInteger(n) && n >= 0 ? [BigInt(n), 0] : null
}

// How a text writes its figures, if one of them shows it: 'comma' if commas group thousands and a point marks decimals, 'point' for the reverse, else null.
const numbersIn = text => new Set(text.replace(/0x[0-9a-f]+|[0-9a-f]{40,}|\b(erc|eip|bep)-?\d+/gi, ' ').match(/(?<![\w.,])\d+(?:[.,]\d+)*(?!\d)/g))
function styleOf(list) {
  const shows = (group, mark) => { const p = new RegExp(`^(${[`\\d{1,3}(\\${group}\\d{3})+\\${mark}\\d+`, `\\d{1,3}(\\${group}\\d{3}){2,}`, `\\d+\\${mark}(\\d{1,2}|\\d{4,})`, `(0|\\d{4,})\\${mark}\\d+`].join('|')})$`); return [...list].some(n => p.test(n)) }
  const comma = shows(',', '.'), point = shows('.', ',')
  return comma === point ? null : comma ? 'comma' : 'point'
}
const UNCLEAR = /^[1-9]\d{0,2}[.,]\d{3}$/
const AMOUNTS = ['value', 'fee', 'gas_price', 'block', 'gas_used', 'confirmations', 'nonce']
// Words that change what is claimed, by the `op` that carries them in a reading; `never` lists those that none can: "only" and finality; `day` a day, a month, a holiday or a time of day, which makes it a question about the time ("may", "march" and short forms only where they are one). `#` stands for a figure that has to follow.
const SHIFTS = Object.entries({
  at_least: 'at least|no less than|or more|minimum|mindestens|wenigstens|au moins|al menos|por lo menos|pelo menos|no mínimo|almeno|не менее|как минимум|минимум|en az|(?:ten )?minste(?:ns)?|co najmniej|przynajmniej|since #|=至少|最少|以上|少なくとも|不少于|>=|≥',
  at_most: 'at most|no more than|or less|maximum|up to #|höchstens|maximal|au plus|como máximo|a lo sumo|no máximo|al massimo|не более|максимум|en fazla|hoogstens|co najwyżej|=至多|最多|以下|多くても|不超过|<=|≤',
  more_than: 'more|greater|higher|larger|exceed\\p{L}*|(?:over|above|after) #|mehr|(?:über|nach) #|plus de|plus d|supérieure?s? à|(?:après|después|depois|dopo) [\\p{L}\\s]{0,6}#|más|mayor|mais|maior|più|больше|более|свыше|(?:после) #|daha fazla|fazla|meer|(?:boven|na) #|więcej|ponad|=超过|超過|多于|多於|大于|より多|超え|>',
  less_than: 'less|fewer|lower|smaller|(?:under|below|before) #|weniger|(?:unter|vor) #|moins|inférieure?s? à|(?:avant|antes|prima) [\\p{L}\\s]{0,6}#|menos|menor|meno|меньше|менее|(?:до) #|daha az|minder|(?:onder|voor) #|mniej|poniżej|=少于|少於|不到|小于|未満|より少|<',
  about: '(?:about|around|approximately|approx\\.?|roughly|circa|ca\\.?|nearly|almost|close to) #|ungefähr|etwa|rund #|environ|à peu près|alrededor de|aproximadamente|(?:unos|cerca de|около) #|примерно|приблизительно|yaklaşık|ongeveer|około|=[~≈]|大约|大約|(?<![合契预預條条节節])[约約]|左右|およそ',
  day: 'today|tonight|yesterday|tomorrow|ago|just now|recently|(?:last|this|past|previous|on) (?:night|week|weekend|month|year|morning|afternoon|evening|hour|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|heute|gestern|vorgestern|(?:letzte|diese|vorige)\\p{L}* (?:woche|nacht|monat|jahr)|aujourd[\'’]hui|avant-hier|hier (?:soir|matin)|(?:semaine|mois|année) derni\\p{L}+|il y a #|hoy|ayer|anoche|(?:semana|mes|mês|año|ano) pasad[oa]|passad[oa]|hace #|hoje|ontem|oggi|ieri|scors[oa]|сегодня|вчера|позавчера|прошл(?:ой|ом|ый|ую|ого|ым|ая)|назад|bugün|dün|geçen|önce|vandaag|gisteren|vorige|dzisiaj|dziś|wczoraj|zeszł\\p{L}*|temu|morning|afternoon|evening|night|weekends?|vormittags?|nachmittags?|abends?|nachts?|matin|après-midi|soir|nuit|tarde|noche|noite|mattin[ao]|pomeriggio|(?:di|questa) sera|stasera|notte|sabah|akşam|gece|ochtend|middag|avond|nacht|wochenende|week-end|fin de semana|fim de semana|fine settimana|выходны\\p{L}*|noon|midday|midnight|overnight|dawn|dusk|o[\'’]clock|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|april|june|july|august|september|october|november|december|christmas|xmas|easter|thanksgiving|halloween|new year|(?:in|since|during|until|early|late|mid|of|last|next|by|before|after)[ -](?:march|may)|this march|(?:in|on|since|until|last|next|this|by|before|after) (?:jan|feb|apr|jun|jul|aug|sept?|oct|nov|dec|mon|tues?|wed|thu(?:rs?)?|fri)|(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.? \\d{1,2}|\\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)|(?:march|may) \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:march|may)|(?:in|during) (?:the )?(?:spring|summer|autumn|winter|fall)|mitternachts?|mittags?|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|januar|februar|märz|juni|juli|oktober|dezember|weihnacht\\p{L}*|ostern|silvester|neujahr|(?:im|en|de|in) (?:mai|mars|mei)|minuit|midi|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|février|avril|juin|juillet|août|septembre|octobre|novembre|décembre|noël|pâques|medianoche|mediod[ií]a|mañana|lunes|martes|miércoles|jueves|viernes|sábado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|navidad|meia[ -]noite|meio[ -]dia|manhã|\\p{L}+-feira|janeiro|fevereiro|março|maio|junho|julho|setembro|outubro|novembro|dezembro|mezzanotte|mezzogiorno|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica|gennaio|febbraio|aprile|maggio|giugno|luglio|settembre|ottobre|dicembre|natale|pasqua|полноч\\p{L}*|полдень|полудн\\p{L}*|утром|дн[её]м|вечером|ночью|понедельник\\p{L}*|вторник\\p{L}*|сред[уы]|четверг\\p{L}*|пятниц\\p{L}*|суббот\\p{L}*|воскресень\\p{L}*|январ\\p{L}*|феврал\\p{L}*|март[аеу]?|апрел\\p{L}*|ма[яе]|ию[нл]\\p{L}+|август\\p{L}*|(?:сент|окт|но|дек)[аея]бр\\p{L}*|рождеств\\p{L}*|öğle\\p{L}*|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|ocak\\p{L}*|şubat\\p{L}*|mart(?:ta)?|nisan\\p{L}*|mayıs\\p{L}*|haziran\\p{L}*|temmuz\\p{L}*|ağustos\\p{L}*|eylül\\p{L}*|ekim\\p{L}*|kasım\\p{L}*|middernacht|(?:maan|dins|woens|donder|vrij|zater|zon)dag|januari|februari|maart|augustus|kerst\\p{L}*|północ\\p{L}*|rano|wieczorem|w nocy|poniedział\\p{L}*|wtor\\p{L}*|środ[aęy]|czwart\\p{L}*|piąt\\p{L}*|sobot\\p{L}*|niedziel\\p{L}*|stycz\\p{L}*|lutego|lutym|marca|kwie(?:cień|tni\\p{L}*)|maja|czerwc\\p{L}*|lipc\\p{L}*|sierp\\p{L}*|wrześni\\p{L}*|październik\\p{L}*|listopad\\p{L}*|grud(?:zień|ni\\p{L}*)|=今天|昨天|前天|上周|上週|上个月|上個月|刚才|今日|昨日|先週|(?<!\\d)\\d{1,2}[:：]\\d\\d(?!\\d)|\\d ?[ap]\\.?m(?!\\p{L})|午夜|零[点點时時]|半夜|凌晨|早上|上午|中午|正午|下午|晚上|周末|週末|(?:星期|[周週]|礼拜)[一二三四五六日天]|[\\d一二三四五六七八九十] ?月|[圣聖][诞誕]|元旦|真夜中|午前|午後|[月火水木金土日]曜|クリスマス|자정|정오|오전|오후|아침|저녁|[월화수목금토일]요일|\\d월|크리스마스',
  never: 'only|solely|merely|just #|nur|lediglich|seulement|solo|sólo|solamente|só|somente|apenas|soltanto|только|лишь|всего|sadece|yalnızca|slechts|alleen|tylko|final|finality|finali[sz]\\p{L}*|settle(?:d|ment)|irreversib\\p{L}*|irrevocabl\\p{L}*|revers(?:ed|ible)|endgültig\\p{L}*|unumkehrbar\\p{L}*|définiti\\p{L}*|irréversib\\p{L}*|definiti\\p{L}*|irreversív\\p{L}*|liquidad[oa]|окончательн\\p{L}*|финал\\p{L}*|необратим\\p{L}*|kesinleş\\p{L}*|nihai|onomkeerbaar|ostateczn\\p{L}*|nieodwracaln\\p{L}*|=[只仅僅]|だけ|のみ|しか|最终|最終|不可逆|敲定|确定|確定',
  // These change a claim about a payment only.
  paid: 'twice|each|both times|refund\\p{L}*|burn\\p{L}*|swap\\p{L}*|not|never|no|cannot|\\p{L}+n[\'’]t|zweimal|jeweils|nicht|kein\\p{L}*|nie|niemals|rückerstatt\\p{L}*|erstattet|verbrannt|getauscht|deux fois|chacun\\p{L}*|pas|jamais|rembours\\p{L}*|brûl\\p{L}*|échang\\p{L}*|dos veces|cada|nunca|reembols\\p{L}*|quemad\\p{L}*|intercambi\\p{L}*|duas vezes|não|queimad\\p{L}*|trocad\\p{L}*|due volte|ciascun\\p{L}*|non|mai|rimbors\\p{L}*|bruciat\\p{L}*|scambiat\\p{L}*|дважды|кажд\\p{L}*|не|никогда|возвра\\p{L}*|сожж\\p{L}*|обмен\\p{L}*|iki kez|değil|iade|yakıl\\p{L}*|takas|twee keer|elk\\p{L}*|niet|geen|nooit|terugbetaal\\p{L}*|verbrand|geruild|dwa razy|każd\\p{L}*|nigdy|zwrot\\p{L}*|spalon\\p{L}*|wymian\\p{L}*|=[两兩]次|每|(?<!有)[没沒]|未|(?<!是)不|退款|销毁|銷毀|兑换|兌換|二回|それぞれ|返金|交換|ない'
}).map(([op, list]) => { const [letters, signs] = list.split('|='), figure = '(?=\\s*(?:\\p{L}+\\s+)?[$€£]?\\s?[\\d.,])'; return [op, new RegExp(`(?<!\\p{L})(?:${letters.replace(/ #/g, '\\s*' + figure)})(?!\\p{L})${signs ? `|${signs}` : ''}`, 'gu')] })
// Greetings name a time of day or a holiday, but not when something happened.
const GREETINGS = /(?<!\p{L})(?:merry (?:christmas|xmas)|happy (?:new year|christmas|easter|holidays|halloween|\p{L}+day|weekend)|(?:good|have an? (?:good|nice|great|lovely)) (?:morning|afternoon|evening|night|day|weekend)|guten? (?:morgen|tag|nachmittag|abend|nacht)|(?:frohe|schöne)[sn]? (?:weihnachten|ostern|neues jahr|wochenende)|joyeux noël|joyeuses pâques|bonne (?:année|nuit|soirée|journée)|bon (?:matin|après-midi|week-end)|feliz (?:navidad|natal|páscoa|año nuevo|ano novo)|buen(?:as?|os)? (?:tardes?|noches?|días?|fin de semana)|bo[am] (?:dia|tarde|noite|fim de semana)|buon[ae]? (?:giorno|pomeriggio|sera|notte|natale|pasqua|anno|domenica|fine settimana)|с рождеством|с новым годом|(?:доброе|добрый|доброй) (?:утро|день|вечер|ночи)|i\u0307?yi (?:günler|sabahlar|akşamlar|geceler)|mutlu (?:noeller|yıllar)|goeden? (?:morgen|middag|avond|nacht)|prettige? (?:kerst|weekend)|vrolijk kerstfeest|gelukkig nieuwjaar|dzień dobry|dobry wieczór|wesołych świąt)(?!\p{L})|(?:早上|下午|晚上)好|[圣聖][诞誕]快[乐樂]|新年快[乐樂]|周末愉快|メリークリスマス/gu
// The groups of such words that the question holds and the reading does not carry.
function shifted(raw, q) {
  let rest = q.normalize('NFC').toLowerCase().replace(/https?:\/\/\S+|0x[0-9a-f]+|[0-9a-f]{40,}/g, ' ').replace(/\s+/g, ' ').replace(GREETINGS, ' ')
  // "hier" is yesterday in French, but here in German and Dutch.
  const hier = /(?<!\p{L})hier(?!\p{L})/u.test(rest) && !/(?<!\p{L})(ist|war|wurde|hat|der|die|das|is|het|een)(?!\p{L})/u.test(rest)
  return [hier && 'day', ...SHIFTS.map(([op, words]) => { const n = rest.match(words)?.length ?? 0; rest = rest.replace(words, ' '); return n > raw.claims.filter(c => c.op === op).length && (op !== 'paid' || raw.token_claims.length > 0 || raw.claims.some(c => c.field === 'value')) && op })].filter(Boolean)
}
// A cause that the question states.
const BECAUSE = /(?<!\p{L})(because|due to|caused by|owing to|out of gas|gas limit|slippage|insufficient|not enough|too low|expired|deadline|weil|wegen|aufgrund|parce que|à cause|porque|debido a|por falta|por causa|perché|a causa|из-за|потому что|çünkü|yüzünden|omdat|vanwege|ponieważ|z powodu)(?!\p{L})|因[为為]|由[于於]|のため/iu
// Whether a question is about a transaction of its own, not about how such things work or what something costs.
const OWN = /(?<!\p{L})(my|mine|our|i (sent|paid|made|moved)|mein\p{L}*|mon|ma|mes|mis?|meus?|minhas?|mi[ao]|мо[йяеиёю]\p{L}*)(?!\p{L})|我|私の/iu
const ABOUT = /transa[ckqzç]|транзакц|платеж|платёж|перевод|transfer|transf[eé]r|trasferi|bonifico|virement|überweis|zahlung|pa[iy]e?ment|\bpa(go|id)\b|pagamento|deposit|withdraw|swap|\btxn?\b|przelew|płatno|betaling|overschrijving|işlem|ödeme|havale|交易|转账|轉帳|付款|支付|送金|取引/iu, GENERAL = /how (do|does|can|to|many)\b|what (is|are|does) (an? |the (price|cost|meaning))|price|explain|wie funktion|was ist ein|comment (fonction|faire)|qu['’]est-ce qu|qué es|cómo (funcion|hac)|o que é|como (funcion|faz)|come funzion|cos['’]è|что такое|как работа|什么是|如何|怎么|とは/iu
// What the readings of one question say together: the wallets that a reading with some key gives no part, and whether one of them is about the time or only asks if it was mined; one that is refused counts too. The oldest questions are dropped.
const asked = new Map()
function askedIn(q) {
  const id = createHash('sha256').update(q).digest('hex'), seen = asked.get(id)?.at > Date.now() - 120000 ? asked.get(id) : { partless: new Map(), timed: false, mined: false }
  seen.at = Date.now(); asked.delete(id); asked.set(id, seen); if (asked.size > 2000) asked.delete(asked.keys().next().value)
  return seen
}
const aboutTime = f => f.asks.includes('timestamp') || f.claims.some(c => c.field === 'timestamp') || f.compare.some(c => c.field === 'time')
// What `check` saw in the question about each reading: how its amounts are written, the unclear ones a reader has rewritten, and what no claim covers.
// `left` is a figure or a sum of money; `short` is a hash or address that was not taken up, `lost` a word that changes the claim and `why` a stated cause.
const FIAT = /(?<!\p{L}|tether |-)(usd(?! ?coin)|eur|gbp|dollars?|dólares?|dollari?|euros?|доллар\p{L}*|евро)(?!\p{L})|美元|欧元/iu, notes = new WeakMap(), EXACTLY = /exact|esatt|exakt|precis|précis|genau|esattamente|ровно|точно|正好|恰好|ちょうど|tam olarak|dokładnie/i
function note(raw, q) {
  const list = numbersIn(q), amounts = [...raw.claims.filter(c => AMOUNTS.includes(c.field)).map(c => c.value), ...raw.token_claims.map(t => t.amount)].filter(Boolean), written = new Map()
  const meant = new Map([...list].filter(w => UNCLEAR.test(w)).flatMap(w => figures(w).map(r => [units(...r), w])))
  for (const v of amounts) { const d = !list.has(v) && decimal(v), as = d && meant.get(units(...d)); if (as) written.set(v, as) }
  const same = new Set(amounts.flatMap(v => figures(v).map(r => units(...r)))), stated = new Set([...list].filter(w => figures(w).some(r => same.has(units(...r)))))
  const dates = raw.claims.filter(c => c.field === 'timestamp').flatMap(c => c.value.match(/\d+/g) ?? []), parts = new Set([...raw.chains.flatMap(c => c.match(/\d+/g) ?? []), ...dates, ...dates.map(n => n % 100)].map(Number))
  const seen = askedIn(q), gone = shifted(raw, q); seen.timed ||= gone.includes('day')
  const known = new Set([...raw.tx_hashes.map(clean), ...[...raw.claims.map(c => c.value), ...raw.token_claims.flatMap(t => [t.symbol, t.from, t.to]), ...raw.wallets, ...raw.chains].filter(Boolean).map(v => v.trim().toLowerCase())])
  notes.set(raw, { style: styleOf(stated), written, lost: gone.some(op => op !== 'day'), why: BECAUSE.test(q), about: ABOUT.test(q) && (OWN.test(q) || !GENERAL.test(q)), seen, exact: EXACTLY.test(q), left: /[$€£]\s?\d|\d\s?[$€£]/.test(q) || FIAT.test(q) || [...list].some(w => !stated.has(w) && !w.split(/[.,]/).every(n => parts.has(Number(n)))),
    short: (q.toLowerCase().match(/(?<![0-9a-z])(?:0x[0-9a-f]*|[0-9a-f]{40,})(?![0-9a-z])/g) ?? []).some(w => !known.has(w) && !known.has('0x' + w)) })
}
function noted(raw) {
  const f = cut(raw), n = notes.get(raw) ?? {}, as = v => n.written?.get(v) ?? v, once = list => [...new Map(list.map(c => [JSON.stringify(c), c])).values()]
  const only = f.tx_hashes.length === 1, about = h => only ? null : h, low = v => v?.trim().toLowerCase(), size = v => v && decimal(v)?.join('/')
  const moves = once(f.token_claims.map(t => ({ ...t, tx_hash: about(t.tx_hash), amount: as(t.amount) })))
  // What a token claim says already is not a claim about the transaction as well: its two ends, and its amount as a value in that token.
  const again = c => c.op === 'is' && moves.length > 0 && (['from', 'to'].includes(c.field) ? moves.every(t => low(t[c.field]) === low(c.value)) : c.field === 'value' && c.unit && moves.some(t => t.symbol && ticker(t.symbol) === ticker(c.unit) && size(t.amount) === size(as(c.value))))
  // A stated time is never judged: the wordings of times and zones have no end. The answer gives the time instead.
  // Where one reading asks if it was mined and another if it succeeded, the first counts: a failed transaction was mined too.
  const claims = f.claims.filter(c => c.field !== 'timestamp').map(c => ({ ...c, tx_hash: about(c.tx_hash), value: as(c.value), ...(n.seen?.mined && went(c) && { op: 'is', value: 'mined' }) }))
  return { ...f, ...n, timed: n.seen?.timed ?? aboutTime(f), asks: f.asks.filter(a => a !== 'timestamp'), topic: !f.tx_hashes.length && n.about ? 'transaction' : f.topic, claims: once(claims.filter(c => !again(c))), token_claims: moves }
}

// Every value a figure can stand for. In a whole number a separator can only group. "1,500" is 1500 as a rule and "1.500" is unclear, unless the question shows how it writes figures.
// `usual` is the reading that decides if it fits, `as` says which one that is.
function figures(text, whole, style) {
  const s = text.trim().replace(/\s*(ether|eth|pol|matic|bnb|gwei|wei|gas)$/i, ''), grouped = /^[1-9]\d{0,2}(?:([.,'’\s_])\d{3})(?:\1\d{3})*$/.test(s) && [BigInt(s.replace(/\D/g, '')), 0]
  if (whole && grouped) return [grouped]
  const d = decimal(text)
  if (!d || !UNCLEAR.test(s)) return d ? [d] : []
  const pair = [[grouped[0], 3], grouped], usual = style ? pair[Number((style === 'comma') === s.includes(','))] : s.includes(',') ? grouped : null
  return Object.assign(style ? [usual] : pair, usual && { usual, as: `${s} as ${units(...usual)}` })
}
// Weighs a figure against every value the stated one can have: 'yes', 'near', 'no', or { fits, not } if that depends on the reading.
function weigh(actual, scale, stated, op) {
  const all = stated.map(s => holds(actual, scale, s, op)), read = yes => stated.filter((_, i) => (all[i] === 'yes') === yes).map(s => units(...s)).join(' or ')
  if (stated.usual && holds(actual, scale, stated.usual, op) === 'yes' || all.every(v => v === 'yes')) return 'yes'
  return all.includes('yes') ? { fits: read(true), not: read(false) } : all.every(v => v === 'no') ? 'no' : 'near'
}
const eitherWay = (text, v) => v.fits ? `; "${text}" fits if read as ${v.fits}, not if read as ${v.not}` : ''

// Compares an exact figure of `scale` decimals with a stated one: 'yes' if it fits exactly or as a correct rounding within 5% (0.0021 for 0.002134), 'near' if a coarser figure may stand for it all the same, else 'no'.
export function holds(actual, scale, [digits, places], op) {
  const top = BigInt(Math.max(scale, places)), a = actual * 10n ** (top - BigInt(scale)), step = 10n ** (top - BigInt(places)), c = digits * step, gap = a > c ? a - c : c - a, zeros = n => n ? String(n).match(/0*$/)[0].length : Infinity
  if ({ more_than: a > c, less_than: a < c, at_least: a >= c, at_most: a <= c, exactly: a === c }[op] ?? (a === c || (places && gap * 2n <= step && gap * 20n <= a))) return 'yes'
  return zeros(c) > zeros(a) && ((gap < step && gap * 2n <= a) || gap * 20n <= a) ? 'near' : 'no'
}
const LABEL = { status: 'the status', from: 'the sender', to: 'the recipient', block: 'the block', value: 'the value', gas_used: 'the gas used', fee: 'the fee', gas_price: 'the gas price', timestamp: 'the time', contract_created: 'the contract created', confirmations: 'the number of confirmations', nonce: 'the nonce' }
const OPS = { is: '', is_not: 'anything other than ', about: 'about ', more_than: 'more than ', at_least: 'at least ', less_than: 'less than ', at_most: 'at most ' }
const priceOf = x => x.receipt?.effectiveGasPrice ?? x.tx.gasPrice
// Since EIP-1559 a pending transaction only names the most it will pay.
const capped = x => x.status === 'pending' && Number(x.tx.type ?? 0) >= 2
const wanted = value => /not.?found|not.*exist/i.test(value) ? 'not_found' : /(\bnot?\b|n't|never|without).*(fail|revert|error)/i.test(value) ? 'success' : /pend|unconfirm|not.*(confirmed|mined|included)/i.test(value) ? 'pending' : /fail|revert|unsuccess|error|not|n't|reject/i.test(value) ? 'failed' : /succe|complet|went|through|\bok\b|pass|finali|settl|execut|^(yes|true|done|valid)$/i.test(value) ? 'success' : /confirm|mined|includ/i.test(value) ? 'mined' : null
// Whether a claim says that the transaction succeeded.
const went = c => c.field === 'status' && { is: 'success', is_not: 'failed' }[c.op] === wanted(c.value)
const NATIVE = { ETH: /^(eth|ethers?|ethereum|native)$/, POL: /^(pol|matic|polygon|native)$/, BNB: /^(bnb|binancecoin|native)$/ }
const nativeOf = coin => NATIVE[coin === 'test ETH' ? 'ETH' : coin]
const ownCoin = (u, coin) => u.trim() === 'Ξ' || (coin === 'test ETH' ? NATIVE.ETH.test(plain(u).replace(/^(test|sepolia)/, '')) : NATIVE[coin].test(plain(u)))
const coinUnit = u => /gwei/i.test(u ?? '') ? 'gwei' : /wei/i.test(u ?? '') ? 'wei' : 'coin', whole = v => WALLET.test(v.trim())
// A payment that no contract code took part in: it used the bare 21000 gas, so nothing moved but its own value.
const bare = x => x.status === 'success' && x.tx.input === '0x' && Number(x.receipt.gasUsed) === 21000

// Whether coins may have moved, or contracts been made, where a receipt does not show it.
const inner = x => x.status !== 'failed' && (x.status === 'pending' ? x.tx.input !== '0x' : !bare(x))

// One stated fact against the chain: { ok, text }. By default only the fact is given and `ok` is null. True if the claim fits exactly or as a correct rounding.
// False only where one fact settles it: the status, the sender, and in a bare payment also the recipient, the value and the fee; `not` then says what is denied.
function judge(c, x, f) {
  const seen = x.fields, name = LABEL[c.field], fact = (actual, ok = null, more) => ({ ok, text: `${name} is ${actual}`, not: `, not ${OPS[c.op]}${c.value}${c.unit && !c.value.includes(c.unit) ? ` ${c.unit}` : ''}`, ...more })
  if (c.field === 'status') {
    const meant = wanted(c.value), block = meant === 'mined' && x.status !== 'pending' && `it was included in block ${seen.block_number}`, fits = Boolean(block) || meant === x.status, plainly = meant && ['is', 'is_not'].includes(c.op) && (x.status !== 'pending' || fits || meant === 'not_found')
    return { ok: plainly ? fits === (c.op === 'is') : null, text: { success: x.broken ? `the transaction itself succeeded, but ${x.broken}` : block ? `${block} and succeeded` : 'it succeeded', failed: block ? `${block}, but it failed` : 'it failed', pending: 'it is still pending' }[x.status] }
  }
  if (['from', 'to', 'contract_created'].includes(c.field)) {
    const actual = seen[c.field], w = c.value.trim().toLowerCase()
    if (c.field === 'contract_created' && !actual) return { ok: null, text: 'it is not itself a successful contract creation', made: inner(x) }
    if (c.op !== 'is' || !whole(w)) return fact(actual ?? 'empty')
    // Behind a contract call a wallet can have paid or been paid without being the sender or the recipient of the transaction.
    const inside = f.token_claims.length || f.claims.some(d => ['value', 'to'].includes(d.field)) || JSON.stringify([x.tx.input, x.tx.to, x.receipt?.logs]).toLowerCase().includes(w.slice(2))
    return fact(actual ?? 'empty', actual === w || (c.field === 'to' ? bare(x) : c.field === 'from' && (bare(x) || !inside)) ? actual === w : null, { hidden: c.field === 'to' && actual !== w && inner(x) })
  }
  const price = priceOf(x), stated = c.unit ?? (/^0x/i.test(c.value) ? null : c.value.match(/\d\s*([a-zΞ$][a-z₮$.]*)$/i)?.[1].replace(/^(k|m|mil|mln|million|thousand|gas)$/i, '') || null), unit = coinUnit(stated), show = wei => () => money(wei, x.coin, unit === 'coin' ? f.unit : unit), count = v => [v, 0, () => v]
  const [actual, scale, shown] = { value: [x.wei, 18, show(x.wei)], fee: [x.fee?.wei, 18, show(x.fee?.wei)], gas_price: [price && BigInt(price), 18, () => `${units(BigInt(price), 9)} gwei`], block: count(seen.block_number), gas_used: count(seen.gas_used), confirmations: count(x.timed ? seen.confirmations : null), nonce: count(x.tx.nonce == null ? null : Number(x.tx.nonce)) }[c.field]
  if (actual == null) return { ok: null, text: `${name} is not known${x.status === 'pending' ? ' while it is pending' : ''}` }
  if (c.field === 'gas_price' && capped(x)) return { ok: null, text: `the gas price is at most ${shown()}, and is set when it is mined` }
  if (c.field === 'fee' && x.fee.partial) return { ok: null, text: `the fee is at least ${shown()}, ${x.fee.note}` }
  // "12 confirmations" asks for at least that many. A fee in gwei is often meant as the gas price.
  const op = c.op === 'is' && f.exact ? 'exactly' : c.op === 'is' && c.field === 'confirmations' ? 'at_least' : c.op, exact = !scale || unit === 'wei', said = figures(c.value, exact, f.style), places = exact ? 0 : unit === 'gwei' || (c.field === 'gas_price' && !stated) ? 9 : 18
  if (!said.length || op === 'is_not' || /\d\s*(k|m|mil|mln|million|thousand)\b/i.test(c.value) || (scale && stated && unit === 'coin' && !ownCoin(stated, x.coin))) return fact(shown())
  const v = weigh(BigInt(actual), places, said, op), denied = v === 'no' && op !== 'about' && stated && bare(x) && (c.field === 'value' || (c.field === 'fee' && unit === 'coin' && (x.fee.gas === undefined || weigh(x.fee.gas, places, said, op) === 'no')))
  const r = fact(shown(), v === 'yes' || (denied ? false : null), { read: (v === 'yes' || said.length === 1) && said.as, hidden: c.field === 'value' && v !== 'yes' && inner(x) })
  return { ...r, text: r.text + (c.field === 'fee' && unit !== 'coin' && v !== 'yes' && price ? `, at a gas price of ${units(BigInt(price), 9)} gwei` : '') + eitherWay(`${c.value}${c.unit ? ` ${c.unit}` : ''}`, v) }
}
// A token transfer is confirmed only if it alone fits: a listed contract, or the one named by its address, whole addresses, the right amount and not 0, as anyone can log a transfer of nothing in another's name. It is never denied, as a payment can be split, or go by another name.
function judgeToken(c, x, f) {
  const list = x.fields.token_transfers; if (!list) return { ok: null, text: 'its token transfers are not known while it is pending' }
  const here = LISTED[x.chain], symbol = c.symbol && !/^0x/i.test(c.symbol) ? ticker(c.symbol) : null, said = c.amount ? figures(c.amount, false, f.style) : [], ends = ['from', 'to'].filter(k => c[k])
  const alike = list.filter(t => symbol ? here.get(t.token)?.names.includes(symbol) ?? symbol === ticker(t.symbol) : t.token === c.symbol?.trim().toLowerCase()), mine = alike.filter(t => ends.every(k => t[k] === c[k].trim().toLowerCase()))
  const [t] = mine, v = !c.amount ? 'yes' : t && !t.raw_units && said.length && !/\d\s*(k|m|mil|mln|million|thousand)\b/i.test(c.amount) ? weigh(BigInt(t.amount.replace('.', '')), t.amount.split('.')[1]?.length ?? 0, said, f.exact ? 'exactly' : 'is') : 'no'
  const ok = v === 'yes' && t && (mine.length === 1 || !c.amount) && mine.every(t => /[1-9]/.test(t.amount) && t.token_id === undefined && (!symbol || here.has(t.token))) && x.count === list.length && !x.unread || null, shown = [mine, alike, list].find(l => l.length) ?? [], note = here.get(shown[0]?.token)?.note
  return { ok, read: ok && said.as, text: [shown.length ? `it moved ${shown.slice(0, 3).map(t => moved(t, x.chain)).join(', ')}${shown.length > 3 ? ` and ${shown.length - 3} more` : ''}${note ? ` (${note})` : ''}${mine.length ? eitherWay([c.amount, c.symbol].filter(Boolean).join(' '), v) : ''}` : 'its logs show no token transfer that could be read',
    symbol && KNOWN.has(symbol) && shown === mine && !here.has(t.token) && 'that contract only gives itself that name and is not among the official ones listed here', symbol && nativeOf(x.coin).test(symbol) && `in the coin itself the value is ${units(x.wei, 18)} ${x.coin}`].filter(Boolean).join('; ') }
}

// What a wallet named in the question does in a transaction, or only where its address stands: a spender or a smart account has a part that no transfer shows. Null if it is nowhere. An address that is nearly all zeros cannot be told from padding.
function partOf(w, x) {
  const f = x.fields, list = f.token_transfers ?? []
  const parts = [w === f.from && 'is the sender of the transaction', w === f.to && 'is the recipient of the transaction', w === f.contract_created && 'is the contract created', list.some(t => t.token === w) && 'is a token contract in it',
    ...list.filter(t => t.from === w || t.to === w).slice(0, 3).map(t => `${t.to === w ? 'received' : 'sent'} ${amountOf(t, x.chain)}`)].filter(Boolean)
  const places = [[x.receipt?.logs, 'its logs'], [x.tx.input, 'its input data']].filter(([data]) => !/^0x0{24}/.test(w) && JSON.stringify(data ?? '').toLowerCase().includes(w.slice(2))).map(([, name]) => name)
  return parts.join(' and ') || (places.length ? `appears in ${places.join(' and ')}; what it does there is not told here` : null)
}

const NOT_HELD = { dollar_value: 'Its worth in dollars is not given: no price source is used here.', internal_transfers: 'Internal transfers, coins moved by contracts while it ran, are not written in the receipt and so are not listed; a trace on a block explorer shows them.', other: 'Part of the question is outside what a transaction lookup shows.' }
// A sentence for each thing asked that the summary does not already lead with.
function lines(asks, x, unit) {
  const f = x.fields, price = priceOf(x), data = x.tx.input ?? '0x', alone = asks.length === 1, settled = x.status !== 'pending'
  const say = {
    fee: alone && x.fee && `The fee was ${money(x.fee.wei, x.coin, unit)}.`, value: alone && `The value was ${money(x.wei, x.coin, unit)}.`, gas_used: alone && settled && `It used ${f.gas_used} gas.`,
    block: alone && settled && `It is in block ${f.block_number}.`, from: alone && `The sender is ${f.from}.`, to: alone && f.to && `The recipient is ${f.to}.`, confirmations: alone && f.confirmations && `It has ${f.confirmations} confirmations.`,
    contract_created: settled && (f.contract_created ? `It created contract ${f.contract_created}.` : 'It is not itself a successful contract creation.'), gas_price: price && (capped(x) ? `It offers at most ${units(BigInt(price), 9)} gwei per gas; the price it pays is set when it is mined.` : `The gas price ${settled ? 'was' : 'is'} ${units(BigInt(price), 9)} gwei.`), nonce: x.tx.nonce != null && `Its nonce is ${Number(x.tx.nonce)}.`, tx_type: `It is ${x.kind ?? 'a legacy transaction (type 0)'}.`,
    input_data: data === '0x' ? 'It carries no input data.' : `Its input data is ${data.length / 2 - 1} bytes and starts with ${data.slice(0, 10)}.`, token_transfers: f.token_transfers?.length === 0 && !x.unread && 'Its logs record no token transfers.',
    failure_reason: x.status === 'success' ? !x.broken && 'It did not fail.' : !x.told && x.cause
  }
  return asks.map(a => say[a]).filter(Boolean)
}

const SIZE = { time: ['later', 'earlier', 'at the same time'], value: ['larger in value', 'smaller in value', 'equal in value'], fee: ['higher in fees', 'lower in fees', 'equal in fees'], gas_used: ['higher in gas used', 'lower in gas used', 'equal in gas used'] }
// Sets the first transaction against the second. Amounts of different coins and block numbers of different chains are not compared.
function versus(a, b) {
  const get = { time: x => x.fields.timestamp && BigInt(Date.parse(x.fields.timestamp)), value: x => a.coin === b.coin ? x.wei : null, fee: x => a.coin === b.coin ? x.fee?.wei ?? null : null, gas_used: x => x.fields.gas_used, from: x => x.fields.from, to: x => x.fields.to }
  const order = k => { const p = get[k](a), q = get[k](b); return p === null || q === null ? null : p === q ? 0 : p > q ? 1 : -1 }
  const words = Object.keys(SIZE).map(k => [k, order(k)]).filter(([, o]) => o !== null).map(([k, o]) => SIZE[k][o > 0 ? 0 : o < 0 ? 1 : 2]), ends = [['sender', order('from')], ['recipient', order('to')]].filter(([, o]) => o !== null), same = ends.filter(([, o]) => o === 0).map(([name]) => name)
  const ties = same.length ? `they share the same ${same.join(' and ')}` : `their ${ends.map(([name]) => `${name}s`).join(' and ')} differ`
  return words.length ? `Set against the second, the first transaction is ${words.join(', ')}; ${ties}.` : `T${ties.slice(1)}.`
}

const HASH = /^0x[0-9a-f]{64}$/, cut = v => typeof v === 'string' ? v.slice(0, 300) : Array.isArray(v) ? v.map(cut) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cut(x)])) : v
// The addresses a reading gives a part in a claim, and those it only names.
function walletsOf(f) {
  const only = list => new Set(list.filter(v => v && WALLET.test(v.trim())).map(v => v.trim().toLowerCase()))
  const placed = only([...f.claims.map(c => c.value), ...f.token_claims.flatMap(t => [t.symbol, t.from, t.to]), ...f.tx_hashes])
  return { placed, loose: [...only(f.wallets)].filter(w => !placed.has(w)) }
}
const clean = h => { const s = h.trim().toLowerCase(); return s.match(/(?<![0-9a-z])0x[0-9a-f]{64}(?![0-9a-z])/)?.[0] ?? (/^[0-9a-f]{64}$/.test(s) ? '0x' + s : s) }
const chainsIn = f => [...new Set([...f.chains, ...f.tx_hashes.flatMap(h => h.match(/https?:\/\/[^/\s]+/gi) ?? [])].map(chainOf).filter(Boolean))]
const names = list => list.map(r => CHAINS[r.chain].name).join(', ')

// Why a hash gave no result, in words.
function lost(hash, hit, misses) {
  const name = CHAINS[hit?.chain]?.name, none = misses.filter(r => r.kind === 'none'), down = misses.filter(r => r.kind === 'down')
  if (hit?.kind === 'conflict') return `Nodes for ${name} disagree about ${hash} (${hit.hosts.map(host).join(', ')}), so nothing is stated about it.`
  if (hit?.kind === 'no_receipt') return `Transaction ${hash} is in ${name} block ${hit.block}, but no node gave its receipt, so whether it succeeded is not known.`
  if (hit) return `Transaction ${hash} is in ${name} block ${Number(hit.receipt.blockNumber)}, from ${hit.tx.from} to ${hit.tx.to || 'a new contract'}, value ${units(BigInt(hit.tx.value), 18)} ${CHAINS[hit.chain].coin}. Whether it succeeded cannot be known from its receipt: receipts before the Byzantium fork (block 4370000) carry no status, and it used its whole gas limit and left no logs, as a failed one would.`
  const parts = [none.length && `No transaction ${hash} was found on ${names(none)}: at least two nodes with the full history of each chain do not know it.${none.some(r => r.hosts.length < CHAINS[r.chain].full) ? ' A very recent transaction may not have reached them yet.' : ''}`, down.length && `${names(down)} could not be checked just now, as too few nodes replied, so transaction ${hash} may still exist there.`].filter(Boolean)
  // The chain that was asked about comes first.
  return (misses[0].kind === 'down' ? parts.reverse() : parts).join(' ')
}

// Runs a lookup in the name of `who`, normally the caller's address; without it every lookup counts as its own asker.
async function run(f, who = Symbol('asker')) {
  const mine = running.get(who) ?? 0, total = [...running.values()].reduce((a, b) => a + b, 0)
  if (mine >= LOOKUPS_EACH || total >= LOOKUPS) throw new SourceError('too many lookups at once')
  running.set(who, mine + 1)
  try { return await asker.run(who, look, noted(f)) } finally { if (running.get(who) > 1) running.set(who, running.get(who) - 1); else running.delete(who) }
}
async function look(f) {
  if (f.topic === 'other') return invalid('This service looks up a transaction by its hash; the question is about something else.')
  const hashes = [...new Set(f.tx_hashes.map(clean))], good = hashes.filter(h => HASH.test(h)), bad = hashes.find(h => !HASH.test(h))?.slice(0, 90), named = chainsIn(f), covered = named.filter(isCovered), strange = named.filter(c => !isCovered(c)).join(', ')
  if (!hashes.length) return unknown('No transaction hash was given.', ['the transaction hash (0x and 64 hexadecimal characters)'])
  if (!good.length && strange && !covered.length && !/^0x/.test(bad)) return unknown(`${strange} is not covered. Chains covered: ${COVERED}.`, [`a data source for ${strange}`])
  if (!good.length) return invalid(`"${bad}" is not a transaction hash${/^0x[0-9a-f]{40}$/.test(bad) ? ' but an address' : ''}: a hash is 0x followed by exactly 64 hexadecimal characters${/^0x[0-9a-f]+$/.test(bad) ? `, and this has ${bad.length - 2}` : ''}.`, ['a valid transaction hash'])

  const views = await Promise.all(good.slice(0, 4).map(async hash => {
    const { hits, misses, curbed, unchecked } = await seek(hash, covered); if (curbed && !misses.length) return { hash, lost: `${CURBED}${named.length ? '' : ', or name the chain'}.` }
    const hit = hits.find(r => r.kind === 'mined' && r.outcome) ?? hits.find(r => r.kind === 'pending') ?? hits[0]
    return hit?.kind === 'pending' || hit?.outcome ? { hash, x: await view(hit), also: hits.filter(r => r !== hit), misses } : { hash, lost: lost(hash, hit, misses) + (curbed ? ` ${PARTLY}` : '') + (unchecked?.length ? ` ${SEP_SKIPPED}` : ''), nowhere: !hit && !unchecked?.length && misses.every(r => r.kind === 'none') && misses }
  }))
  const [first] = views, { x } = first, unit = f.unit, brief = v => v.lost ?? summary(v.x, unit, true), many = views.length > 1, plainly = f.plain && !many, tag = v => many ? ` (${v.hash.slice(0, 10)}…)` : ''
  // With several transactions, those that did not go through are named first.
  const fallen = many && views.filter(v => v.x?.status !== 'success' || v.x.broken).map(v => `${v.hash.slice(0, 10)}… ${v.x?.broken ? `succeeded itself, but ${v.x.broken}` : v.x ? { failed: 'failed and moved nothing', pending: 'is still pending' }[v.x.status] : v.nowhere ? 'was not found' : 'could not be settled'}`).join(', '), opening = fallen ? `Transaction ${fallen}.` : ''
  if (strange && !covered.length) return unknown(`${strange} is not covered, so nothing was looked up there. Chains covered: ${COVERED}. ${views.map(v => v.x ? `The hash does exist on ${CHAINS[v.x.chain].name}: ${brief(v)}` : v.lost).join(' ')}`, [`a data source for ${strange}`])
  if (first.nowhere && !strange) return answered(plainly ? `Not found: n${first.lost.slice(1)}` : [opening, ...views.map(brief)].filter(Boolean).join(' '), { tx_hash: first.hash, status: 'not_found', ...Object.fromEntries(fields.slice(2).map(k => [k, null])) }, new Date().toISOString(), `read from ${first.nowhere.flatMap(r => r.hosts).map(host).join(', ')}`)
  if (!x) return unknown([opening, ...views.map(brief)].filter(Boolean).join(' '), ['a transaction that the nodes can read'])

  // A chain that was named and does not hold the transaction may be the other end of a bridge, so it is never a plain no.
  const apart = covered.filter(c => !views.some(v => v.x?.chain === c)), on = [...new Set(views.map(v => v.x && CHAINS[v.x.chain].name).filter(Boolean))].join(' and ')
  const strayed = apart.length ? `This transaction is on ${x.chain === 'sepolia' ? 'the Sepolia testnet, not on Ethereum mainnet' : on}${covered.includes(x.chain) ? '' : `; it ${first.misses.some(r => apart.includes(r.chain) && r.kind === 'none') ? 'was not found' : 'could not be checked'} on ${apart.map(c => CHAINS[c].name).join(' or ')}`}. An arrival on another chain would be a different transaction.` : ''
  // With several transactions, a claim that names none of them is held against each. An amount may then be a sum, and is not judged.
  const doubtful = f.seen?.partless.get(f.key), unsure = c => doubtful && [c.value, c.from, c.to].some(v => v?.trim().toLowerCase() === doubtful)
  const settle = (c, go) => {
    const on = many && c.tx_hash ? [views.find(v => v.hash === clean(c.tx_hash)) ?? { hash: clean(c.tx_hash) }] : views, all = on.map(v => { const r = v.x ? go(c, v.x, f) : { ok: null, text: 'that transaction could not be read' }; return { ...r, text: r.text + tag(v) } }), sum = on.length > 1 && (c.field === undefined || ['value', 'fee'].includes(c.field)), money = ['value', 'fee'].includes(c.field)
    return { field: c.field, hash: c.tx_hash, ok: !sum && !unsure(c) && all.every(r => r.ok === all[0].ok) && !(all[0].ok === false && money && (many || f.left)) ? all[0].ok : null, hidden: all.some(r => r.hidden), made: all.some(r => r.made), read: all.map(r => r.read).find(Boolean), text: all.map(r => r.text).join('; '), not: all[0].not ?? '' }
  }
  const checks = [...f.claims.map(c => settle(c, judge)), ...f.token_claims.map(c => settle(c, judgeToken))]
  const aside = walletsOf(f).loose.map(w => { const part = views.map(v => v.x && partOf(w, v.x)).map((said, i) => said && said + tag(views[i])).filter(Boolean).join('; '); return `The question also names ${w}${part ? `, which ${part}` : bad || good.length > 4 || views.some(v => !v.x) ? '; what it does is not told, as not every hash was read' : ', which is not its sender, its recipient or a party to a transfer listed here'}.` })
  // A stated cause is answered with what was found and never judged: running out of gas and an invalid instruction leave the same receipt. A cause can be named in any words, so a failure that was claimed counts as one.
  const why = f.why || (views.some(v => v.x?.status === 'failed') && checks.some(c => c.field === 'status' && c.ok)), causes = why ? views.filter(v => v.x?.status === 'failed').map(v => v.x.cause.replace(/\.$/, `${tag(v)}.`)) : []
  // The verdict. A question that is also about the time gets none, as a yes or no could be taken for one about the time. Both words need every hash of the question found by two nodes on the chain named, and no word of it lost in the reading. "No" needs one claim that a fact rules out, "Yes" that every claim fits, nothing in the question is left over and nothing failed that is said to have been paid.
  const found = !bad && !f.short && !f.lost && !strayed && good.length <= 4 && views.every(v => v.x?.hosts.length > 1 && !v.also.length && !v.x.broken), denied = checks.filter(c => c.ok === false && !checks.some(d => d.ok && d.field === c.field))
  const stood = v => v.x.status === 'success' || (checks.some(c => c.field === 'status' && (!c.hash || clean(c.hash) === v.hash)) && !f.token_claims.length && !f.claims.some(c => c.field === 'value'))
  const extra = f.left || why || aside.length || strange || f.unit === 'dollar' || (many && f.compare.length) || f.asks.some(a => NOT_HELD[a])
  // A Sepolia transaction is never given as a plain Yes or No to a question that may be about Ethereum mainnet.
  const verdict = !checks.length || !found || f.timed || views.some(v => v.x?.chain === 'sepolia') ? '' : denied.length ? 'No' : !extra && checks.every(c => c.ok) && views.every(stood) ? 'Yes' : ''
  // What is wrong comes before what is right.
  const reads = [...new Set(checks.filter(c => c.read).map(c => `reading ${c.read}`))], still = !many && !f.claims.some(c => c.field === 'status') && (x.broken ? `the transaction itself succeeded, but ${x.broken}` : checks.length && { failed: 'the transaction failed and moved nothing', pending: 'the transaction is still pending and has moved nothing yet' }[x.status])
  const spoken = [verdict && fallen, still, ...checks.toSorted((a, b) => denied.includes(b) - denied.includes(a)).map(c => c.text + (verdict === 'No' && denied.includes(c) ? c.not + (c.read ? ` (reading ${c.read})` : '') : ''))].filter(Boolean).join('; ')
  const times = f.timed ? views.filter(v => v.x).map(({ hash, x }) => `${many ? `Transaction ${hash.slice(0, 10)}…` : 'It'} ${x.fields.timestamp ? `was mined at ${when(x.fields.timestamp)}` : x.status === 'pending' ? 'is not in a block yet, so it has no time' : 'was mined at a time that could not be read'}.`) : []
  const restLead = [opening, !plainly && strayed, ...times, spoken && `${spoken[0].toUpperCase()}${spoken.slice(1)}.`, !f.timed && checks.some(c => f.lost || c.field !== 'status') && 'Whether that matches the question is not judged here.'].filter(Boolean).join(' ')
  const lead = verdict ? `${[verdict, ...(verdict === 'Yes' ? reads : [])].join(', ')}: ${spoken}.` : !many && x.chain === 'sepolia' && restLead ? `${STATUS_WORD[x.status]}: ${restLead}` : restLead
  const out = (field, key, test) => checks.some(c => c[key]) || (f.asks.includes(field) && views.some(v => v.x && test(v.x)))
  const unseen = [out('value', 'hidden', x => inner(x) || (!x.wei && x.status !== 'failed')) && `${x.coin} moved`, out('contract_created', 'made', x => !x.fields.contract_created && inner(x)) && 'A contract created'].filter(Boolean).map(what => `${what} inside a contract call is not visible here.`)
  const answer = [lead, ...causes, ...aside.slice(0, 5), aside.length > 5 ? `${aside.length - 5} more addresses named are not described.` : '', many && views[1].x ? versus(x, views[1].x) : '', ...(many ? views.map(brief) : [...lines(why ? f.asks.filter(a => a !== 'failure_reason' || x.status !== 'failed') : f.asks, x, unit), ...unseen, plainly ? headline(x) : summary(causes.length ? { ...x, told: false } : x, unit), plainly && strayed]), ...(many ? unseen : []), f.short ? 'Another hash or address in the question was not looked up.' : '',
    first.also.length ? `The same hash also exists on ${names(first.also)}, because the transaction was signed for no particular chain.` : '', bad ? `"${bad}" is not a valid hash and was not looked up.` : '',
    good.length > 4 ? `Only the first 4 of ${good.length} hashes were looked up.` : '', strange ? `${strange} is not covered.` : '', ...Object.keys(NOT_HELD).filter(a => f.asks.includes(a) || (a === 'dollar_value' && unit === 'dollar')).map(a => NOT_HELD[a])].filter(Boolean).join(' ')
  const { block_number: block, timestamp } = x.fields
  return answered(answer, x.fields, block === null ? `${new Date().toISOString()}, not yet in a block` : `block ${block}${timestamp ? ` (${timestamp})` : ''}`, `${CHAINS[x.chain].explorer}/tx/${x.fields.tx_hash}, read from ${x.hosts.map(host).join(' and ')}`)
}

export const fields = ['tx_hash', 'status', 'from', 'to', 'block_number', 'value_eth', 'chain', 'value_wei', 'gas_used', 'fee_eth', 'timestamp', 'contract_created', 'confirmations', 'token_transfers']

const text = v => typeof v === 'number' ? String(v) : typeof v === 'string' && v.trim() ? v.trim() : null
export function direct(b) {
  const given = text(b.tx_hash)?.slice(0, 300), chain = text(b.chain)?.slice(0, 300); if (!given) return null
  return { topic: 'transaction', plain: true, tx_hashes: given.match(/(?<![0-9a-z])(?:https?:\/\/\S*?)?0x[0-9a-f]{64}(?![0-9a-z])/gi) ?? [given], chains: chain ? [chain] : [], asks: [], unit: 'none', claims: [], token_claims: [], wallets: [], compare: [] }
}

// Whether an amount too long for a floating-point number stands in the text, digit for digit, with any separators.
function writtenOut(d, text) {
  const want = units(...d), whole = /^\d+$|^\d{1,3}(?:([.,'’])\d{3})(?:\1\d{3})*$/, trim = s => units(BigInt(s.replace(/\D/g, '') || '0'), 0)
  return [text, text.replace(/(?<=\d)[ \u00a0\u202f_](?=\d{3}(?!\d))/g, '')].some(t => [...t.matchAll(/\d+(?:[.,'’]\d+)*|[.,]\d+/g)].some(([w]) => {
    const last = w.search(/[.,]\d*$/), left = w.slice(0, last)
    return (whole.test(w) && trim(w) === want) || (last >= 0 && !left.includes(w[last]) && (!left || whole.test(left)) && units(BigInt(left.replace(/\D/g, '') + w.slice(last + 1)), w.length - last - 1) === want)
  }))
}
function canon(c, about) {
  const unit = ['value', 'fee', 'gas_price'].includes(c.field) ? coinUnit(c.unit) : null, other = unit === 'coin' && c.unit && !Object.keys(NATIVE).some(k => ownCoin(c.unit, k)) ? plain(c.unit) : '', whole = unit === 'wei' || ['block', 'gas_used', 'confirmations', 'nonce'].includes(c.field)
  return JSON.stringify([about(c.tx_hash), c.field, c.field === 'confirmations' && c.op === 'is' ? 'at_least' : c.op, c.field === 'status' ? wanted(c.value) ?? c.value.toLowerCase() : /^0x[0-9a-f]{40}/i.test(c.value.trim()) ? c.value.trim().toLowerCase() : (whole ? figures(c.value, true)[0] : decimal(c.value))?.join('/') ?? c.value.toLowerCase(), unit, other])
}
export const tx = {
  effort: 'low',
  schema: S.obj({
    topic: S.one('transaction', 'other'), tx_hashes: S.list(S.text), chains: S.list(S.text),
    asks: S.list(S.one('status', 'from', 'to', 'block', 'value', 'gas_used', 'gas_price', 'fee', 'timestamp', 'contract_created', 'token_transfers', 'confirmations', 'nonce', 'tx_type', 'input_data', 'failure_reason', 'internal_transfers', 'dollar_value', 'other')), unit: S.one('none', 'ether', 'gwei', 'wei', 'dollar'),
    claims: S.list(S.obj({ tx_hash: S.maybeText, field: S.one(...Object.keys(LABEL)), op: S.one(...Object.keys(OPS)), value: S.text, unit: S.maybeText })),
    token_claims: S.list(S.obj({ tx_hash: S.maybeText, symbol: S.maybeText, amount: S.maybeText, from: S.maybeText, to: S.maybeText })),
    wallets: S.list(S.text),
    compare: S.list(S.obj({ field: S.one('time', 'block', 'value', 'fee', 'gas_used', 'status', 'from', 'to', 'chain'), relation: S.one('first_greater', 'first_less', 'same', 'different') }))
  }),
  guide: `Service: looks up blockchain transactions by hash and checks what the question states about them.
- topic: "transaction" if the question asks anything about one or more particular transactions, even if the hash is missing or malformed; "other" for anything else, such as prices, balances, advice or how blockchains work.
- tx_hashes: every transaction hash the question asks about, in the order given, exactly as written, malformed ones included. If it is given as a link, copy the whole link. An address (42 characters) belongs here only if the question calls it a transaction.
- chains: each network the question names, as written ("Ethereum", "matic", "Arbitrum One", "chain id 137", "Sepolia"). Empty if none is named. A coin symbol next to an amount, such as 5 ETH, does not name a network.
- asks: what the question wants to know. "failure_reason" for why it failed; "internal_transfers" for coins moved by contracts inside it; "dollar_value" for its worth in ordinary money; "timestamp" for when it happened, and also whenever the question ties the transaction to any time at all, in any language: a date, a time of day, a part of the day, a weekday, a month, a holiday, "yesterday"; "other" only for a request that none of the rest covers.
- unit: the unit the question wants amounts in, else "none".
- claims: each fact the question states, assumes or wants confirmed, one entry each. "Did it succeed?" is status is "success"; "did it fail?" and "why did it fail?" are status is "failed"; "was it mined?", "was it included in a block?" and "is it confirmed?" are status is "mined", which is also true of a transaction that failed. An open question with "what", "who", "when" or "did it succeed or fail" states nothing: leave claims empty. Field "value" is the native coin sent, "fee" the total cost; "contract_created" takes the address or "yes". op is "is" unless the wording says otherwise ("about", "more than"; for timestamp, "before" is less_than and "after" is more_than). value: the figure or address as written, without its unit; for status "success", "failed", "pending" or "mined"; for timestamp a UTC date or time as YYYY, YYYY-MM, YYYY-MM-DD or YYYY-MM-DDTHH:MM (a time that fits none of these, such as "at noon" or "in March", is no claim, only an entry in asks). unit: "ETH", "POL", "BNB", "gwei", "wei", "USD" or null. tx_hash: with more than one hash, the one it is about, else null. The network and the hash are not claims.
- token_claims: each token or NFT transfer (USDC, USDT, WETH and so on, not the native coin) the question states, with what it gives of symbol, amount, sender and recipient. Empty if it only asks which tokens moved. A wallet given in another place of the message ("my wallet is 0x…", "from: 0x…") still belongs in from or to if the message makes plain that it sent or received that token; else leave from and to null.
- wallets: every full address (0x and 40 characters) in the question, exactly as written, also those already used in a claim.
- compare: only with two hashes and a yes-or-no statement that sets the first against the second: "was A mined before B" is time first_less. "Did both succeed" is not a comparison but two status claims.`,
  check: (raw, q) => {
    const f = cut(raw), seen = askedIn(q); seen.timed ||= aboutTime(f); seen.mined ||= f.claims.some(c => c.field === 'status' && wanted(c.value) === 'mined')
    const h = [...f.tx_hashes, ...f.claims.map(c => c.tx_hash), ...f.token_claims.map(c => c.tx_hash)].find(x => x !== null && !inText(x, q)); if (h) return `"${h}" is not in the question`
    const said = { ethereum: /eth|mainnet|\bl1\b|\b1\b|erc/i, polygon: /polygon|matic|\bpol\b|137|0x89/i, arbitrum: /\barb|42161|0xa4b1/i, base: /base|8453|0x2105/i, optimism: /\bop|\b10\b|0xa\b/i, bnb: /bnb|bsc|binance|bep|\b56\b|0x38/i, sepolia: /sepolia|11155111|0xaa36a7/i }
    const c = f.chains.find(x => !(isCovered(chainOf(x)) ? said[chainOf(x)].test(q) : inText(x, q))); if (c) return `chain ${c} is not in the question`
    const { placed, loose } = walletsOf(f), known = new Set([...placed, ...loose]), left = [...new Set(q.match(/(?<![0-9a-z])0x[0-9a-f]{40}(?![0-9a-z])/gi))].find(w => !known.has(w.toLowerCase())); if (left) return `${left} was left out`
    const w = [...new Set(f.wallets)].find(x => !inText(x, q)); if (w) return `"${w}" is not in the question`
    // A figure must stand on its own: its digits inside a hash or an address do not count.
    const rest = q.replace(/(0x)?[0-9a-f]{40,}/gi, ' ')
    const absent = v => { const d = /^0x/i.test(v) ? null : decimal(v); return !d ? !inText(v, q) : String(d[0]).replace(/0+$/, '').length > 15 ? !writtenOut(d, rest) : !numberInText(Number(units(...d)), rest) && !rest.split(/[^\d.,]+/).includes(v) }
    const v = [...new Set([...f.claims.filter(c => c.field !== 'status' && c.field !== 'timestamp' && (c.field !== 'contract_created' || /^0x/i.test(c.value))).map(c => c.value), ...f.token_claims.flatMap(t => [t.symbol, t.amount, t.from, t.to].filter(Boolean))])].find(absent)
    if (v !== undefined) return `${v} is not in the question`
    note(raw, q); return null
  },
  // A reading that names one wallet without saying what it did counts as equal to one that calls it the recipient (or the sender, if there is a recipient), and one that leaves out "it succeeded" or "it was mined" as equal to one that has it: `run` states both from the chain and rests no yes or no on such a part. Opposite parts never count as equal.
  key: raw => {
    const f = noted(raw)
    if (f.topic === 'other') return '["other"]'
    if (!f.tx_hashes.length) return '["no hash"]'
    const { placed, loose } = walletsOf(f), money = u => u && !KNOWN.has(ticker(u)) && FIAT.test(u), claims = f.claims.filter(c => !went(c) && !(c.field === 'status' && c.op === 'is' && wanted(c.value) === 'mined') && !money(c.unit)), moves = f.token_claims.filter(t => !money(t.symbol)).map(t => ({ ...t }))
    if (loose.length === 1) {
      if (!moves.length) claims.push({ field: claims.some(c => c.field === 'to') ? 'from' : 'to', op: 'is', value: loose[0], unit: null, tx_hash: null })
      for (const t of moves) if (!t.to) t.to = loose[0]; else t.from ??= loose[0]
    }
    const about = h => f.tx_hashes.length > 1 && h ? clean(h) : null
    const rows = moves.map(t => JSON.stringify([about(t.tx_hash), t.symbol && (/^0x/i.test(t.symbol) ? t.symbol : ticker(t.symbol)), t.amount && (decimal(t.amount)?.join('/') ?? t.amount), t.from, t.to].map(v => v?.trim().toLowerCase() ?? null)))
    const key = JSON.stringify([f.tx_hashes.map(clean), chainsIn(f).sort(), claims.map(c => canon(c, about)).sort(), rows.sort(), [...placed, ...loose].sort(), f.tx_hashes.length > 1 ? f.compare.filter(c => c.field !== 'time').map(c => c.field + c.relation).sort() : []]), n = notes.get(raw)
    if (n) { n.key = key; if (loose.length === 1) n.seen.partless.set(key, loose[0]) }
    return key
  },
  run
}
