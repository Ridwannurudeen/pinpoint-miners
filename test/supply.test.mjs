import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { supply, direct, fields, parseToken, wholeOf, decodeString, BURN, figureInText, bitcoinIssuedSats, litecoinIssuedSats, canonicalChainWord, base58Decode, isSolanaAddress, clearCoinGeckoCache } from '../src/supply.mjs'
import { read } from '../src/reader.mjs'

// The JSON-RPC network is faked: every host answers from `world`. No request leaves the machine.
const realFetch = globalThis.fetch
const ZERO = BURN[0].address, DEAD = BURN[1].address.toLowerCase()
const ADDR = { ethUSDC: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', polyUSDC: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', arbARB: '0x912ce59144191c1204e64559fe8253a0e49e6548', baseUSDC: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', ethSHIB: '0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce', custom: '0x1111111111111111111111111111111111111111' }
const HOSTS = {
  ethereum: ['ethereum-rpc.publicnode.com', 'api.blockvectra.com'],
  polygon: ['polygon-bor-rpc.publicnode.com', 'api.blockvectra.com'],
  arbitrum: ['arbitrum-one-rpc.publicnode.com', 'api.blockvectra.com'],
  base: ['base-rpc.publicnode.com', 'api.blockvectra.com'],
  optimism: ['optimism-rpc.publicnode.com', 'api.blockvectra.com'],
  bnb: ['bsc-rpc.publicnode.com', 'api.blockvectra.com'],
  avalanche: ['avalanche-c-chain-rpc.publicnode.com', 'api.blockvectra.com'],
  hyperevm: ['hyperliquid-rpc.publicnode.com', 'api.blockvectra.com'],
  linea: ['linea-rpc.publicnode.com'], scroll: ['scroll-rpc.publicnode.com'], mantle: ['mantle-rpc.publicnode.com'],
  gnosis: ['gnosis-rpc.publicnode.com'], celo: ['celo-rpc.publicnode.com'], sonic: ['sonic-rpc.publicnode.com'],
  berachain: ['berachain-rpc.publicnode.com'], unichain: ['unichain-rpc.publicnode.com'], cronos: ['cronos-evm.publicnode.com']
}
const BV_CHAIN = { eth_mainnet: 'ethereum', polygon_mainnet: 'polygon', arb_mainnet: 'arbitrum', base_mainnet: 'base', op_mainnet: 'optimism', bsc_mainnet: 'bnb', avax_mainnet: 'avalanche', hyperevm_mainnet: 'hyperevm' }
const ARCHIVE = {
  ethereum: ['mainnet.rpc.sentio.xyz', 'ethereum-public.nodies.app'],
  polygon: ['matic.rpc.sentio.xyz', 'polygon.drpc.org'],
  arbitrum: ['arbitrum-one.rpc.sentio.xyz', 'arbitrum-one-public.nodies.app'],
  base: ['base.rpc.sentio.xyz', 'base-public.nodies.app']
}
const ARCHIVE_CHAIN = Object.fromEntries(Object.entries(ARCHIVE).flatMap(([c, hosts]) => hosts.map(h => [h, c])))
const PN_CHAIN = Object.fromEntries(Object.entries(HOSTS).flatMap(([c, hs]) => hs.filter(h => h.endsWith('publicnode.com')).map(h => [h, c])))
const chainOfUrl = u => u.host === 'api.blockvectra.com' ? BV_CHAIN[u.pathname.split('/')[2]]
  : ARCHIVE_CHAIN[u.host] ?? PN_CHAIN[u.host] ?? 'ethereum'
const encUint = n => '0x' + BigInt(n).toString(16).padStart(64, '0')
const encString = s => { const b = Buffer.from(s, 'utf8'); return '0x' + (32).toString(16).padStart(64, '0') + b.length.toString(16).padStart(64, '0') + (b.toString('hex') + '0'.repeat(64)).slice(0, Math.ceil(b.length / 32) * 64) }
const contract = (decimals, total, balances = {}, symbol = 'TOK', name = 'Token') => ({ decimals, total, balances, symbol, name })
let world, calls, btc
const WBTC = { address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', symbol: 'WBTC', name: 'Wrapped BTC' }
const BUSD = { address: '0x4Fabb145d64652a948d72533023f6E7A623C7C53', symbol: 'BUSD', name: 'BUSD' }
const POL = { address: '0x455e53CBB86018Ac2B8092FdCd39d8444aFFC3F6', symbol: 'POL', name: 'Polygon Ecosystem Token' }
const OP = '0x4200000000000000000000000000000000000042', OPUSDC = '0x0b2c639c533813f4aa9d7837caf62653d097ff85', CAKE = '0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82', JOE = '0x6e84a6216ea6dacc71ee8e6b0a5b7322eebc0fdd', AVAXUSDC = '0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e', LINEAUSDC = '0x176211869ca2b568f2a7d4ee941e073a821ee1ff', HYPEUSDC = '0xb88339cb7199b77e23db6e890353e22632ba630f'
const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', SOL_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', UNKNOWN_MINT = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
const seed = () => {
  world = {
    tip: { ethereum: 1000, polygon: 500, arbitrum: 800, base: 1200, optimism: 161465050, bnb: 142134938, avalanche: 104356005, hyperevm: 55175500, linea: 33027026 },
    times: { ethereum: { 1000: Date.UTC(2026, 11, 28, 12, 0, 0), 999: Date.UTC(2026, 11, 28, 11, 59, 48) }, polygon: { 500: Date.UTC(2026, 11, 28, 11, 50, 0) }, arbitrum: { 800: Date.UTC(2026, 11, 28, 11, 55, 0) }, base: { 1200: Date.UTC(2026, 11, 28, 12, 5, 0) }, optimism: { 161465050: Date.UTC(2026, 11, 29, 7, 21, 17) }, bnb: { 142134938: Date.UTC(2026, 11, 29, 7, 21, 18) }, avalanche: { 104356005: Date.UTC(2026, 11, 29, 7, 21, 16) }, hyperevm: { 55175500: Date.UTC(2026, 11, 29, 7, 0, 0) }, linea: { 33027026: Date.UTC(2026, 11, 29, 6, 0, 0) } },
    contracts: {
      ethereum: {
        [ADDR.ethUSDC]: contract(6, 1000000000000n, { [ZERO]: 5000000n, [DEAD]: 2500000n }, 'USDC', 'USD Coin'),
        [ADDR.custom]: contract(8, 123456789000n, { [ZERO]: 0n, [DEAD]: 0n }, 'MYT', 'My Token'),
        [ADDR.ethSHIB]: contract(18, 999982323572764769462646730144193n, { [ZERO]: 0n, [DEAD]: 0n }, 'SHIB', 'SHIBA INU'),
        [WBTC.address.toLowerCase()]: contract(8, 11748462297102n, { [ZERO]: 0n, [DEAD]: 0n }, 'WBTC', 'Wrapped BTC'),
        [BUSD.address.toLowerCase()]: contract(18, 1000000000000000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'BUSD', 'BUSD'),
        [POL.address.toLowerCase()]: contract(18, 10500000000000000000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'POL', 'Polygon Ecosystem Token')
      },
      polygon: {
        [ADDR.polyUSDC]: contract(6, 539541771768031n, { [ZERO]: 0n, [DEAD]: 1335860920n }, 'USDC', 'USD Coin'),
        '0xc2132d05d31c914a87c6611c10748aeb04b58e8f': contract(6, 35000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDT', 'Tether USD')
      },
      arbitrum: { [ADDR.arbARB]: contract(18, 9999998977609578648733710083n, { [ZERO]: 0n, [DEAD]: 1539906560095445389672n }, 'ARB', 'Arbitrum') },
      base: { [ADDR.baseUSDC]: contract(6, 4218034180167103n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDC', 'USD Coin') },
      optimism: {
        [OP]: contract(18, 4294963292246144240232076761n, { [ZERO]: 0n, [DEAD]: 19919059693513013n }, 'OP', 'Optimism'),
        [OPUSDC]: contract(6, 140907387504289n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDC', 'USD Coin')
      },
      bnb: { [CAKE]: contract(18, 6215555219751051201610995531n, { [ZERO]: 0n, [DEAD]: 5882026393010724000000000000n }, 'Cake', 'PancakeSwap Token') },
      avalanche: {
        [JOE]: contract(18, 499792736058898601042895394n, { [ZERO]: 0n, [DEAD]: 84818028249902210n }, 'JOE', 'JoeToken'),
        [AVAXUSDC]: contract(6, 222095574070730n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDC', 'USD Coin')
      },
      hyperevm: { [HYPEUSDC]: contract(6, 5505679192782973n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDC', 'USDC') },
      linea: { [LINEAUSDC]: contract(6, 18654685408382n, { [ZERO]: 0n, [DEAD]: 0n }, 'USDC', 'USDC') }
    },
    spl: {
      [JUP_MINT]: { supply: '6861485260888694', decimals: 6, slot: 487310342 },
      [SOL_USDC_MINT]: { supply: '7979475724842941', decimals: 6, slot: 487310342 },
      'So11111111111111111111111111111111111111112': { supply: '0', decimals: 9, slot: 487310342 }
    },
    splBusy: false, splDisagree: false,
    disabled: new Set(), enabledHosts: null, disagreeHost: null,
    native: {
      dogechain: { down: false, height: 6518000, supply: '157352502857.98806070' },
      gecko: { down: false, rateLimit: false, list: [], listDown: false, searchDown: false, listCalls: 0, listDelay: 0, totals: {
        dogecoin: { symbol: 'doge', name: 'Dogecoin', total: 157351822857.98807 }, binancecoin: { symbol: 'bnb', name: 'BNB', total: 131507722.28 },
        ethereum: { symbol: 'eth', name: 'Ethereum', total: 122374665.71823 }, litecoin: { symbol: 'ltc', name: 'Litecoin', total: 77986113.26939945 },
        solana: { symbol: 'sol', name: 'Solana', total: 640037877.6461108 }, ripple: { symbol: 'xrp', name: 'XRP', total: 99985531706 },
        cardano: { symbol: 'ada', name: 'Cardano', total: 45000000000 }
      } },
      ltc: { down: false, litecoinspace: 3238107, blockchair: 3238107 },
      solana: { down: false, slot: 487208036, total: '640037850295603115', circulating: '596746236430500153', nonCirculating: '43291613865102962' },
      xrp: { down: false, ledgers: [{ host: 'xrplcluster.com', drops: '99985531706612345', seq: 109307180, time: '2026-12-29T01:12:32Z' }, { host: 'honeycluster.io', drops: '99985531706612345', seq: 109307181, time: '2026-12-29T01:12:40Z' }] },
      koios: { down: false, epoch: 676, supply: '39076669956718863', reserves: '5923330043281137', circulation: '36866339404297319' }
    }
  }
  btc = { down: false, heights: { publicnode: 982048, blockvectra: 982049 }, calls: 0 }
}
beforeEach(() => { calls = []; clearCoinGeckoCache(); seed() })
after(() => { globalThis.fetch = realFetch })
globalThis.fetch = async (url, init) => {
  const u = new URL(url), chain = chainOfUrl(u), host = u.host
  if (u.host === 'bitcoin-rpc.publicnode.com' || (u.host === 'api.blockvectra.com' && u.pathname.startsWith('/v1/bitcoin_mainnet/'))) {
    btc.calls++
    const height = btc.heights[u.host === 'bitcoin-rpc.publicnode.com' ? 'publicnode' : 'blockvectra']
    if (btc.down || height == null) return new Response('busy', { status: 503 })
    const { id, method } = JSON.parse(init.body)
    if (method === 'getblockchaininfo') return Response.json({ jsonrpc: '2.0', id, result: { blocks: height, bestblockhash: 'ab'.repeat(32) } })
    if (method === 'getblockheader') return Response.json({ jsonrpc: '2.0', id, result: { height, time: Date.UTC(2026, 11, 28, 11, 40, 0) / 1000 } })
    return new Response('', { status: 500 })
  }
  const n = world.native
  if (u.host === 'dogechain.com') {
    if (n.dogechain.down) return new Response('busy', { status: 503 })
    if (u.pathname === '/api/v3/supply') return Response.json({ data: { height: n.dogechain.height, supply: n.dogechain.supply, per_block: '10000.00000000', per_year: '5259600000.00000000' }, status: 'success' })
    return new Response('not found', { status: 404 })
  }
  if (u.host === 'api.coingecko.com') {
    if (n.gecko.down) return new Response('busy', { status: 503 })
    if (n.gecko.rateLimit) return Response.json({ error: 'rate limited' }, { status: 429 })
    if (u.pathname === '/api/v3/coins/list') {
      n.gecko.listCalls++
      if (n.gecko.listDelay) await new Promise(r => setTimeout(r, n.gecko.listDelay))
      if (n.gecko.listDown) return Response.json({ error: 'rate limited' }, { status: 429 })
      return Response.json(n.gecko.list)
    }
    if (u.pathname === '/api/v3/search') {
      if (n.gecko.searchDown) return Response.json({ error: 'rate limited' }, { status: 429 })
      const q = (u.searchParams.get('query') ?? '').toLowerCase()
      return Response.json({ coins: (n.gecko.list ?? []).filter(c => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).map(c => ({ id: c.id, symbol: c.symbol, name: c.name, market_cap_rank: c.rank ?? null })) })
    }
    const id = u.pathname.split('/')[4], t = n.gecko.totals[id]
    if (!t) return new Response('not found', { status: 404 })
    return Response.json({ id, symbol: t.symbol, name: t.name, market_data: { total_supply: t.total, circulating_supply: t.total, last_updated: '2026-12-29T01:12:53Z' } })
  }
  if (u.host === 'litecoinspace.org') {
    if (n.ltc.down) return new Response('busy', { status: 503 })
    if (u.pathname === '/api/blocks/tip/height') return new Response(String(n.ltc.litecoinspace))
  }
  if (u.host === 'api.blockchair.com') {
    if (n.ltc.down) return new Response('busy', { status: 503 })
    if (u.pathname === '/litecoin/blocks') return Response.json({ data: [{ id: n.ltc.blockchair, time: '2026-12-29 01:05:31' }] })
  }
  const solHost = u.host === 'solana-rpc.publicnode.com' ? 'publicnode' : u.host === 'api.mainnet-beta.solana.com' ? 'mainnet' : (u.host === 'api.blockvectra.com' && u.pathname === '/v1/solana_mainnet/public') ? 'blockvectra' : null
  if (solHost) {
    if (n.solana.down || world.solDisabled?.has(solHost)) return new Response('busy', { status: 503 })
    const body = JSON.parse(init.body)
    if (body.method === 'getSupply') return new Response(`{"jsonrpc":"2.0","result":{"context":{"apiVersion":"4.5.1","slot":${n.solana.slot}},"value":{"circulating":${n.solana.circulating},"nonCirculating":${n.solana.nonCirculating},"total":${n.solana.total}}},"id":1}`)
    if (solHost === 'blockvectra' && world.splBusy) return Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32005, message: 'public_pool_busy' } })
    if (body.method === 'getAccountInfo') {
      const m = world.spl[body.params[0]]
      if (!m) return Response.json({ jsonrpc: '2.0', id: 1, result: { context: { slot: 487310350 }, value: null } })
      const supply = world.splDisagree && solHost === 'blockvectra' ? (BigInt(m.supply) + 1n).toString() : m.supply
      return Response.json({ jsonrpc: '2.0', id: 1, result: { context: { slot: m.slot ?? 487310350 }, value: { data: { parsed: { info: { decimals: m.decimals, supply, isInitialized: true }, type: 'mint' }, program: 'spl-token' }, executable: false, lamports: 74, owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', rentEpoch: 0, space: 82 } } })
    }
    if (body.method === 'getTokenSupply') {
      const m = world.spl[body.params[0]]
      if (!m) return Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'Invalid param' } })
      return Response.json({ jsonrpc: '2.0', id: 1, result: { context: { slot: m.slot ?? 487310350 }, value: { amount: m.supply, decimals: m.decimals } } })
    }
    return new Response('bad solana request', { status: 500 })
  }
  if (u.host === 'xrplcluster.com' || u.host === 'honeycluster.io') {
    if (n.xrp.down) return new Response('busy', { status: 503 })
    const ledger = n.xrp.ledgers.find(l => l.host === u.host)
    if (!ledger) return new Response('busy', { status: 503 })
    return Response.json({ result: { status: 'success', ledger: { total_coins: ledger.drops, ledger_index: String(ledger.seq), close_time_iso: ledger.time } } })
  }
  if (u.host === 'api.koios.rest') {
    if (n.koios.down) return new Response('busy', { status: 503 })
    if (u.pathname === '/api/v1/totals') return Response.json([{ epoch_no: n.koios.epoch, supply: n.koios.supply, reserves: n.koios.reserves, circulation: n.koios.circulation }])
  }
  if (!init?.body) throw new Error(`unexpected GET ${url}`)
  if (world.disabled.has(host) || world.enabledHosts && !world.enabledHosts.has(host)) return new Response('busy', { status: 503 })
  const { method, params } = JSON.parse(init.body)
  calls.push(`${chain}:${method}:${params?.[0]?.data ?? ''}`)
  if (world.unreachableHost === host) throw new TypeError('fetch failed')
  if (method === 'eth_blockNumber') return Response.json({ jsonrpc: '2.0', id: 1, result: '0x' + world.tip[chain].toString(16) })
  if (method === 'eth_getCode') { const c = world.contracts[chain]?.[String(params[0]).toLowerCase()]; return Response.json({ jsonrpc: '2.0', id: 1, result: c && !c.noCode ? '0x6001' : '0x' }) }
  if (method === 'eth_getBlockByNumber') { const n = parseInt(params[0], 16), t = world.times[chain]?.[n] ?? Date.UTC(2026, 11, 28, 0, 0, 0); return Response.json({ jsonrpc: '2.0', id: 1, result: { number: params[0], timestamp: '0x' + Math.floor(t / 1000).toString(16) } }) }
  if (method === 'eth_call') {
    const { to, data } = params[0], c = world.contracts[chain]?.[String(to).toLowerCase()]
    if (!c) return Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'execution reverted' } })
    if (world.disagreeHost === host && data === '0x18160ddd') return Response.json({ jsonrpc: '2.0', id: 1, result: encUint(c.total + 1n) })
    if (data === '0x18160ddd') return Response.json({ jsonrpc: '2.0', id: 1, result: typeof c.total === 'string' ? c.total : encUint(c.total) })
    if (data === '0x313ce567') return Response.json({ jsonrpc: '2.0', id: 1, result: typeof c.decimals === 'string' ? c.decimals : encUint(c.decimals) })
    if (data === '0x95d89b41') return Response.json({ jsonrpc: '2.0', id: 1, result: c.symbol == null ? '0x' : encString(c.symbol) })
    if (data === '0x06fdde03') return Response.json({ jsonrpc: '2.0', id: 1, result: c.name == null ? '0x' : encString(c.name) })
    if (data.startsWith('0x70a08231')) { const who = '0x' + data.slice(-40).toLowerCase(); return Response.json({ jsonrpc: '2.0', id: 1, result: encUint(c.balances?.[who] ?? 0n) }) }
  }
  return new Response('', { status: 500 })
}
const ask = async body => {
  const r = await supply.run(direct(body))
  return r.status === 'answered' ? r : { total_supply: null, ...r }
}

test('a documented symbol reads its fixed contract at one pinned block; burns and totals carry the same digits', async () => {
  const r = await ask({ token: 'USDC' })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.total_supply, r.symbol, r.name, r.decimals, r.chain, r.contract, r.block, r.confirmed_by], [1000000, 'USDC', 'USD Coin', 6, 'ethereum', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 1000, 2])
  assert.equal(r.block_time, '2026-12-28T12:00:00.000Z')
  assert.deepEqual(r.burn_balances, [{ address: ZERO, balance: 5, raw: '5000000' }, { address: BURN[1].address, balance: 2.5, raw: '2500000' }])
  assert.deepEqual([r.burned_total, r.burned_share_percent, r.total_supply_raw], [7.5, 0.00075, '1000000000000'])
  assert.match(r.answer, /^1000000 USDC is the total supply of USD Coin \(USDC\), contract 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48 on ethereum, read by totalSupply\(\) at block 1000 \(2026-12-28T12:00:00\.000Z\), scaled by its 6 decimals\. Burn addresses hold 7\.5 USDC \(0x0000000000000000000000000000000000000000: 5; 0x000000000000000000000000000000000000dEaD: 2\.5\), 0\.00075 percent of the total supply\. USDC is also documented on polygon and arbitrum and base and optimism and bnb and avalanche and hyperevm and linea and scroll and mantle and gnosis and celo and unichain and cronos and solana; the ethereum contract was read\./)
  assert.equal(String(r.total_supply), '1000000'); assert.doesNotMatch(r.answer, /\$|1,000,000/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'total_supply')
  assert.ok(fields.every(f => f in r))
  assert.match(r.source, /totalSupply\(\) via .+ at ethereum block 1000/)
  assert.ok(!('circulating_supply' in r))
})
test('a chain named beside the symbol or in the chain field picks that chain contract', async () => {
  const a = await ask({ token: 'USDC on Polygon' })
  assert.deepEqual([a.chain, a.contract, a.block, a.total_supply, a.burned_total], ['polygon', '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 500, 539541771.768031, 1335.86092])
  assert.match(a.answer, /Burn addresses hold 1335\.86092 USDC \(0x0000000000000000000000000000000000000000: 0; 0x000000000000000000000000000000000000dEaD: 1335\.86092\), 0\.000247 percent of the total supply\./)
  assert.doesNotMatch(a.answer, /also documented/)
  const b = await ask({ token: 'USDC', chain: 'Polygon PoS' })
  assert.deepEqual([b.chain, b.block, b.total_supply], ['polygon', 500, 539541771.768031])
  const c = await ask({ token: 'ARB' })
  assert.deepEqual([c.chain, c.contract, c.total_supply, c.symbol], ['arbitrum', '0x912CE59144191C1204E64559FE8253a0e49E6548', 9999998977.60958, 'ARB'])
  // A ticker absent from that chain's fixed list is resolved through CoinGecko and confirmed by on-chain symbol().
  world.native.gecko.list = [{ id: 'tether', symbol: 'usdt', name: 'Tether', rank: 3, platforms: { 'polygon-pos': '0xC2132D05D31c914a87C6611C10748AEb04B58e8F' } }]
  const usdt = await ask({ token: 'USDT on Polygon' })
  assert.equal(usdt.status, 'answered', usdt.answer)
  assert.deepEqual([usdt.chain, usdt.contract, usdt.symbol, usdt.decimals, usdt.total_supply], ['polygon', '0xC2132D05D31c914a87C6611C10748AEb04B58e8F', 'USDT', 6, 35000000])
  assert.match(usdt.answer, /"USDT" is not in the built-in list: CoinGecko's public API lists it as Tether \(usdt\) at contract 0xC2132D05D31c914a87C6611C10748AEb04B58e8F on Polygon PoS, and the contract's on-chain symbol\(\) returned "USDT", confirming the ticker\./)
  assert.match(usdt.source, /ticker resolved via CoinGecko \/coins\/list and confirmed by the contract's on-chain symbol\(\)/)
})
test('a contract address is read directly, documented or not; a documented address on the wrong chain is refused', async () => {
  const custom = await ask({ token: '0x1111111111111111111111111111111111111111' })
  assert.equal(custom.status, 'answered')
  assert.deepEqual([custom.chain, custom.symbol, custom.name, custom.decimals, custom.total_supply, custom.burned_total], ['ethereum', 'MYT', 'My Token', 8, 1234.56789, 0])
  assert.match(custom.answer, /^1234\.56789 MYT is the total supply of My Token \(MYT\), contract 0x1111111111111111111111111111111111111111 on ethereum/)
  assert.match(custom.answer, /Neither burn address holds any MYT: 0x0000000000000000000000000000000000000000 has 0, 0x000000000000000000000000000000000000dEaD has 0\./)
  const arb = await ask({ token: '0x912CE59144191C1204E64559FE8253a0e49E6548', chain: 'arbitrum' })
  assert.deepEqual([arb.status, arb.symbol, arb.chain], ['answered', 'ARB', 'arbitrum'])
  const wrong = await ask({ token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', chain: 'polygon' })
  assert.equal(wrong.status, 'cannot_determine'); assert.match(wrong.answer, /No contract code exists at 0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48 on polygon at block 500/)
  const noCode = await ask({ token: '0x2222222222222222222222222222222222222222', chain: 'ethereum' })
  assert.equal(noCode.status, 'cannot_determine'); assert.match(noCode.answer, /No contract code exists at 0x2222222222222222222222222222222222222222 on ethereum at block 1000/); assert.equal(noCode.total_supply, null)
})
test('a stated block is used as written; a future block does not exist; a chain not covered is named', async () => {
  const r = await ask({ token: 'USDC', block: '999' })
  assert.deepEqual([r.status, r.block, r.block_time], ['answered', 999, '2026-12-28T11:59:48.000Z'])
  assert.ok(calls.some(c => c === 'ethereum:eth_call:0x18160ddd')); assert.ok(calls.every(c => !c.includes('undefined')))
  const hex = await ask({ token: 'USDC', block: '0x3e7' })
  assert.equal(hex.block, 999)
  const future = await ask({ token: 'USDC', block: '1001' })
  assert.equal(future.status, 'cannot_determine'); assert.match(future.answer, /Block 1001 does not exist yet on ethereum; the latest is 1000/); assert.equal(future.total_supply, null)
  for (const block of ['-5', 'abc', '12.5']) {
    const bad = await ask({ token: 'USDC', block })
    assert.equal(bad.status, 'invalid_input', block); assert.match(bad.answer, /not a block number/)
  }
  const fantom = await ask({ token: 'USDC', chain: 'fantom' })
  assert.equal(fantom.status, 'cannot_determine'); assert.match(fantom.answer, /fantom is not covered for token contracts\. Token contracts covered: ERC-20 on ethereum, polygon, arbitrum, base, optimism, bnb, avalanche, hyperevm, linea, scroll, mantle, gnosis, celo, sonic, berachain, unichain, cronos, and SPL tokens on Solana\. Native coins covered: BTC, LTC, DOGE, SOL, XRP, BNB, ADA, ETH, BCH, TRX, XLM, DOT, AVAX, ATOM, ETC, XMR, NEAR\./)
  const conflict = await ask({ token: 'USDC on Polygon', chain: 'ethereum' })
  assert.equal(conflict.status, 'invalid_input'); assert.match(conflict.answer, /names the chain polygon but the chain field says ethereum/)
})
test('unknown symbols, missing tokens and other topics are refused with what is listed', async () => {
  const before = calls.length
  const foo = await ask({ token: 'FOO' })
  assert.equal(foo.status, 'cannot_determine'); assert.match(foo.answer, /"FOO" is not in this service's fixed list of documented token contracts \(1INCH, AAVE/s); assert.equal(calls.length, before); assert.equal(foo.total_supply, null)
  const empty = await supply.run({ topic: 'supply', token: '', chain: null, block: null, circulating: false, claim: null })
  assert.equal(empty.status, 'cannot_determine'); assert.deepEqual(empty.missing, ['the token symbol or contract address, and its chain'])
  const other = await supply.run({ topic: 'other', token: 'USDC', chain: null, block: null, circulating: false, claim: null })
  assert.equal(other.status, 'invalid_input'); assert.match(other.answer, /the question is about something else/)
  const onlyPunctuation = await ask({ token: '!!!' })
  assert.equal(onlyPunctuation.status, 'cannot_determine'); assert.match(onlyPunctuation.answer, /No token symbol or contract address was found/)
})
test('circulating supply is said to be unknowable, while the total supply is still given', async () => {
  const r = await supply.run({ topic: 'supply', token: 'USDC', chain: null, block: null, circulating: true, claim: { figure: 1000000, compare: 'equal' } })
  assert.equal(r.status, 'answered'); assert.equal(r.total_supply, 1000000)
  assert.match(r.answer, /^Circulating supply cannot be determined from the chain alone: it depends on which addresses a project counts as locked, vested, held by its treasury or team, or bridged, and none of that is written on-chain\. The on-chain total supply of USD Coin \(USDC\) at block 1000 of ethereum is 1000000 USDC/)
  assert.match(r.answer, /A stated circulating figure is not checked against the total supply\./)
  assert.ok(!('circulating_supply' in r))
})
test('a stated figure gets a yes or a no against the whole-token total', async () => {
  const yes = await supply.run({ topic: 'supply', token: 'USDC', chain: null, block: null, circulating: false, claim: { figure: 1000000, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 1000000 is right to within 0\.5%: 1000000 USDC is the total supply/)
  const no = await supply.run({ topic: 'supply', token: 'USDC', chain: null, block: null, circulating: false, claim: { figure: 2000000, compare: 'equal' } })
  assert.match(no.answer, /^No, 2000000 is 100% too high: 1000000 USDC is the total supply/)
})
test('a contract that does not answer, an impossible decimals value, and a provider failure are never figures', async () => {
  world.contracts.ethereum[ADDR.ethUSDC].total = '0x'
  const noTotal = await ask({ token: 'USDC' })
  assert.equal(noTotal.status, 'cannot_determine'); assert.match(noTotal.answer, /did not return a totalSupply\(\) value at block 1000/); assert.equal(noTotal.total_supply, null)
  seed(); world.contracts.ethereum[ADDR.ethUSDC].decimals = '0x'
  const noDec = await ask({ token: 'USDC' })
  assert.equal(noDec.status, 'cannot_determine'); assert.match(noDec.answer, /did not return decimals\(\) at block 1000/)
  seed(); world.contracts.ethereum[ADDR.ethUSDC].decimals = 300
  const huge = await ask({ token: 'USDC' })
  assert.equal(huge.status, 'cannot_determine'); assert.match(huge.answer, /impossible decimals\(\) value \(300\)/)
  seed(); world.disabled = new Set([...HOSTS.ethereum, ...ARCHIVE.ethereum])
  const down = await ask({ token: 'USDC' })
  assert.equal(down.status, 'cannot_determine'); assert.match(down.answer, /data source could not be read just now \(/); assert.equal(down.total_supply, null)
  // Two providers that disagree on the total stop the answer.
  seed(); world.enabledHosts = new Set(['ethereum-rpc.publicnode.com', 'api.blockvectra.com']); world.disagreeHost = 'api.blockvectra.com'
  const split = await ask({ token: 'USDC' })
  assert.equal(split.status, 'cannot_determine'); assert.match(split.answer, /disagree/); assert.equal(split.total_supply, null)
})
test('one provider may answer alone, and the count of confirming providers says so', async () => {
  world.enabledHosts = new Set(['ethereum-rpc.publicnode.com'])
  const r = await ask({ token: 'USDC' })
  assert.equal(r.status, 'answered'); assert.equal(r.confirmed_by, 1); assert.match(r.source, /totalSupply\(\) via ethereum-rpc\.publicnode\.com at ethereum block 1000/)
})
test('a stated block is answered by the archive fallback providers when both allowing providers cannot serve it', async () => {
  world.disabled = new Set(['ethereum-rpc.publicnode.com', 'api.blockvectra.com'])
  const r = await ask({ token: 'USDC', block: '999' })
  assert.equal(r.status, 'answered', r.answer)
  assert.equal(r.confirmed_by, 2)
  assert.match(r.source, /totalSupply\(\) via (mainnet\.rpc\.sentio\.xyz|ethereum-public\.nodies\.app) and (mainnet\.rpc\.sentio\.xyz|ethereum-public\.nodies\.app) at ethereum block 999/)
})
test('amounts, ABI strings, token parsing, and the fields sent directly', async () => {
  assert.equal(wholeOf(1000000n, 6), 1); assert.equal(wholeOf(1234567n, 6), 1.234567); assert.equal(wholeOf(42n, 0), 42); assert.equal(wholeOf(1230000000000000000000n, 18), 1230)
  assert.equal(decodeString(encString('USD Coin')), 'USD Coin')
  assert.equal(decodeString('0x' + Buffer.from('Tether USD').toString('hex').padEnd(64, '0')), 'Tether USD')
  assert.equal(decodeString('0x'), null); assert.equal(decodeString('nonsense'), null)
  assert.deepEqual(parseToken('USDC on Polygon', null), { address: null, symbol: 'USDC', chain: 'polygon' })
  assert.deepEqual(parseToken('USDC (arbitrum)', null), { address: null, symbol: 'USDC', chain: 'arbitrum' })
  assert.deepEqual(parseToken('0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'ethereum'), { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', symbol: null, chain: 'ethereum' })
  assert.deepEqual(parseToken('ARB', null), { address: null, symbol: 'ARB', chain: null })
  assert.deepEqual(parseToken('USDC', null), { address: null, symbol: 'USDC', chain: null })
  assert.equal(parseToken('USDC on Polygon', 'ethereum').fault.status, 'invalid_input')
  assert.equal(direct({}), null); assert.equal(direct({ token: '  ' }), null)
  assert.deepEqual(direct({ token: 'USDC' }), { topic: 'supply', token: 'USDC', chain: null, block: null, circulating: false, claim: null, note: '' })
  const q = direct({ token: 'USDC', query: 'What is the total supply of USDC?' })
  assert.match(q.note, /Only the token field was used/)
  const name = await ask({ token: 'USD Coin' })
  assert.deepEqual([name.status, name.symbol, name.total_supply], ['answered', 'USDC', 1000000])
})
test('names with a ticker in brackets and Base contracts resolve to the documented contract', async () => {
  const shib = await ask({ token: 'Shiba Inu (SHIB) on Ethereum' })
  assert.equal(shib.status, 'answered')
  assert.deepEqual([shib.symbol, shib.name, shib.decimals, shib.chain, shib.contract, shib.total_supply, shib.block], ['SHIB', 'SHIBA INU', 18, 'ethereum', '0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE', 999982323572764.8, 1000])
  assert.match(shib.answer, /^999982323572764\.8 SHIB is the total supply of SHIBA INU \(SHIB\)/)
  for (const token of ['SHIB', 'Shiba Inu', 'SHIB (Shiba Inu)', 'SHIBA INU SHIB']) {
    const r = await ask({ token })
    assert.deepEqual([r.status, r.symbol, r.contract], ['answered', 'SHIB', '0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE'], token)
  }
  const base = await ask({ token: 'USDC on Base' })
  assert.equal(base.status, 'answered')
  assert.deepEqual([base.chain, base.contract, base.block, base.total_supply, base.decimals], ['base', '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 1200, 4218034180.167103, 6])
  assert.match(base.answer, /^4218034180\.167103 USDC is the total supply of USD Coin \(USDC\), contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 on base/)
  assert.ok(HOSTS.base.includes('base-rpc.publicnode.com')); assert.ok(HOSTS.base.includes('api.blockvectra.com')); assert.ok(!HOSTS.base.includes('mainnet.base.org'))
  assert.deepEqual(parseToken('Shiba Inu (SHIB)', null), { address: null, symbol: 'SHIB', chain: null })
  assert.deepEqual(parseToken('USDC (USD Coin) on Base', null), { address: null, symbol: 'USDC', chain: 'base' })
})
test('Bitcoin issued supply comes from block height and the subsidy schedule, with claims answered Yes or No first', async () => {
  const expected = bitcoinIssuedSats(982049)
  assert.equal(expected, 2013140625000000n)
  const r = await supply.run({ topic: 'supply', token: 'Bitcoin', chain: null, block: null, circulating: false, claim: { figure: 20000000, compare: 'above' } })
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.symbol, r.name, r.decimals, r.chain, r.contract, r.block, r.total_supply, r.total_supply_raw, r.confirmed_by, r.burn_balances], ['BTC', 'Bitcoin', 8, 'bitcoin', null, 982049, 20131406.25, '2013140625000000', 2, []])
  assert.match(r.answer, /^Yes, it is above 20000000: 20131406\.25 BTC is Bitcoin's issued supply at block height 982049/)
  assert.match(r.answer, /block subsidy schedule \(50 BTC per block, halving every 210,000 blocks\)/)
  assert.match(r.answer, /assumes every block subsidy was claimed/)
  assert.match(r.source, /bitcoin-rpc\.publicnode\.com and api\.blockvectra\.com/)
  const btcReply = await ask({ token: 'BTC' })
  assert.deepEqual([btcReply.status, btcReply.chain, btcReply.total_supply], ['answered', 'bitcoin', 20131406.25])
  const no = await supply.run({ topic: 'supply', token: 'Bitcoin', chain: null, block: null, circulating: false, claim: { figure: 21000000, compare: 'equal' } })
  assert.match(no.answer, /^No, 21000000 is 4\.3% too high: 20131406\.25 BTC/)
  // Only one height source is enough, and the reply says so.
  btc.heights = { publicnode: 982048, blockvectra: null }
  const one = await ask({ token: 'Bitcoin' })
  assert.deepEqual([one.status, one.confirmed_by, one.block], ['answered', 1, 982048])
  btc.down = true
  const down = await ask({ token: 'Bitcoin' })
  assert.equal(down.status, 'cannot_determine'); assert.match(down.answer, /data source could not be read just now/)
})
test('S7: a token name holding a chain word is not read as the chain when a chain is also named', async () => {
  assert.deepEqual(parseToken('Wrapped Bitcoin (WBTC)', 'ethereum'), { address: null, symbol: 'WBTC', chain: 'ethereum' })
  assert.deepEqual(parseToken('Wrapped Bitcoin', 'ethereum'), { address: null, symbol: 'WRAPPED BITCOIN', chain: 'ethereum' })
  assert.deepEqual(parseToken('Binance USD', 'ethereum'), { address: null, symbol: 'BINANCE USD', chain: 'ethereum' })
  assert.deepEqual(parseToken('Polygon', 'ethereum'), { address: null, symbol: 'POLYGON', chain: 'ethereum' })
  assert.deepEqual(parseToken('Polygon (MATIC)', 'ethereum'), { address: null, symbol: 'MATIC', chain: 'ethereum' })
  assert.deepEqual(parseToken('Wrapped Bitcoin (WBTC) on Ethereum', null), { address: null, symbol: 'WBTC', chain: 'ethereum' })
  const wbtc = await supply.run({ topic: 'supply', token: 'Wrapped Bitcoin (WBTC) on Ethereum', chain: null, block: null, circulating: false, claim: { figure: 500000, compare: 'equal' } })
  assert.equal(wbtc.status, 'answered', wbtc.answer)
  assert.deepEqual([wbtc.symbol, wbtc.name, wbtc.decimals, wbtc.chain, wbtc.contract, wbtc.total_supply, wbtc.total_supply_raw], ['WBTC', 'Wrapped BTC', 8, 'ethereum', WBTC.address, 117484.62297102, '11748462297102'])
  assert.match(wbtc.answer, /^No, 500000 is .* too high: 117484\.62297102 WBTC is the total supply of Wrapped BTC \(WBTC\)/)
  for (const [token, symbol, address] of [['Wrapped Bitcoin', 'WBTC', WBTC.address], ['Binance USD', 'BUSD', BUSD.address], ['Polygon', 'POL', POL.address], ['Wrapped Bitcoin WBTC', 'WBTC', WBTC.address], ['Polygon Ecosystem Token', 'POL', POL.address]]) {
    const r = await supply.run({ topic: 'supply', token, chain: 'ethereum', block: null, circulating: false, claim: null })
    assert.equal(r.status, 'answered', `${token}: ${r.answer}`)
    assert.deepEqual([r.symbol, r.chain, r.contract], [symbol, 'ethereum', address], token)
  }
  // Naming a real conflict still stops the answer.
  assert.equal(parseToken('USDC on Polygon', 'ethereum').fault.status, 'invalid_input')
})
test('S6: Dogecoin is answered from the keyless Dogechain API with Yes/No first, without CoinPaprika', async () => {
  const r = await supply.run({ topic: 'supply', token: 'Dogecoin', chain: null, block: null, circulating: false, claim: { figure: 200000000000, compare: 'above' } })
  assert.equal(r.status, 'answered', r.answer)
  assert.match(r.answer, /^No, it is not above 200000000000: 157352502857\.988\d+ DOGE is the total supply of Dogecoin \(DOGE\) at block height 6518000, reported by the Dogechain block explorer API/)
  assert.match(r.answer, /explorer-reported on-chain supply figure/)
  assert.match(r.answer, /not a market-data aggregator's estimate and not a subsidy-schedule approximation/)
  assert.deepEqual([r.symbol, r.name, r.decimals, r.chain, r.contract, r.block, r.total_supply, r.total_supply_raw], ['DOGE', 'Dogecoin', 8, 'dogecoin', null, 6518000, 157352502857.98807, '15735250285798806070'])
  assert.match(r.source, /Dogechain API https:\/\/dogechain\.com\/api\/v3\/supply/)
  const yes = await supply.run({ topic: 'supply', token: 'DOGE', chain: null, block: null, circulating: false, claim: { figure: 100000000000, compare: 'above' } })
  assert.match(yes.answer, /^Yes, it is above 100000000000:/)
  // Fallback: when the Dogechain API is down, the CoinGecko aggregator figure is used and labelled as such.
  world.native.dogechain.down = true
  const fallback = await ask({ token: 'Dogecoin' })
  assert.equal(fallback.status, 'answered', fallback.answer)
  assert.match(fallback.answer, /157351822857\.988\d+ DOGE is the total supply of Dogecoin \(DOGE\) reported by CoinGecko, a market-data aggregator/)
  assert.match(fallback.answer, /not read from the chain/)
  assert.equal(fallback.total_supply_raw, '15735182285798807000')
  // The aggregator is unavailable (rate-limited), and CoinPaprika was removed: an honest refusal, no guessed figure.
  world.native.gecko.rateLimit = true
  const none = await ask({ token: 'Dogecoin' })
  assert.equal(none.status, 'cannot_determine'); assert.match(none.answer, /data source could not be read just now/); assert.equal(none.total_supply, null)
})
test('S6: Litecoin, Solana, XRP, ADA and BNB native supplies come from keyless sources and say what kind of figure they are', async () => {
  // Litecoin: issued supply from block height and the 50 LTC / 840,000-block subsidy schedule.
  const ltc = await ask({ token: 'Litecoin' })
  assert.equal(ltc.status, 'answered', ltc.answer)
  assert.equal(ltc.total_supply_raw, litecoinIssuedSats(3238107).toString())
  assert.deepEqual([ltc.symbol, ltc.name, ltc.decimals, ltc.chain, ltc.block, ltc.confirmed_by], ['LTC', 'Litecoin', 8, 'litecoin', 3238107, 2])
  assert.match(ltc.answer, /^77988175 LTC is Litecoin's issued supply at block height 3238107 .*computed in code from the block height and Litecoin's block subsidy schedule \(50 LTC per block, halving every 840,000 blocks\)/)
  assert.match(ltc.source, /litecoinspace\.org and api\.blockchair\.com/)
  // Solana: on-chain getSupply total lamports.
  const sol = await ask({ token: 'SOL' })
  assert.equal(sol.status, 'answered', sol.answer)
  assert.deepEqual([sol.symbol, sol.chain, sol.decimals, sol.total_supply_raw, sol.block], ['SOL', 'solana', 9, '640037850295603115', 487208036])
  assert.match(sol.answer, /^640037850\.2956032 SOL is the total supply of Solana \(SOL\), read on-chain by the Solana mainnet public JSON-RPC getSupply method at slot 487208036/)
  assert.match(sol.source, /Solana JSON-RPC getSupply/)
  // XRP: validated ledger total_coins on two XRPL servers.
  const xrp = await ask({ token: 'XRP' })
  assert.equal(xrp.status, 'answered', xrp.answer)
  assert.deepEqual([xrp.symbol, xrp.chain, xrp.decimals, xrp.total_supply_raw, xrp.block, xrp.confirmed_by], ['XRP', 'xrp', 6, '99985531706612345', 109307181, 2])
  assert.match(xrp.answer, /^99985531706\.61235 XRP is the total supply of XRP on the XRP Ledger, read on-chain from ledger\.total_coins of the validated ledger 109307181/)
  assert.match(xrp.source, /xrplcluster\.com/); assert.match(xrp.source, /honeycluster\.io/)
  // Cardano: Koios epoch totals (issued supply plus reserves = 45 billion).
  const ada = await ask({ token: 'Cardano' })
  assert.equal(ada.status, 'answered', ada.answer)
  assert.deepEqual([ada.symbol, ada.chain, ada.decimals, ada.total_supply, ada.total_supply_raw, ada.block, ada.as_of], ['ADA', 'cardano', 6, 45000000000, '45000000000000000', null, 'epoch 676'])
  assert.match(ada.answer, /^45000000000 ADA is the total supply of Cardano \(ADA\): issued supply plus reserves \(the fixed 45 billion maximum\), from Koios epoch totals at epoch 676/)
  assert.match(ada.source, /Koios API/)
  // BNB: CoinGecko aggregator figure. CoinPaprika was removed (its FAQ limits commercial use to its own paid
  // packages), so when CoinGecko is rate-limited there is no second aggregator and the reply refuses.
  const bnb = await ask({ token: 'BNB' })
  assert.equal(bnb.status, 'answered', bnb.answer)
  assert.deepEqual([bnb.symbol, bnb.chain, bnb.decimals, bnb.total_supply, bnb.total_supply_raw], ['BNB', 'bnb', 18, 131507722.28, '131507722280000000000000000'])
  assert.match(bnb.answer, /^131507722\.28 BNB is the total supply of BNB \(BNB\) reported by CoinGecko, a market-data aggregator, as of 2026-12-29T01:12:53Z: its market_data\.total_supply figure, which is not read from the chain/)
  assert.match(bnb.source, /CoinGecko API .*market_data\.total_supply \(aggregator-reported total supply, not on-chain\)/)
  world.native.gecko.rateLimit = true
  const bnb2 = await ask({ token: 'BNB' })
  assert.equal(bnb2.status, 'cannot_determine'); assert.match(bnb2.answer, /data source could not be read just now/); assert.equal(bnb2.total_supply, null)
})
test('S6: on-chain native sources fall back to an aggregator and refuse when every source fails', async () => {
  world.native.ltc.down = true
  const ltc = await ask({ token: 'Litecoin' })
  assert.equal(ltc.status, 'answered', ltc.answer); assert.match(ltc.answer, /reported by CoinGecko, a market-data aggregator/); assert.match(ltc.answer, /instead of the schedule-based one/)
  world.native.solana.down = true
  const sol = await ask({ token: 'Solana' })
  assert.equal(sol.status, 'answered', sol.answer); assert.match(sol.answer, /reported by CoinGecko, a market-data aggregator/); assert.match(sol.answer, /instead of the on-chain total/)
  world.native.xrp.down = true
  const xrp = await ask({ token: 'XRP' })
  assert.equal(xrp.status, 'answered', xrp.answer); assert.match(xrp.answer, /reported by CoinGecko, a market-data aggregator/); assert.match(xrp.answer, /instead of the on-chain total/)
  world.native.koios.down = true
  const ada = await ask({ token: 'ADA' })
  assert.equal(ada.status, 'answered', ada.answer); assert.match(ada.answer, /reported by CoinGecko, a market-data aggregator/); assert.match(ada.answer, /instead of the epoch totals/)
  world.native.gecko.down = true
  const gone = await ask({ token: 'ADA' })
  assert.equal(gone.status, 'cannot_determine'); assert.match(gone.answer, /data source could not be read just now/); assert.equal(gone.total_supply, null)
})
test('claims written with billion or million are read as that scale, and never as the bare digits', async () => {
  assert.equal(figureInText(100000000000, 'USDC total supply is 100 billion - confirm that figure.'), true)
  assert.equal(figureInText(100, 'USDC total supply is 100 billion - confirm that figure.'), false)
  assert.equal(figureInText(20000000, 'Is Bitcoin above 20 million BTC right now?'), true)
  assert.equal(figureInText(1.5e12, '1.5 trillion tokens'), true)
  assert.equal(figureInText(100e9, '100bn'), true)
  assert.equal(figureInText(1000000, '1 million'), true)
  const q = "USDC's total supply is 100 billion - confirm that figure."
  const f = { topic: 'supply', token: 'USDC', chain: null, block: null, circulating: false, claim: { figure: 100000000000, compare: 'equal' } }
  assert.equal(supply.check(f, q), null)
  assert.match(supply.check({ ...f, claim: { figure: 100, compare: 'equal' } }, q), /not in the question as written/)
  assert.match(supply.check({ ...f, claim: { figure: 100000000000, compare: 'equal' } }, 'USDC supply is 100?'), /not in the question as written/)
  const reader = { name: 'fake', read: async () => f }
  const { fields: found } = await read(supply, q, [reader, reader])
  assert.deepEqual(found, f)
  const r = await supply.run(found)
  assert.equal(r.status, 'answered'); assert.equal(r.total_supply, 1000000)
  assert.match(r.answer, /^No, 100000000000 is 100000 times the real figure: 1000000 USDC is the total supply/)
  const g = { ...f, claim: null }
  assert.equal(supply.key({ ...g, token: 'Bitcoin' }), supply.key({ ...g, token: 'BTC' }))
})

test('the readers must find every token, chain, block and figure in the question', async () => {
  const f = { topic: 'supply', token: 'USDC', chain: 'Polygon', block: '80000000', circulating: false, claim: null }
  const q = 'What was the total supply of USDC on Polygon at block 80,000,000?'
  assert.equal(supply.check(f, q), null)
  assert.match(supply.check({ ...f, token: 'DAI' }, q), /token "DAI" is not in the question/)
  assert.match(supply.check({ ...f, chain: 'Arbitrum' }, q), /chain "Arbitrum" is not in the question/)
  assert.match(supply.check({ ...f, block: '90000000' }, q), /block "90000000" is not in the question/)
  assert.equal(supply.check({ ...f, claim: { figure: 80000000, compare: 'equal' } }, q), null)
  assert.match(supply.check({ ...f, claim: { figure: 5, compare: 'equal' } }, q), /5 is not in the question/)
  assert.equal(supply.key(f), supply.key({ topic: 'supply', token: 'USDC on Polygon', chain: null, block: '80000000', circulating: false, claim: null }))
  assert.notEqual(supply.key(f), supply.key({ ...f, block: '80000001' }))

  const q2 = 'What is the total supply of USDC on Polygon?'
  const f2 = { topic: 'supply', token: 'USDC', chain: 'Polygon', block: null, circulating: false, claim: null }
  const reader = { name: 'fake', read: async () => f2 }
  const { fields: found } = await read(supply, q2, [reader, reader])
  assert.deepEqual(found, f2)
  const r = await supply.run(found)
  assert.deepEqual([r.status, r.chain, r.total_supply], ['answered', 'polygon', 539541771.768031])
  const wrong = { name: 'wrong', read: async () => ({ ...f2, token: 'DAI' }) }
  assert.equal((await read(supply, q2, [wrong, wrong])).fields, null)
})

test('new EVM chains: Optimism, BNB Smart Chain, Avalanche C-Chain and HyperEVM are read on two providers', async () => {
  const op = await ask({ token: '0x4200000000000000000000000000000000000042 on Optimism' })
  assert.equal(op.status, 'answered', op.answer)
  assert.deepEqual([op.chain, op.symbol, op.name, op.decimals, op.contract, op.block, op.block_time, op.confirmed_by], ['optimism', 'OP', 'Optimism', 18, '0x4200000000000000000000000000000000000042', 161465050, '2026-12-29T07:21:17.000Z', 2])
  assert.match(op.answer, /^4294963292\.246144\d* OP is the total supply of Optimism \(OP\), contract 0x4200000000000000000000000000000000000042 on optimism/)
  assert.match(op.source, /totalSupply\(\) via (api\.blockvectra\.com|optimism-rpc\.publicnode\.com) and (api\.blockvectra\.com|optimism-rpc\.publicnode\.com) at optimism block 161465050/)
  const opSym = await ask({ token: 'OP', chain: 'OP Mainnet' })
  assert.deepEqual([opSym.chain, opSym.total_supply_raw], ['optimism', '4294963292246144240232076761'])
  const cake = await ask({ token: 'CAKE on BNB Smart Chain' })
  assert.equal(cake.status, 'answered', cake.answer)
  assert.deepEqual([cake.chain, cake.symbol, cake.name, cake.decimals, cake.total_supply, cake.total_supply_raw, cake.block, cake.confirmed_by], ['bnb', 'Cake', 'PancakeSwap Token', 18, 6215555219.751051, '6215555219751051201610995531', 142134938, 2])
  assert.match(cake.answer, /^6215555219\.75105\d* Cake is the total supply of PancakeSwap Token \(Cake\), contract 0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82 on bnb/)
  assert.match(cake.answer, /Burn addresses hold 5882026393\.010724 Cake .* 94\.633965 percent of the total supply\./)
  const joe = await ask({ token: 'JOE on Avalanche C-Chain' })
  assert.equal(joe.status, 'answered', joe.answer)
  assert.deepEqual([joe.chain, joe.symbol, joe.name, joe.total_supply, joe.total_supply_raw, joe.block, joe.confirmed_by], ['avalanche', 'JOE', 'JoeToken', 499792736.0588986, '499792736058898601042895394', 104356005, 2])
  const avaxUsdc = await ask({ token: 'USDC', chain: 'Avalanche C-Chain' })
  assert.deepEqual([avaxUsdc.chain, avaxUsdc.contract, avaxUsdc.total_supply, avaxUsdc.symbol], ['avalanche', '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', 222095574.07073, 'USDC'])
  const hyp = await ask({ token: 'USDC on HyperEVM' })
  assert.equal(hyp.status, 'answered', hyp.answer)
  assert.deepEqual([hyp.chain, hyp.contract, hyp.total_supply, hyp.symbol, hyp.confirmed_by], ['hyperevm', '0xb88339CB7199b77E23DB6E890353E22632Ba630f', 5505679192.782973, 'USDC', 2])
  assert.deepEqual(parseToken('JOE on Avalanche C-Chain', null), { address: null, symbol: 'JOE', chain: 'avalanche' })
  assert.deepEqual(parseToken('CAKE on BNB Smart Chain', null), { address: null, symbol: 'CAKE', chain: 'bnb' })
  assert.deepEqual(parseToken('OP on OP Mainnet', null), { address: null, symbol: 'OP', chain: 'optimism' })
  // Claims open Yes or No: 5 billion is above the 4.29 billion OP that exists; the stated figure is right to 0.5%.
  const no = await supply.run({ topic: 'supply', token: 'OP', chain: 'Optimism', block: null, circulating: false, claim: { figure: 5000000000, compare: 'above' } })
  assert.match(no.answer, /^No, it is not above 5000000000: 4294963292\.246144\d* OP /)
  const yes = await supply.run({ topic: 'supply', token: 'OP', chain: 'Optimism', block: null, circulating: false, claim: { figure: 4294963292.246144, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 4294963292\.246144 is right to within 0\.5%: /)
  // Two providers that disagree stop the answer on a new chain as on the old ones.
  world.disagreeHost = 'api.blockvectra.com'
  const split = await ask({ token: 'JOE on Avalanche' })
  assert.equal(split.status, 'cannot_determine'); assert.match(split.answer, /disagree/); assert.equal(split.total_supply, null)
})
test('single-source EVM chains served by PublicNode answer with confirmed_by 1', async () => {
  const l = await ask({ token: 'USDC on Linea' })
  assert.equal(l.status, 'answered', l.answer)
  assert.deepEqual([l.chain, l.symbol, l.contract, l.total_supply, l.block, l.confirmed_by], ['linea', 'USDC', '0x176211869cA2b568f2A7D4EE941E073a821EE1ff', 18654685.408382, 33027026, 1])
  assert.match(l.source, /totalSupply\(\) via linea-rpc\.publicnode\.com at linea block 33027026/)
  assert.ok(HOSTS.linea.includes('linea-rpc.publicnode.com') && HOSTS.linea.length === 1)
  assert.deepEqual(parseToken('USDC Linea', null), { address: null, symbol: 'USDC', chain: 'linea' })
})
test('SPL tokens on Solana: ticker, mint address, disagreement, one-provider and unconfirmed fallback paths', async () => {
  assert.equal(isSolanaAddress(JUP_MINT), true); assert.equal(isSolanaAddress('not-a-mint'), false)
  assert.equal(base58Decode('11111111111111111111111111111111').length, 32)
  const jup = await ask({ token: 'JUP' })
  assert.equal(jup.status, 'answered', jup.answer)
  assert.deepEqual([jup.chain, jup.symbol, jup.name, jup.decimals, jup.contract, jup.total_supply, jup.total_supply_raw, jup.block, jup.confirmed_by], ['solana', 'JUP', 'Jupiter', 6, JUP_MINT, 6861485260.888694, '6861485260888694', 487310342, 2])
  assert.match(jup.answer, /^6861485260\.888694 JUP is the total supply of Jupiter \(JUP\), SPL token mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN on Solana, identified from the built-in SPL token list as Jupiter \(JUP\), read by getAccountInfo\(\) on the mint account at slot 487310342, scaled by its 6 decimals \(raw supply 6861485260888694\)\. Burn-address balances are not checked for SPL tokens\./)
  assert.match(jup.source, /SPL mint getAccountInfo via solana-rpc\.publicnode\.com and api\.blockvectra\.com at Solana slot 487310342/)
  assert.deepEqual(jup.burn_balances, []); assert.equal(jup.burned_share_percent, null)
  for (const token of [JUP_MINT, JUP_MINT + ' on Solana', 'JUP on Solana', 'Jupiter on Solana']) {
    const r = await ask({ token })
    assert.deepEqual([r.status, r.chain, r.symbol, r.contract, r.total_supply], ['answered', 'solana', 'JUP', JUP_MINT, 6861485260.888694], token)
  }
  const usdcSol = await ask({ token: 'USDC', chain: 'solana' })
  assert.deepEqual([usdcSol.chain, usdcSol.contract, usdcSol.total_supply, usdcSol.symbol], ['solana', SOL_USDC_MINT, 7979475724.842941, 'USDC'])
  const usdcDef = await ask({ token: 'USDC' })
  assert.equal(usdcDef.chain, 'ethereum')
  const ws = await ask({ token: 'WSOL' })
  assert.deepEqual([ws.status, ws.chain, ws.symbol, ws.total_supply, ws.decimals], ['answered', 'solana', 'WSOL', 0, 9])
  assert.deepEqual(parseToken(JUP_MINT + ' on Solana', null), { address: JUP_MINT, symbol: null, chain: 'solana' })
  assert.ok(supply.key({ topic: 'supply', token: JUP_MINT, chain: null, block: null, circulating: false, claim: null }).includes(JUP_MINT))
  // An unknown mint (no account) is declined, not invented; an unknown ticker on Solana (S9) is declined too.
  const unknown = await ask({ token: UNKNOWN_MINT, chain: 'solana' })
  assert.equal(unknown.status, 'cannot_determine'); assert.match(unknown.answer, /is not an SPL token mint account/); assert.equal(unknown.total_supply, null)
  const nope = await ask({ token: 'NOPECOIN777 on Solana' })
  assert.equal(nope.status, 'cannot_determine'); assert.match(nope.answer, /"NOPECOIN777" is not in this service's fixed list of documented SPL token mints on Solana/); assert.equal(nope.total_supply, null)
  const ethOnSol = await ask({ token: 'CAKE', chain: 'solana' })
  assert.equal(ethOnSol.status, 'cannot_determine'); assert.match(ethOnSol.answer, /It is documented on bnb/)
  const solUsdcOnEth = await ask({ token: 'JUP', chain: 'ethereum' })
  assert.equal(solUsdcOnEth.status, 'cannot_determine'); assert.match(solUsdcOnEth.answer, /It is documented on solana/)
  // A block number is not used for SPL tokens.
  const blocked = await supply.run({ topic: 'supply', token: 'JUP', chain: 'solana', block: '100', circulating: false, claim: null })
  assert.equal(blocked.status, 'invalid_input'); assert.match(blocked.answer, /not used for SPL tokens/)
  const yes = await supply.run({ topic: 'supply', token: 'JUP', chain: 'solana', block: null, circulating: false, claim: { figure: 6861485260.888694, compare: 'equal' } })
  assert.match(yes.answer, /^Yes, 6861485260\.888694 is right to within 0\.5%: /)
  const no = await supply.run({ topic: 'supply', token: 'JUP', chain: 'solana', block: null, circulating: false, claim: { figure: 7000000000, compare: 'above' } })
  assert.match(no.answer, /^No, it is not above 7000000000: /)
  // Disagreement between the two providers stops the answer.
  world.splDisagree = true
  const split = await ask({ token: 'JUP' })
  assert.equal(split.status, 'cannot_determine'); assert.match(split.answer, /disagree/); assert.equal(split.total_supply, null)
  world.splDisagree = false
  // One allowing provider busy: answered from the other alone, confirmed_by 1.
  world.splBusy = true
  const one = await ask({ token: 'JUP' })
  assert.equal(one.status, 'answered'); assert.equal(one.confirmed_by, 1); assert.match(one.source, /via solana-rpc\.publicnode\.com /)
  world.splBusy = false
  // Both allowing providers down: the Solana public RPC fallback is used and plainly marked as not confirmed terms.
  world.solDisabled = new Set(['publicnode', 'blockvectra'])
  const fallback = await ask({ token: 'JUP' })
  assert.equal(fallback.status, 'answered', fallback.answer); assert.equal(fallback.confirmed_by, 1)
  assert.match(fallback.answer, /The two allowing providers could not be read .* so this figure is from the Solana public RPC \(api\.mainnet-beta\.solana\.com\), whose terms of use are not confirmed, and is not cross-checked\./)
  assert.match(fallback.source, /SPL getTokenSupply via api\.mainnet-beta\.solana\.com \(terms not confirmed\)/)
  world.solDisabled.add('mainnet')
  const gone = await ask({ token: 'JUP' })
  assert.equal(gone.status, 'cannot_determine'); assert.equal(gone.total_supply, null)
})
test('S2: a ticker outside the fixed list is resolved through CoinGecko and confirmed by on-chain symbol()', async () => {
  const PENDLE = '0x0c880f6761f1af8d9aa9c466984b80dab9a8c9e8'
  world.contracts.arbitrum[PENDLE] = contract(18, 198000000000000000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'PENDLE', 'Pendle')
  world.native.gecko.list = [{ id: 'pendle', symbol: 'pendle', name: 'Pendle', rank: 120, platforms: { 'arbitrum-one': PENDLE, ethereum: '0x808507121b80c02388fad14726482e061b8da827' } }]
  const r = await ask({ token: 'PENDLE on Arbitrum' })
  assert.equal(r.status, 'answered', r.answer)
  assert.deepEqual([r.chain, r.symbol, r.name, r.decimals, r.contract, r.total_supply, r.total_supply_raw, r.block, r.confirmed_by], ['arbitrum', 'PENDLE', 'Pendle', 18, PENDLE, 198000000, '198000000000000000000000000', 800, 2])
  assert.match(r.answer, /^198000000 PENDLE is the total supply of Pendle \(PENDLE\), contract 0x0c880f6761f1af8d9aa9c466984b80dab9a8c9e8 on arbitrum, read by totalSupply\(\) at block 800/)
  assert.match(r.answer, /"PENDLE" is not in the built-in list: CoinGecko's public API lists it as Pendle \(pendle\) at contract 0x0c880f6761f1af8d9aa9c466984b80dab9a8c9e8 on Arbitrum One, and the contract's on-chain symbol\(\) returned "PENDLE", confirming the ticker\./)
  assert.match(r.source, /ticker resolved via CoinGecko \/coins\/list and confirmed by the contract's on-chain symbol\(\)/)
  // The resolved ticker also answers a Yes/No claim on the figure.
  const claim = await supply.run({ topic: 'supply', token: 'PENDLE on Arbitrum', chain: null, block: null, circulating: false, claim: { figure: 200000000, compare: 'above' } })
  assert.match(claim.answer, /^No, it is not above 200000000: 198000000 PENDLE/)
})
test('S2: two same-ticker tokens on the stated chain with no clear leader are called ambiguous and the address is asked for', async () => {
  const AERO_A = '0x3f5bf3edac59d650d8fdf9657a71f2f904a3a4ee', AERO_B = '0x940181a94a35a4569e4529a3cdfb74e38fd98631'
  world.contracts.base[AERO_A] = contract(18, 2135578125000000000000000000n, {}, 'AERO', 'Aero')
  world.contracts.base[AERO_B] = contract(18, 2009929393169239800000000000n, {}, 'AERO', 'Aerodrome')
  world.native.gecko.list = [
    { id: 'aero', symbol: 'aero', name: 'Aero', rank: 115, platforms: { base: AERO_A } },
    { id: 'aerodrome-finance', symbol: 'aero', name: 'Aerodrome Finance', rank: 307, platforms: { base: AERO_B } }
  ]
  const r = await ask({ token: 'AERO on Base' })
  assert.equal(r.status, 'cannot_determine')
  assert.equal(r.total_supply, null)
  assert.match(r.answer, /^"AERO" on Base is ambiguous: 2 different tokens with that ticker exist on Base in CoinGecko's public list and each returns a matching symbol\(\) on chain: Aero \(aero\) at 0x3f5b.*CoinGecko market-cap rank 115; Aerodrome Finance \(aero\) at 0x9401.*CoinGecko market-cap rank 307\. None clearly leads by CoinGecko market-cap rank\. Give the contract address on Base to read one token's total supply\.$/)
  assert.deepEqual(r.missing, ['the contract address of the AERO token on Base'])
  // Tickers match on CoinGecko's symbol only, never its name: the token name "Aerodrome Finance" is not a ticker.
  const byName = await ask({ token: 'Aerodrome Finance on Base' })
  assert.equal(byName.status, 'cannot_determine'); assert.match(byName.answer, /"AERODROME FINANCE" was not found on Base in CoinGecko's public token list either/)
  // If the ranks are close, neither clearly leads: still ambiguous.
  world.native.gecko.list[0].rank = 10; world.native.gecko.list[1].rank = 20
  const close = await ask({ token: 'AERO on Base' })
  assert.equal(close.status, 'cannot_determine'); assert.match(close.answer, /is ambiguous: 2 different tokens/)
  // A clearly leading token (ranked, every other unranked or 5x+ worse) is chosen, and the reply says so.
  world.native.gecko.list[1].rank = 60
  const lead = await ask({ token: 'AERO on Base' })
  assert.equal(lead.status, 'answered', lead.answer)
  assert.deepEqual([lead.contract, lead.symbol, lead.total_supply, lead.confirmed_by], [AERO_A, 'AERO', 2135578125, 2])
  assert.match(lead.answer, /1 other contract\(s\) with the same ticker on Base did not clearly lead by CoinGecko market-cap rank\./)
  assert.match(lead.source, /ticker resolved via CoinGecko \/coins\/list and \/search and confirmed by the contract's on-chain symbol\(\)/)
})
test('item 3: a stated block is honoured for Bitcoin and Litecoin and refused for every other native coin', async () => {
  const b = await supply.run({ topic: 'supply', token: 'Bitcoin', chain: null, block: '900000', circulating: false, claim: null })
  assert.equal(b.status, 'answered', b.answer)
  assert.deepEqual([b.block, b.total_supply_raw, b.symbol, b.chain], [900000, bitcoinIssuedSats(900000).toString(), 'BTC', 'bitcoin'])
  assert.notEqual(b.total_supply_raw, bitcoinIssuedSats(982049).toString())
  assert.match(b.answer, /at block height 900000/)
  const yes = await supply.run({ topic: 'supply', token: 'BTC', chain: null, block: '900000', circulating: false, claim: { figure: wholeOf(bitcoinIssuedSats(900000), 8), compare: 'equal' } })
  assert.match(yes.answer, /^Yes, /)
  const l = await supply.run({ topic: 'supply', token: 'Litecoin', chain: null, block: '3000000', circulating: false, claim: null })
  assert.equal(l.status, 'answered', l.answer)
  assert.deepEqual([l.block, l.total_supply_raw, l.chain], [3000000, litecoinIssuedSats(3000000).toString(), 'litecoin'])
  assert.notEqual(l.total_supply_raw, litecoinIssuedSats(3238107).toString())
  assert.match(l.answer, /at block height 3000000/)
  const future = await supply.run({ topic: 'supply', token: 'Bitcoin', chain: null, block: '99999999', circulating: false, claim: null })
  assert.equal(future.status, 'cannot_determine'); assert.match(future.answer, /Block 99999999 does not exist yet on bitcoin; the latest is 982049/); assert.equal(future.total_supply ?? null, null)
  for (const block of ['abc', '-5', '1.5']) {
    const bad = await supply.run({ topic: 'supply', token: 'Bitcoin', chain: null, block, circulating: false, claim: null })
    assert.equal(bad.status, 'invalid_input', block); assert.match(bad.answer, /not a block number/)
  }
  for (const token of ['Dogecoin', 'Solana', 'XRP', 'Cardano', 'BNB']) {
    const r = await supply.run({ topic: 'supply', token, chain: null, block: '100', circulating: false, claim: null })
    assert.equal(r.status, 'cannot_determine', token); assert.equal(r.total_supply ?? null, null)
    assert.match(r.answer, new RegExp(`block.*(not supported|not available|only Bitcoin and Litecoin)`, 'i'))
  }
})

test('item 4: the named chain is searched first; a real contract there is read even when the address is documented on another chain', async () => {
  const WETH = '0x4200000000000000000000000000000000000006'
  world.contracts.optimism[WETH] = contract(18, 5000000000000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'WETH', 'Wrapped Ether')
  const r = await ask({ token: WETH, chain: 'optimism' })
  assert.equal(r.status, 'answered', r.answer)
  assert.deepEqual([r.chain, r.contract, r.symbol, r.name, r.decimals, r.total_supply, r.block], ['optimism', WETH, 'WETH', 'Wrapped Ether', 18, 5000, 161465050])
  assert.match(r.answer, /^5000 WETH is the total supply of Wrapped Ether \(WETH\), contract 0x4200000000000000000000000000000000000006 on optimism/)
  // A contract on the named chain that is in no built-in list is simply read on chain.
  const UNLISTED = '0x' + '9a'.repeat(20)
  world.contracts.optimism[UNLISTED] = contract(6, 12345000000n, { [ZERO]: 0n }, 'OPTK', 'Optimism Token')
  const u = await ask({ token: UNLISTED, chain: 'optimism' })
  assert.deepEqual([u.status, u.chain, u.symbol, u.name, u.total_supply], ['answered', 'optimism', 'OPTK', 'Optimism Token', 12345])
  // The Ethereum USDC address is not that contract on polygon: the named chain is read, and there is no code there.
  const wrong = await ask({ token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', chain: 'polygon' })
  assert.equal(wrong.status, 'cannot_determine'); assert.match(wrong.answer, /No contract code exists at 0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48 on polygon at block 500/)
})

test('item 5: ticker resolution matches the symbol only, compares on-chain symbol() with the ticker, keeps all CoinGecko ids per address and needs every rival ranked and far behind', async () => {
  const A1 = '0x' + 'a1'.repeat(20), A2 = '0x' + 'a2'.repeat(20), A3 = '0x' + 'a3'.repeat(20)
  world.contracts.base[A1] = contract(18, 1000n * 10n ** 18n, {}, 'ZZZ', 'Zeta One')
  world.contracts.base[A2] = contract(18, 2000n * 10n ** 18n, {}, 'ZZZ', 'Zeta Two')
  world.contracts.base[A3] = contract(18, 3000n * 10n ** 18n, {}, 'ZETA', 'Zeta Name Only')
  world.native.gecko.list = [
    { id: 'zeta-one-a', symbol: 'zzz', name: 'Zeta One', rank: 50, platforms: { base: A1 } },
    { id: 'zeta-one-b', symbol: 'ZZZ', name: 'Zeta One (old listing)', rank: 55, platforms: { base: A1 } },
    { id: 'zeta-two', symbol: 'zzz', name: 'Zeta Two', rank: null, platforms: { base: A2 } },
    { id: 'zeta-by-name', symbol: 'zeta', name: 'ZZZ', rank: 1, platforms: { base: A3 } }
  ]
  // Matching on a name is not done: "Zeta One" is not a ticker in the list.
  const byName = await ask({ token: 'Zeta One on Base' })
  assert.equal(byName.status, 'cannot_determine'); assert.match(byName.answer, /"ZETA ONE" was not found on Base in CoinGecko's public token list either/)
  // Two contracts share the ticker and both return symbol() ZZZ. A2 is unranked, which is not a loss, so there is no leader.
  const amb = await ask({ token: 'ZZZ on Base' })
  assert.equal(amb.status, 'cannot_determine'); assert.equal(amb.total_supply, null); assert.match(amb.answer, /is ambiguous: 2 different tokens with that ticker exist on Base/)
  assert.ok(amb.answer.includes(`${A1}, CoinGecko market-cap rank 50`), amb.answer)
  assert.ok(amb.answer.includes(`${A2}, unranked by CoinGecko`), amb.answer)
  assert.ok(!amb.answer.includes(A3), 'the name-only entry is not a candidate')
  // Rank every rival far behind (300 >= 5 x 50): A1 leads; its second CoinGecko id belongs to the same address and is not a rival.
  world.native.gecko.list[2].rank = 300
  const lead = await ask({ token: 'ZZZ on Base' })
  assert.equal(lead.status, 'answered', lead.answer)
  assert.deepEqual([lead.chain, lead.contract, lead.symbol, lead.total_supply, lead.confirmed_by], ['base', A1, 'ZZZ', 1000, 2])
  // 249 is less than 5 x 50: still ambiguous.
  world.native.gecko.list[2].rank = 249
  const close = await ask({ token: 'ZZZ on Base' })
  assert.equal(close.status, 'cannot_determine'); assert.match(close.answer, /is ambiguous: 2 different tokens/)
})

test('item 11: the in-flight CoinGecko list request is shared and a failed list is not refetched for 30 seconds', async () => {
  const PENDLE = '0x0c880f6761f1af8d9aa9c466984b80dab9a8c9e8'
  world.contracts.arbitrum[PENDLE] = contract(18, 198000000000000000000000000n, {}, 'PENDLE', 'Pendle')
  world.native.gecko.list = [{ id: 'pendle', symbol: 'pendle', name: 'Pendle', rank: 120, platforms: { 'arbitrum-one': PENDLE } }]
  world.native.gecko.listDelay = 60
  const [a, b] = await Promise.all([ask({ token: 'PENDLE on Arbitrum' }), ask({ token: 'PENDLE on Arbitrum' })])
  assert.deepEqual([a.status, b.status], ['answered', 'answered'])
  assert.equal(world.native.gecko.listCalls, 1, 'two concurrent lookups share one list request')
  // A failed list is remembered for 30 seconds: no refetch on the next call.
  clearCoinGeckoCache(); world.native.gecko.listDelay = 0; world.native.gecko.listDown = true; world.native.gecko.listCalls = 0
  const f1 = await ask({ token: 'PENDLE on Arbitrum' })
  assert.equal(f1.status, 'cannot_determine'); assert.equal(world.native.gecko.listCalls, 1)
  const f2 = await ask({ token: 'PENDLE on Arbitrum' })
  assert.equal(f2.status, 'cannot_determine'); assert.equal(world.native.gecko.listCalls, 1, 'no refetch within 30 seconds')
  assert.match(f2.answer, /CoinGecko's public API could not resolve "PENDLE" on Arbitrum One/)
  // After 30 seconds the list is tried again and succeeds.
  const realNow = Date.now
  try {
    Date.now = () => realNow() + 31000
    world.native.gecko.listDown = false
    const ok = await ask({ token: 'PENDLE on Arbitrum' })
    assert.equal(ok.status, 'answered', ok.answer); assert.equal(world.native.gecko.listCalls, 2)
  } finally { Date.now = realNow }
})

test('item 2: a 59 KB hostile query returns in under 1 second and is refused by the length cap', () => {
  const hostile = '1,'.repeat(29500) + '!', hostileDot = '1.'.repeat(29500) + 'x'
  const t0 = performance.now()
  assert.equal(figureInText(100, hostile), false)
  assert.equal(figureInText(100, hostileDot), false)
  assert.match(supply.check({ topic: 'supply', token: 'USDC', chain: null, block: null, circulating: false, claim: null }, hostile), /the question is too long \(59001 characters; the limit is 20000\)/)
  const ms = performance.now() - t0
  assert.ok(ms < 1000, `hostile input took ${ms.toFixed(0)} ms`)
})

test('S2: an unconfirmed or unresolvable ticker is never guessed, and CoinGecko failure asks for the address', async () => {
  const BAD = '0x' + '33'.repeat(20)
  world.contracts.base[BAD] = contract(18, 1000n, {}, 'BAR', 'Bar Token')
  world.native.gecko.list = [{ id: 'foo', symbol: 'foo', name: 'Foo', rank: 50, platforms: { base: BAD } }]
  const wrong = await ask({ token: 'FOO on Base' })
  assert.equal(wrong.status, 'cannot_determine'); assert.equal(wrong.total_supply, null)
  assert.match(wrong.answer, /CoinGecko's public list maps "FOO" on Base to 0x3333.*on-chain symbol\(\) returned "BAR"\), so its symbol\(\) does not confirm the ticker on chain\. Give the contract address on Base/)
  // Not listed by CoinGecko on that chain either: say so, never guess a contract.
  world.native.gecko.list = []
  const none = await ask({ token: 'ZZZZTOP on Base' })
  assert.equal(none.status, 'cannot_determine'); assert.equal(none.total_supply, null)
  assert.match(none.answer, /"ZZZZTOP" was not found on Base in CoinGecko's public token list either\. Give the contract address on Base/)
  // CoinGecko rate-limited: honest refusal that names the failure and asks for the address.
  clearCoinGeckoCache(); world.native.gecko.listDown = true
  const limited = await ask({ token: 'PENDLE on Arbitrum' })
  assert.equal(limited.status, 'cannot_determine'); assert.equal(limited.total_supply, null)
  assert.match(limited.answer, /CoinGecko's public API could not resolve "PENDLE" on Arbitrum One: api\.coingecko\.com: HTTP 429\. Give the contract address on Arbitrum One to read its total supply\./)
  // No chain named keeps the fixed-list refusal and makes no CoinGecko request.
  world.native.gecko.listDown = false; calls = []
  const noChain = await ask({ token: 'AERO' })
  assert.equal(noChain.status, 'cannot_determine'); assert.match(noChain.answer, /"AERO" is not in this service's fixed list of documented token contracts \(1INCH, AAVE/s); assert.equal(calls.length, 0)
})

test('LAST 1: a native coin named in words resolves to the native coin, also through the reader on a chain; wrapped and bridged tokens keep their behaviour', async () => {
  const fakeReader = fields => ({ name: 'fake', read: async () => fields })
  // Four wordings from the question; the reader returns each as the token name on its chain.
  const cases = [
    ["What is the total supply of Ethereum's ether?", "Ethereum's ether", 'ethereum', 'ETH', 'ethereum', 122374665.71823],
    ['What is the total supply of ether (ETH)?', 'ether (ETH)', 'ethereum', 'ETH', 'ethereum', 122374665.71823],
    ['What is the total supply of the Bitcoin coin?', 'the Bitcoin coin', 'bitcoin', 'BTC', 'bitcoin', null],
    ["What is the total supply of Solana's SOL?", "Solana's SOL", 'solana', 'SOL', 'solana', 640037850.2956032]
  ]
  for (const [q, token, chain, symbol, nativeChain, total] of cases) {
    assert.deepEqual((() => { const p = parseToken(token, chain); return [p.symbol, p.chain] })(), [symbol, chain], token)
    const f = { topic: 'supply', token, chain, block: null, circulating: false, claim: null }
    assert.equal(supply.check(f, q), null, q)
    const { fields: found } = await read(supply, q, [fakeReader(f), fakeReader(f)])
    assert.ok(found, `${token}: the reader fields are accepted`)
    const r = await supply.run(found)
    assert.equal(r.status, 'answered', `${token}: ${r.answer}`)
    assert.deepEqual([r.symbol, r.chain, r.contract], [symbol, nativeChain, null], token)
    assert.match(r.answer, new RegExp(`\\b${symbol}\\b`), token)
    if (total !== null) assert.equal(r.total_supply, total, token)
  }
  // Curly apostrophe and the bracketed ticker attached to the possessive wording.
  for (const [token, chain] of [['Ethereum’s ether', 'ethereum'], ["Ethereum's ether (ETH)", 'ethereum'], ['the ether (ETH)', 'ethereum'], ['the Bitcoin coin (BTC)', 'bitcoin']]) {
    const r = await ask({ token, chain })
    assert.equal(r.status, 'answered', `${token}: ${r.answer}`)
    assert.equal(r.contract, null, token)
  }
  // Wrapped tokens stay token contracts, never the native coin.
  const WETH_ADDR = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2'
  world.contracts.ethereum[WETH_ADDR] = contract(18, 3000000000000000000000000n, { [ZERO]: 0n, [DEAD]: 0n }, 'WETH', 'Wrapped Ether')
  for (const token of ['WETH', 'Wrapped Ether', 'Wrapped Ether (WETH)', 'wrapped ether']) {
    const r = await ask({ token, chain: 'ethereum' })
    assert.equal(r.status, 'answered', `${token}: ${r.answer}`)
    assert.deepEqual([r.symbol, r.chain, r.contract, r.total_supply], ['WETH', 'ethereum', '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', 3000000], token)
    assert.match(r.answer, /total supply of Wrapped Ether \(WETH\), contract/, token)
    assert.doesNotMatch(r.answer, /market-data aggregator/, token)
  }
  // Bridged "ether on BNB Smart Chain" as a token keeps its present refusal (not the native Ethereum coin).
  for (const body of [{ token: 'ether on BNB Smart Chain' }, { token: 'Ether (ETH) on BNB Smart Chain' }, { token: 'ether', chain: 'BNB Smart Chain' }]) {
    const r = await ask(body)
    assert.equal(r.status, 'cannot_determine', JSON.stringify(body))
    assert.match(r.answer, /is the native coin of Ethereum; on (?:bnb|BNB Smart Chain) this service does not report a native ETH supply/, JSON.stringify(body))
    assert.equal(r.total_supply ?? null, null)
  }
})
