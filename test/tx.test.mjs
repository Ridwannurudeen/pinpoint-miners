import test from 'node:test'
import assert from 'node:assert/strict'
import { tx, direct, fields, chainOf, decimal, holds, units, feeOf, transfersIn, pace } from '../src/tx.mjs'
import { read } from '../src/reader.mjs'
import { SourceError } from '../src/lib.mjs'

const limit = pace.first + pace.rest + pace.details
test('the waits add up to less than 45 seconds', () => assert.ok(limit < 45000))
Object.assign(pace, { next: 20, again: 20, confirm: 60, doubt: 100, first: 700, rest: 300, details: 200, request: 150, away: 60, busy: 60, budget: 1e6, settle: 40 })

const hex = n => '0x' + BigInt(n).toString(16), word = n => BigInt(n).toString(16).padStart(64, '0'), H = n => '0x' + word(n)
const A = '0x' + 'a1'.repeat(20), B = '0x' + 'b2'.repeat(20), C = '0x' + 'c3'.repeat(20), T = '0x' + 'd4'.repeat(20)
const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7', USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'
const TRANSFER = '0xddf252ad' + '0'.repeat(56), ETH = 10n ** 18n
const SEPOLIA = ['ethereum-sepolia-public.nodies.app', 'sepolia.rpc.sentio.xyz', 'api.blockvectra.com', 'ethereum-sepolia-rpc.publicnode.com']
const ETH_HOSTS = ['ethereum-public.nodies.app', 'mainnet.rpc.sentio.xyz', 'ethereum-rpc.publicnode.com']
const IDS = { 'ethereum-public.nodies.app': 'ethereum', 'mainnet.rpc.sentio.xyz': 'ethereum', 'ethereum-rpc.publicnode.com': 'ethereum', 'api.blockvectra.com': 'polygon', 'matic.rpc.sentio.xyz': 'polygon', 'polygon-bor-rpc.publicnode.com': 'polygon', 'bsc-dataseed.bnbchain.org': 'bnb', 'bsc.nodereal.io': 'bnb', 'bsc.rpc.sentio.xyz': 'bnb', ...Object.fromEntries(SEPOLIA.filter(h => h !== 'api.blockvectra.com').map(h => [h, 'sepolia'])) }
const BV_CHAINS = { '/v1/polygon_mainnet/public': 'polygon', '/v1/bsc_mainnet/public': 'bnb', '/v1/eth_sepolia/public': 'sepolia' }

// A canned network. `put` places a transaction on a chain; `faulty` and `patch` change what one node says.
let world, seen = 1000
const reset = () => { world = { txs: {}, faulty: {}, patch: {}, tokens: {}, requests: {} } }
function put(chain, t = {}, r = {}) {
  const hash = H(++seen), block = t.blockNumber === undefined ? 19000000 : t.blockNumber
  const tx = { hash, from: A, to: B, value: hex(ETH), gas: hex(100000), gasPrice: hex(20e9), nonce: '0x7', input: '0x', type: '0x2', ...t, blockNumber: block === null ? null : hex(block) }
  world.txs[`${chain}:${t.hash ?? hash}`] = { tx, receipt: block === null ? null : { transactionHash: tx.hash, blockHash: H(block), blockNumber: hex(block), from: tx.from, to: tx.to, gasUsed: hex(21000), effectiveGasPrice: hex(20e9), status: '0x1', type: tx.type, logs: [], contractAddress: null, ...r } }
  return tx.hash
}
const text = s => '0x' + word(32) + word(Buffer.byteLength(s)) + Buffer.from(s).toString('hex').padEnd(64, '0')
globalThis.fetch = async (url, { body, signal }) => {
  const u = new URL(url), host = u.host, chain = host === 'api.blockvectra.com' ? BV_CHAINS[u.pathname] : IDS[host] ?? host, fault = world.faulty[host] ?? world.faulty[chain]
  world.requests[host] = (world.requests[host] ?? 0) + 1; world.requests[host + u.pathname] = (world.requests[host + u.pathname] ?? 0) + 1
  if (fault === 'hang') return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  if (typeof fault === 'number' && world.requests[host] <= fault) return new Response('busy', { status: 503 })
  if (fault === 'down') return new Response('busy', { status: 503 })
  if (world.barred === host && body.includes('eth_call')) return new Response('no', { status: 403 })
  if (/^http/.test(fault)) return new Response('no', { status: Number(fault.slice(4)) })
  world.sizes = Math.max(world.sizes ?? 0, host.includes('sentio') ? JSON.parse(body).length : 0)
  const reply = JSON.parse(body).map(({ id, method, params: [p, q] }) => {
    const hit = world.txs[`${chain}:${p}`], of = result => ({ jsonrpc: '2.0', id, result })
    if (method === 'eth_blockNumber') return of(hex(19000009))
    if (method === 'eth_getBlockByNumber') return of({ hash: H(p), timestamp: hex(world.times?.[host] ?? 1700000000), ...world.block })
    if (method === 'eth_call') {
      if (q !== 'latest' && world.mute) return { jsonrpc: '2.0', id, error: { message: 'limit exceeded' } }
      if (q !== 'latest') { const says = world.replays?.[host] ?? world.replay ?? 'execution reverted: too little received'; return { jsonrpc: '2.0', id, ...(typeof says === 'string' ? { error: { code: 3, message: says } } : says) } }
      if (world.refuse === true || world.refuse?.includes(host)) return { jsonrpc: '2.0', id, error: { message: 'limit exceeded' } }
      const m = world.tokens[p.to] && (world.lies?.[host] ?? world.tokens[p.to])
      if (!m || (p.data === '0x313ce567' && m.decimals === undefined)) return { jsonrpc: '2.0', id, error: { message: 'execution reverted' } }
      return of(p.data === '0x313ce567' ? '0x' + word(m.decimals) : m.raw ?? text(m.symbol))
    }
    if (fault === 'archive') return { jsonrpc: '2.0', id, error: { message: 'Archive requests require a token' } }
    if (!hit || fault === 'null') return of(null)
    const patch = world.patch[host]
    return of(method === 'eth_getTransactionByHash' ? { ...hit.tx, ...patch?.tx } : patch?.gone ? null : hit.receipt && { ...hit.receipt, ...patch?.receipt })
  })
  // Nodes may answer a batch in any order.
  return Response.json(reply.reverse())
}
const BEFORE = 'on the state before its block, which an earlier transaction in that block may have changed, it'
const ask = (tx_hash, chain) => tx.run(direct({ tx_hash, chain }))
const full = more => ({ topic: 'transaction', tx_hashes: [], chains: [], asks: [], unit: 'none', claims: [], token_claims: [], wallets: [], compare: [], ...more })
const claim = (field, value, unit = null, op = 'is', tx_hash = null) => ({ tx_hash, field, op, value, unit })
test.beforeEach(reset)

test('the six graded fields come first and token_transfers last', () => {
  assert.deepEqual(fields.slice(0, 6), ['tx_hash', 'status', 'from', 'to', 'block_number', 'value_eth'])
  assert.equal(fields.at(-1), 'token_transfers')
})
test('a plain transfer', async () => {
  const h = put('ethereum', { value: hex(1234567890123456789n) }), r = await ask(h.toUpperCase().replace('0X', '0x'), 'Ethereum mainnet')
  assert.deepEqual([r.tx_hash, r.status, r.from, r.to, r.block_number, r.value_eth, r.value_wei, r.fee_eth, r.gas_used, r.confirmations, r.timestamp], [h, 'confirmed', A, B, 19000000, 1.2345678901234567, '1234567890123456789', 0.00042, 21000, 10, '2023-11-14T22:13:20.000Z'])
  assert.match(r.answer, /1\.234567890123456789 ETH/)
  for (const f of fields) assert.ok(Object.hasOwn(r, f), f)
})
test('reverted: value not moved, fee still paid, the reason from a replay', async () => {
  const r = await ask(put('ethereum', {}, { status: '0x0' }), 'eth')
  assert.deepEqual([r.status, r.value_eth, r.fee_eth], ['reverted', 1, 0.00042])
  assert.match(r.answer, /not moved.*too little received/)
  assert.match((await ask(put('ethereum', { gas: hex(21000) }, { status: '0x0' }), 'eth')).answer, /whole gas limit/)
})
test('contract creation, also when a node writes an empty recipient', async () => {
  for (const to of [null, '']) {
    const r = await ask(put('ethereum', { to }, { to: null, contractAddress: C }), 'eth')
    assert.deepEqual([r.to, r.contract_created], [null, C]); assert.match(r.answer, new RegExp(`created contract ${C}`))
  }
  const failed = await ask(put('ethereum', { to: null }, { to: null, contractAddress: C, status: '0x0' }), 'eth')
  assert.deepEqual([failed.to, failed.contract_created], [null, null])
})
test('pending', async () => {
  const r = await ask(put('ethereum', { blockNumber: null }), 'eth')
  assert.deepEqual([r.status, r.block_number, r.gas_used, r.from], ['pending', null, null, A])
})

test('one null does not make a hash unknown; two full nodes do', async () => {
  world.faulty['mainnet.rpc.sentio.xyz'] = world.faulty['ethereum-public.nodies.app'] = world.faulty['ethereum-rpc.publicnode.com'] = 'null'
  const none = await ask(H(1), 'eth'); assert.equal(none.status, 'not_found'); assert.match(none.answer, /^Not found: no transaction .* was found on Ethereum/)
})
test('one find against two or more denials settles nothing', async () => {
  for (const liar of ETH_HOSTS) for (const kind of ['null', 'pending']) {
    reset(); const h = put('ethereum')
    for (const n of ETH_HOSTS) if (n !== liar) kind === 'null' ? world.faulty[n] = 'null' : world.patch[n] = { tx: { blockNumber: null, blockHash: null }, gone: true }
    const r = await tx.run(full({ tx_hashes: [h], chains: ['eth'], claims: [claim('status', 'success')] })); assert.equal(r.status, 'cannot_determine', `${liar} ${kind}: ${r.answer}`); assert.doesNotMatch(r.answer, /^Yes/); assert.match(r.answer, /disagree/)
  }
  reset(); world.faulty[ETH_HOSTS[0]] = 'null'; world.faulty[ETH_HOSTS[1]] = 'down'
  const one = await ask(put('ethereum'), 'eth'); assert.equal(one.status, 'confirmed'); assert.match(one.answer, /Only one node could confirm/)
  reset(); world.faulty[ETH_HOSTS[0]] = 'null'; assert.equal((await ask(put('ethereum'), 'eth')).status, 'confirmed', 'two against one')
})
test('a node fault is never "not found"', async () => {
  for (const f of Object.keys(IDS)) world.faulty[f] = 'down'
  const r = await ask(H(2), 'eth'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /^Ethereum.* could not be checked just now/); assert.doesNotMatch(r.answer, /found on Ethereum/)
  world.faulty['mainnet.rpc.sentio.xyz'] = 'null'; world.faulty['ethereum-rpc.publicnode.com'] = 'archive'
  assert.doesNotMatch((await ask(H(3), 'eth')).answer, /found on Ethereum/)
})
const POLYGON = ['matic.rpc.sentio.xyz', 'api.blockvectra.com', 'polygon-bor-rpc.publicnode.com']
test('slow, refusing and wrong nodes do not stop a lookup while one good node is left', async () => {
  for (const good of POLYGON) for (const fault of ['hang', 'down']) {
    reset(); for (const n of POLYGON) if (n !== good) world.faulty[n] = fault
    const h = put('polygon'), r = await ask(h, 'polygon'); assert.equal(r.status, 'confirmed', `${good} left, others ${fault}: ${r.answer}`)
  }
})
test('a hang and a refusal at once', async () => {
  Object.assign(world.faulty, { [POLYGON[0]]: 'hang', [POLYGON[1]]: 'http429' })
  assert.equal((await ask(put('polygon'), 'polygon')).status, 'confirmed')
})
test('a node that is busy at first is asked again', async () => {
  for (const n of POLYGON) world.faulty[n] = 2
  const r = await ask(put('polygon'), 'polygon'); assert.equal(r.status, 'confirmed', r.answer)
})
test('nodes that all hang end in "could not be checked", in time', async () => {
  for (const n of [...POLYGON]) world.faulty[n] = 'hang'
  const t = Date.now(), r = await ask(H(6), 'polygon'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /^Polygon PoS could not be checked/); assert.ok(Date.now() - t < 1500)
})
test('ten lookups at once share their requests, with one node hanging and one refusing', async () => {
  Object.assign(world.faulty, { [POLYGON[0]]: 'hang', [POLYGON[2]]: 'http429' })
  const all = Array.from({ length: 10 }, () => put('polygon')), got = await Promise.all(all.map(h => ask(h, 'polygon')))
  assert.deepEqual(got.map(r => [r.tx_hash, r.status]), all.map(h => [h, 'confirmed']))
  assert.ok(world.requests[POLYGON[1]] <= 10, `${world.requests[POLYGON[1]]} requests`)
})
test('nodes that forget old transactions do not count towards "not found"', async () => {
  world.faulty['api.blockvectra.com'] = 'down'
  assert.doesNotMatch((await ask(H(4), 'polygon')).answer, /found on Polygon/)
})
test('nodes that disagree: the majority wins, a tie gives nothing', async () => {
  world.patch['mainnet.rpc.sentio.xyz'] = { receipt: { blockHash: H(5) } }
  assert.equal((await ask(put('ethereum'), 'eth')).status, 'confirmed')
  world.faulty['ethereum-public.nodies.app'] = 'down'
  const r = await ask(put('ethereum'), 'eth'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /disagree/)
})
test('a transaction whose receipt no node gives', async () => {
  const h = put('ethereum'); world.txs[`ethereum:${h}`].receipt = null
  const r = await ask(h, 'eth'); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /whether it succeeded is not known/)
})

test('chain: searched, wrong, uncovered', async () => {
  const h = put('polygon'), found = await ask(h); assert.equal(found.chain, 'polygon'); assert.match(found.answer, /succeeded on Polygon PoS.*value 1 POL/)
  const strayed = await ask(h, 'ethereum'); assert.equal(strayed.status, 'confirmed'); assert.match(strayed.answer, /^Confirmed: .* This transaction is on Polygon PoS; it was not found on Ethereum\. An arrival on another chain would be a different transaction\./)
  const other = await ask(h, 'Avalanche'); assert.equal(other.status, 'cannot_determine'); assert.match(other.answer, /^Avalanche is not covered.*does exist on Polygon/)
})
test('Sepolia is found when asked for as Ethereum, by name, chain id or not named', async () => {
  const h = put('sepolia', { value: hex(1234567890123456789n), blockNumber: 12200597 })
  const r = await ask(h, 'ethereum')
  assert.deepEqual([r.status, r.chain, r.from, r.to, r.block_number, r.value_eth], ['confirmed', 'sepolia', A, B, 12200597, 1.2345678901234567])
  assert.match(r.answer, /^Confirmed:/); assert.match(r.answer, /succeeded on the Sepolia testnet, not on Ethereum mainnet/); assert.match(r.answer, /its coin is test ETH/); assert.doesNotMatch(r.answer, /succeeded on Ethereum\b/)
  assert.match(r.source, /^https:\/\/sepolia\.etherscan\.io\/tx\//); assert.ok(SEPOLIA.filter(n => world.requests[n] > 0).length >= 2)
  for (const chain of [undefined, 'sepolia', 'Sepolia testnet', 'Ethereum Sepolia', '11155111', '0xaa36a7', 'eip155:11155111', 'chain id 11155111', 'https://sepolia.etherscan.io']) {
    const got = await ask(h, chain)
    assert.deepEqual([got.status, got.chain, got.block_number], ['confirmed', 'sepolia', 12200597], chain)
    assert.match(got.answer, /^Confirmed:.*Sepolia testnet.*not on Ethereum mainnet.*test ETH/, chain)
  }
  assert.equal(tx.check(full({ tx_hashes: [h], chains: ['sepolia'] }), `${h} on Sepolia`), null)
  assert.match(tx.check(full({ tx_hashes: [h], chains: ['sepolia'] }), `${h} on Ethereum`), /chain sepolia/)
})
test('a mainnet transaction is answered as before, without asking Sepolia', async () => {
  const r = await ask(put('ethereum'), 'ethereum'); assert.equal(r.chain, 'ethereum'); assert.match(r.answer, /^Confirmed: the transaction succeeded on Ethereum in block 19000000/)
  const open = await ask(put('ethereum')); assert.equal(open.chain, 'ethereum'); assert.match(open.answer, /^Confirmed: the transaction succeeded on Ethereum in block 19000000/)
  for (const n of SEPOLIA.filter(h => h !== 'api.blockvectra.com')) assert.equal(world.requests[n], undefined, n)
})
test('Sepolia reverted and pending keep their status word and testnet notice', async () => {
  const bad = await ask(put('sepolia', {}, { status: '0x0' }), 'ethereum')
  assert.deepEqual([bad.status, bad.chain, bad.value_eth], ['reverted', 'sepolia', 1]); assert.match(bad.answer, /^Reverted:.*Sepolia testnet, not on Ethereum mainnet.*test ETH/)
  const open = await ask(put('sepolia', { blockNumber: null }, null), 'ethereum')
  assert.deepEqual([open.status, open.chain, open.block_number], ['pending', 'sepolia', null]); assert.match(open.answer, /^Pending:.*Sepolia testnet, not on Ethereum mainnet.*test ETH/)
})
test('not_found is only said after Sepolia is checked; an unread Sepolia leaves it open', async () => {
  const none = await ask(H(70), 'ethereum')
  assert.equal(none.status, 'not_found'); assert.match(none.answer, /was found on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Sepolia: at least two nodes/)
  reset(); for (const n of SEPOLIA) world.faulty[n] = 'down'
  const open = await ask(H(71), 'ethereum'); assert.equal(open.status, 'cannot_determine'); assert.match(open.answer, /Sepolia could not be checked just now/); assert.doesNotMatch(open.answer, /BNB Smart Chain, Sepolia: at least two nodes/)
  reset(); for (const n of SEPOLIA) world.faulty[n] = 'down'
  const unread = await ask(H(72)); assert.equal(unread.status, 'cannot_determine'); assert.match(unread.answer, /Sepolia could not be checked just now/); assert.doesNotMatch(unread.answer, /Sepolia: at least two nodes/)
})
test('a Sepolia transaction never gives a plain Yes to a question about Ethereum', async () => {
  const h = put('sepolia', { input: '0xa9059cbb', gas: hex(100000) }, { gasUsed: hex(60000), logs: moves([USDT, 5000000n]) })
  world.tokens[USDT] = { symbol: 'USDT', decimals: 6 }
  for (const f of [
    full({ tx_hashes: [h], chains: ['ethereum'], claims: [claim('status', 'success')] }),
    full({ tx_hashes: [h], chains: ['Ethereum'], claims: [claim('value', '1', 'ETH')] }),
    full({ tx_hashes: [h], claims: [claim('status', 'success'), claim('value', '1', 'ETH')], token_claims: [token({ symbol: 'USDT', amount: '5' })] })
  ]) {
    const r = await tx.run(f)
    assert.notEqual(verdict(r), 'yes', r.answer); assert.match(r.answer, /^Confirmed:/); assert.match(r.answer, /Sepolia testnet, not on Ethereum mainnet/); assert.match(r.answer, /test ETH/)
    assert.equal(r.chain, 'sepolia'); assert.equal(r.status, 'confirmed'); assert.equal(r.block_number, 19000000)
  }
  const moves5 = await tx.run(full({ tx_hashes: [h], chains: ['sepolia'], claims: [claim('value', '1', 'ETH')], token_claims: [token({ symbol: 'USDT', amount: '5' })] }))
  assert.match(moves5.answer, /value is 1 test ETH/i); assert.match(moves5.answer, /5 USDT/); assert.notEqual(verdict(moves5), 'yes')
})
test('a Sepolia node that gives the transaction but no receipt does not stop two others confirming', async () => {
  world.patch[SEPOLIA[3]] = { gone: true }
  const r = await ask(put('sepolia'), 'ethereum'); assert.equal(r.status, 'confirmed'); assert.doesNotMatch(r.source, /publicnode/); assert.match(r.source, / and /)
})
test('an unprotected transaction can be on several chains, whatever chain id a node adds', async () => {
  const h = put('ethereum', { type: '0x0', v: '0x1b' }), t = world.txs[`ethereum:${h}`]; world.txs[`bnb:${h}`] = { ...t, tx: { ...t.tx, chainId: '0x38' } }
  const r = await ask(h); assert.equal(r.chain, 'ethereum'); assert.match(r.answer, /also exists on BNB Smart Chain/)
  assert.equal((await ask(h, '56')).chain, 'bnb')
})
for (const [said, want] of [['eth', 'ethereum'], ['Ethereum mainnet', 'ethereum'], ['ETH-mainnet', 'ethereum'], ['1', 'ethereum'], ['matic', 'polygon'], ['Polygon PoS', 'polygon'], ['137', 'polygon'], ['0x89', 'polygon'], ['eip155:137', 'polygon'], ['chain id 137', 'polygon'], ['arbitrum one', 'arbitrum'], ['arbitrum-one', 'arbitrum'], ['42161', 'arbitrum'], ['Base', 'base'], ['OP Mainnet', 'optimism'], ['BSC', 'bnb'], ['Binance Smart Chain', 'bnb'], ['https://polygonscan.com', 'polygon'], ['https://etherscan.io', 'ethereum'],
  ['Sepolia', 'sepolia'], ['sepolia', 'sepolia'], ['Sepolia testnet', 'sepolia'], ['Ethereum Sepolia', 'sepolia'], ['eth sepolia', 'sepolia'], ['11155111', 'sepolia'], ['0xaa36a7', 'sepolia'], ['eip155:11155111', 'sepolia'], ['chain id 11155111', 'sepolia'], ['https://sepolia.etherscan.io', 'sepolia'],
  ['Arbitrum Nova', 'Arbitrum Nova'], ['Polygon zkEVM', 'Polygon zkEVM'], ['Base Sepolia', 'Base Sepolia'], ['Ethereum Classic', 'Ethereum Classic'], ['opBNB', 'opBNB'], ['43114', 'Avalanche'], ['solana mainnet-beta', 'solana mainnet-beta'], ['unknown', null], ['EVM', null]
]) test(`chainOf: ${said}`, () => assert.equal(chainOf(said), want))

test('malformed input', async () => {
  assert.match((await ask(A, 'eth')).answer, /but an address/)
  for (const h of ['0x123', H(9) + '0', '0x' + 'zz'.repeat(32), 'hello']) assert.equal((await ask(h, 'eth')).status, 'invalid_input', h)
  assert.equal((await ask('5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzr', 'solana')).status, 'cannot_determine')
  assert.equal((await tx.run(full())).status, 'cannot_determine')
  assert.equal((await tx.run(full({ topic: 'other' }))).status, 'invalid_input')
  assert.equal(direct({ chain: 'eth' }), null); assert.equal(direct({ tx_hash: ' ' }), null)
})
test('a link and a hash without 0x', async () => {
  const h = put('polygon')
  assert.equal((await ask(`https://polygonscan.com/tx/${h}`)).chain, 'polygon'); assert.equal((await ask(h.slice(2), 'matic')).tx_hash, h)
})

test('before Byzantium: known from the gas, from a node that says, or not at all', async () => {
  const old = { blockNumber: 2000000, type: '0x0' }
  assert.equal((await ask(put('ethereum', old, { status: undefined, root: H(1) }), 'eth')).status, 'confirmed')
  const h = put('ethereum', { ...old, gas: hex(21000) }, { status: undefined, root: H(1) }), r = await ask(h, 'eth')
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /cannot be known from its receipt.*Byzantium/); assert.equal(r.block_number, undefined)
  world.patch['ethereum-public.nodies.app'] = { receipt: { status: '0x0' } }
  assert.equal((await ask(put('ethereum', { ...old, gas: hex(21000) }, { status: undefined, root: H(1) }), 'eth')).status, 'reverted')
})

test('fees: everything the sender paid', () => {
  const r = { gasUsed: hex(100000), effectiveGasPrice: hex(10) }, blob = { ...r, type: '0x3', blobGasUsed: hex(131072), blobGasPrice: hex(3) }
  assert.equal(feeOf('ethereum', {}, r).wei, 1000000n)
  assert.equal(feeOf('ethereum', {}, blob).wei, 1000000n + 393216n)
  assert.equal(feeOf('ethereum', {}, { ...blob, blobGasPrice: undefined }), null)
  assert.equal(feeOf('base', {}, { ...r, type: '0x2', l1Fee: hex(500), blobGasUsed: hex(9999), daFootprintGasScalar: '0x94' }).wei, 1000500n)
  assert.equal(feeOf('optimism', {}, { ...r, l1Fee: hex(500), operatorFeeScalar: hex(2000000), operatorFeeConstant: hex(7) }).wei, 1000500n + 200007n)
  assert.equal(feeOf('optimism', {}, { ...r, l1Fee: hex(500), operatorFeeScalar: hex(2), daFootprintGasScalar: '0x190' }).wei, 1000500n + 20000000n)
  assert.equal(feeOf('optimism', { gasPrice: hex(4) }, { gasUsed: hex(10), l1Fee: hex(500) }).wei, 540n)
  assert.equal(feeOf('base', {}, { ...r, type: '0x2' }), null)
  assert.equal(feeOf('base', {}, { ...r, type: '0x7e' }).wei, 0n)
  assert.match(feeOf('arbitrum', {}, { ...r, type: '0x69' }).note, /submission/)
})

const log = (token, topics, data) => ({ address: token, topics, data: '0x' + data })
test('token transfers of every standard', () => {
  const [erc20, nft, old, single, one, two] = transfersIn([
    log(T, [TRANSFER, '0x' + word(A), '0x' + word(B)], word(5)), log(T, [TRANSFER, '0x' + word(A), '0x' + word(B), H(77)], ''), log(T, [TRANSFER], word(A) + word(B) + word(9)),
    log(T, ['0xc3d58168' + '0'.repeat(56), H(C), H(A), H(B)], word(3) + word(4)), log(T, ['0x4a39dc06' + '0'.repeat(56), H(C), H(A), H(B)], word(64) + word(160) + word(2) + word(11) + word(12) + word(2) + word(1) + word(6)), log(T, ['0x' + '9'.repeat(64)], word(1)), log(T, [], '')])
  assert.deepEqual([erc20.from, erc20.to, erc20.raw, erc20.id], [A, B, 5n, undefined])
  assert.deepEqual([nft.raw, nft.id, old.raw, old.loose, single.raw, single.id], [1n, 77n, 9n, true, 4n, 3n])
  assert.deepEqual([one.id, one.raw, two.id, two.raw], [11n, 1n, 12n, 6n])
})
test('odd decimals and symbols', async () => {
  const token = i => '0x' + String(i).repeat(40), move = (i, n) => log(token(i), [TRANSFER, H(A), H(B)], word(n))
  world.tokens = { [token(1)]: { symbol: 'USDC', decimals: 6 }, [token(2)]: { raw: '0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0'), decimals: 18 }, [token(3)]: { symbol: 'GUSD', decimals: 2 }, [token(4)]: { symbol: 'WHOLE', decimals: 0 }, [token(5)]: { symbol: 'NODEC' }, [token(6)]: { symbol: 'Visit http://x.y\nnow and claim', decimals: 24 } }
  const h = put('ethereum', {}, { logs: [move(1, 1500000n), move(2, 10n ** 30n + 1n), move(3, 12345n), move(4, 7n), move(5, 99n), move(6, 1n)] }), r = await ask(h, 'eth')
  assert.deepEqual(r.token_transfers.map(t => [t.amount, t.symbol]), [['1.5', 'USDC'], ['1000000000000.000000000000000001', 'MKR'], ['123.45', 'GUSD'], ['7', 'WHOLE'], ['99', 'NODEC'], ['0.000000000000000000000001', 'Visit http://x.ynow']])
  assert.equal(r.token_transfers[4].raw_units, true)
  assert.match(r.answer, /It holds 6 token transfers\./); assert.match((await tx.run(full({ tx_hashes: [h], chains: ['eth'] }))).answer, /Token transfers \(6\): 1\.5 USDC \(contract 0x1{40}\) from .*and 3 more/)
})

for (const [said, want] of [['1.5', '1.5'], ['1,234.5', '1234.5'], ['1.234,5', '1234.5'], ['0,5', '0.5'], ['1,234', '1234'], ['1.234', '1.234'], ['0,500', '0.500'], ['.25', '0.25'], ['5 ETH', '5'], ['1e18', '1000000000000000000'], ['19 million', '19000000'], ['0x10', '16'], ['1 000 000', '1000000'], ['123456789012345678901', '123456789012345678901']]) test(`decimal: ${said}`, () => { const [d, p] = decimal(said); assert.equal(units(d, p), units(...(([a, b = '']) => [BigInt(a + b), b.length])(want.split('.')))) })

const moves = (...list) => list.map(([token, n, from = A, to = B]) => log(token, [TRANSFER, H(from), H(to)], word(n)))
const token = more => ({ tx_hash: null, symbol: null, amount: null, from: null, to: null, ...more })
// Runs a reading as the server does: checked against the question first. The verdict is 'yes', 'no' or 'facts'.
const reply = async (q, more) => { const f = full(more); assert.equal(tx.check(f, q), null, q); return tx.run(f) }
const verdict = r => /^Yes[:,]/.test(r.answer) ? 'yes' : /^No:/.test(r.answer) ? 'no' : 'facts'
const said = async (h, claims, more) => { const list = [claims].flat(), t = list.filter(c => 'symbol' in c), c = list.filter(c => 'field' in c), hs = [h].flat(); return reply([hs.join(' '), ...c.map(c => [c.op, c.value, c.unit].join(' ')), ...t.map(t => [t.amount, t.symbol, t.from, t.to].join(' ')), more?.words].join(' ; '), { tx_hashes: hs, claims: c, token_claims: t, ...more?.f }) }
const CALL = { input: '0xa9059cbb', gas: hex(100000) }, CALLED = { gasUsed: hex(60000) }
const plainly = (t = {}, r = {}) => put('ethereum', t, r), called = (t = {}, r = {}) => put('ethereum', { ...CALL, ...t }, { ...CALLED, ...r })

test('which kinds of claim can give yes, no or only facts', async () => {
  // claim that fits, claim that does not, then the answers: fits / misses in a plain payment, fits / misses in a contract call.
  const usdt = more => token({ symbol: 'USDT', amount: '5', ...more }), logs = moves([USDT, 5000000n]), failed = { status: '0x0' }
  const rows = [
    ['status', claim('status', 'success'), claim('status', 'failed'), 'yes no yes no'], ['status, negated', claim('status', 'failed', null, 'is_not'), claim('status', 'success', null, 'is_not'), 'yes no yes no'], ['status, other word', claim('status', 'stuck'), claim('status', 'dropped'), 'facts facts facts facts'],
    ['sender', claim('from', A), claim('from', C), 'yes no yes no'], ['recipient', claim('to', B), claim('to', C), 'yes no yes facts'], ['recipient, shortened', claim('to', '0xb2b2...b2b2'), claim('to', '0xc3c3...c3c3'), 'facts facts facts facts'], ['recipient by name', claim('to', 'vitalik.eth'), claim('to', 'Binance'), 'facts facts facts facts'],
    ['value', claim('value', '1', 'ETH'), claim('value', '5', 'ETH'), 'yes no yes facts'], ['value, bounded', claim('value', '0.5', 'ETH', 'more_than'), claim('value', '2', 'ETH', 'at_least'), 'yes no yes facts'], ['value, about', claim('value', '1', 'ETH', 'about'), claim('value', '1.02', 'ETH', 'about'), 'yes facts yes facts'], ['value, denied', claim('value', '5', 'ETH', 'is_not'), claim('value', '1', 'ETH', 'is_not'), 'facts facts facts facts'],
    ['value without a unit', claim('value', '1'), claim('value', '1000000000000000000'), 'yes facts yes facts'], ['value in another coin', claim('value', '1', 'POL'), claim('value', '5', 'USD'), 'facts facts facts facts'], ['value, in words', claim('value', '1 million', 'wei'), claim('value', '2 million', 'wei'), 'facts facts facts facts'],
    ['fee', claim('fee', '0.00042', 'ETH'), claim('fee', '0.1', 'ETH'), 'yes no'], ['gas used', claim('gas_used', '21,000'), claim('gas_used', '5'), 'yes facts'], ['gas price', claim('gas_price', '20', 'gwei'), claim('gas_price', '5', 'gwei'), 'yes facts yes facts'], ['block', claim('block', '19000000'), claim('block', '5'), 'yes facts yes facts'], ['nonce', claim('nonce', '7'), claim('nonce', '8'), 'yes facts yes facts'],
    ['time', claim('timestamp', '2023-11-14T22:13', 'UTC'), claim('timestamp', '2023-11-15'), 'facts facts facts facts'], ['time, bounded', claim('timestamp', '2023', null, 'at_least'), claim('timestamp', '2023', null, 'less_than'), 'facts facts facts facts'], ['confirmations', claim('confirmations', '2'), claim('confirmations', '11'), 'yes facts yes facts'], ['contract created', claim('contract_created', 'no'), claim('contract_created', 'yes'), 'facts facts facts facts']]
  for (const [name, fits, misses, want] of rows) {
    const got = [], w = want.split(' '); for (const make of [plainly, called].slice(0, w.length / 2)) for (const c of [fits, misses]) got.push(verdict(await said(make(), c)))
    assert.equal(got.join(' '), want, name)
  }
  const tokens = [['fits', usdt({ to: B }), 'yes'], ['amount', usdt({ amount: '6' }), 'facts'], ['recipient', usdt({ to: C }), 'facts'], ['no name', usdt({ symbol: null }), 'facts'], ['another token', usdt({ symbol: 'WETH' }), 'facts'], ['by address', usdt({ symbol: USDT }), 'yes'], ['full name', usdt({ symbol: 'Tether' }), 'yes'], ['shortened', usdt({ to: '0xb2b2...b2b2' }), 'facts'], ...['dollars', 'USDT tokens', 'USDT-ERC20', 'USD'].map(symbol => [symbol, usdt({ symbol }), 'facts'])]
  for (const [name, c, want] of tokens) assert.equal(verdict(await said(called({}, { logs }), c)), want, name)
  // No kind but the status itself gives a yes on a failed or pending transaction, or on one node's word.
  for (const [name, c] of rows) for (const h of [plainly({}, failed), put('ethereum', { blockNumber: null }, null)]) if (!name.startsWith('status')) assert.notEqual(verdict(await said(h, c)), 'yes', name)
  for (const n of ['mainnet.rpc.sentio.xyz', 'ethereum-rpc.publicnode.com']) world.faulty[n] = 'down'
  const lone = plainly({}, {}); for (const [name, fits, misses] of rows) for (const c of [fits, misses]) assert.equal(verdict(await said(lone, c, { f: { chains: ['ethereum'] }, words: 'ethereum' })), 'facts', name)
})
test('payments made inside a contract call are not denied', async () => {
  const pay = [claim('value', '5', 'ETH'), claim('to', C)]
  for (const h of [called({ value: '0x0' }), plainly({ value: '0x0' }, { gasUsed: hex(48000) })]) { const r = await said(h, pay); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /inside a contract call is not visible here/) }
  assert.equal(verdict(await said(called({ input: '0x' + word(C) }), claim('from', C))), 'facts', 'the wallet stands in the call')
  assert.equal(verdict(await said(called({ value: hex(ETH) }, { logs: [log('0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', ['0xe1fffcc4' + '0'.repeat(56), H(A)], word(ETH))] }), token({ symbol: 'WETH', amount: '1', to: A }))), 'facts', 'wrapping')
})
test('split payments, sums, ids and figures that no claim covers', async () => {
  const split = called({}, { logs: moves([USDT, 600000000n], [USDT, 400000000n]) })
  for (const amount of ['1000', '600']) assert.equal(verdict(await said(split, token({ symbol: 'USDT', amount, to: B }))), 'facts', amount)
  const [p, q] = [plainly(), plainly({ value: hex(2n * ETH) })]; assert.equal(verdict(await said([p, q], claim('value', '3', 'ETH'))), 'facts'); assert.equal(verdict(await said([p, q], claim('gas_used', '21000'))), 'yes')
  assert.equal(verdict(await said([p, q], claim('value', '9', 'ETH', 'is', p))), 'facts')
  const nft = called({}, { logs: [log(T, [TRANSFER, H(A), H(B), H(77)], '')] }); world.tokens[T] = { symbol: 'APE' }
  assert.equal(verdict(await said(nft, token({ symbol: 'APE', amount: '1', to: B }), { words: '#77' })), 'facts'); assert.equal(verdict(await said(nft, claim('from', A), { words: 'token 78' })), 'facts'); assert.match((await said(nft, claim('from', A))).answer, /NFT id 77/)
  assert.equal(verdict(await said(called({}, { logs: moves([USDT, 1203455000000n]) }), token({ symbol: 'USDT', amount: '1.2 million' }))), 'facts')
})
test('every hash in the question has to be found and to have succeeded', async () => {
  const ok = Array.from({ length: 5 }, () => plainly()), bad = plainly({}, { status: '0x0' }), five = claim('value', '1', 'ETH'), did = claim('status', 'success')
  assert.equal(verdict(await said([ok[0], bad], [claim('value', '1', 'ETH', 'is', ok[0])])), 'facts'); assert.equal(verdict(await said([ok[0], bad], did)), 'facts'); assert.equal(verdict(await said(ok.slice(0, 2), did)), 'yes')
  assert.equal(verdict(await said(ok, did)), 'facts', 'one not looked up'); assert.equal(verdict(await said([ok[0], H(9)], did)), 'facts', 'one not found'); assert.equal(verdict(await said([ok[0], ok[1].slice(0, 50)], did)), 'facts', 'one cut short')
  for (const words of [ok[1], ok[1].slice(0, 20), ok[1].slice(0, 10) + '…', ok[1].slice(2)]) assert.equal(verdict(await said(ok[0], did, { words })), 'facts', words)
  const r = await said(bad, five); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /^The transaction failed and moved nothing/); assert.equal(verdict(await said(bad, [claim('status', 'failed'), five])), 'facts'); assert.match((await said(bad, [claim('status', 'failed'), claim('from', A)])).answer, /^It failed; /)
})
test('words that change a claim and are missing from the reading leave facts only', async () => {
  const paid = called({}, { logs: moves([USDT, 1500000000n]) }), usdt = token({ symbol: 'USDT', amount: '1500' }), h = plainly(), did = claim('status', 'success'), go = (h, q, more) => reply(h + ' ' + q, { tx_hashes: [h], ...more })
  assert.equal(verdict(await go(paid, 'did it pay 1500 USDT', { token_claims: [usdt] })), 'yes'); assert.equal(verdict(await go(paid, 'did it pay exactly 1500 USDT', { token_claims: [usdt] })), 'yes')
  for (const w of ['more than 1500', 'over 1500', 'less than 1500', 'under 1500', 'at least 1500', 'only 1500', 'about 1500', '~1500', 'mehr als 1500', 'mindestens 1500', 'nur 1500', 'etwa 1500', 'plus de 1500', 'au moins 1500', 'seulement 1500', 'más de 1500', 'al menos 1500', 'solo 1500', 'mais de 1500', 'pelo menos 1500', 'più di 1500', 'almeno 1500', 'больше 1500', 'не менее 1500', 'только 1500', '超过 1500', '至少 1500', '只有 1500', '約 1500', '1500 以上', 'en az 1500', 'meer dan 1500', 'co najmniej 1500']) { const r = await go(paid, w + ' USDT', { token_claims: [usdt] }); assert.equal(verdict(r), 'facts', w); assert.match(r.answer, /is not judged here/) }
  for (const w of ['yesterday', 'today', 'last week', '3 days ago', 'gestern', 'heute', 'letzte Woche', 'hier soir', 'aujourd’hui', 'ayer', 'hoy', 'ontem', 'ieri', 'вчера', '昨天', '昨日', 'dün', 'gisteren', 'wczoraj']) for (const c of [did, claim('status', 'failed')]) { const r = await go(h, 'is it ' + w, { claims: [c] }); assert.equal(verdict(r), 'facts', w); assert.match(r.answer, /^It was mined at 2023-11-14 22:13:20 UTC\. It succeeded\. Transaction /) }
  for (const w of ['finalized', 'final', 'settled', 'irreversible', 'endgültig', 'définitive', 'irreversível', 'окончательно', '最终确认', '不可逆', 'kesinleşti']) for (const c of [did, claim('status', 'failed')]) { const r = await go(h, 'is it ' + w, { claims: [c] }); assert.equal(verdict(r), 'facts', w); assert.match(r.answer, /^It succeeded\. Whether that matches the question is not judged here\./) }
  for (const w of ['did it finally go through?', 'War die Transaktion hier erfolgreich?', '合约 调用 成功 了 吗', 'a question about this one']) assert.equal(verdict(await go(h, w, { claims: [did] })), 'yes', w)
  assert.doesNotMatch((await go(h, 'what happened yesterday?')).answer, /is not judged here/); assert.doesNotMatch((await said(called({}, { status: '0x0' }), claim('value', '5', 'ETH'))).answer, /inside a contract call/)
  assert.equal(verdict(await go(h, 'only 2 confirmations?', { claims: [claim('confirmations', '2')] })), 'facts'); assert.equal(verdict(await go(h, 'exactly 2 confirmations?', { claims: [claim('confirmations', '2')] })), 'facts')
  assert.equal(verdict(await go(h, 'more than 0.5 ETH?', { claims: [claim('value', '0.5', 'ETH', 'more_than')] })), 'yes'); assert.equal(verdict(await go(h, 'more than 2 ETH?', { claims: [claim('value', '2', 'ETH', 'more_than')] })), 'no'); assert.equal(verdict(await go(h, 'more than 1 ETH?', { claims: [claim('value', '1', 'ETH')] })), 'facts')
  assert.equal(verdict(await go(h, 'before 2023-11-14?', { claims: [claim('timestamp', '2023-11-14')] })), 'facts'); assert.equal(verdict(await go(plainly({ value: hex(2134n * 10n ** 15n) }), 'exactly 2.1 ETH', { claims: [claim('value', '2.1', 'ETH')] })), 'facts')
})
test('a hash sent as a field gets the status in the word of its field first, then block, sender, recipient and value', async () => {
  const r = await ask(put('ethereum'), 'eth'); assert.match(r.answer, new RegExp(`^Confirmed: the transaction succeeded on Ethereum in block 19000000 at [^,]+ UTC, from ${A} to ${B}, value 1 ETH\\.`)); assert.doesNotMatch(r.answer, /Fee|gas|confirmations/)
  assert.match((await ask(put('ethereum', {}, { status: '0x0' }), 'eth')).answer, /^Reverted: the transaction failed on Ethereum in block 19000000 .*value 1 ETH \(not moved\)\./)
  assert.match((await ask(put('ethereum', { blockNumber: null }), 'eth')).answer, /^Pending: the transaction is not in a block yet on Ethereum, from /)
  const many = await ask(put('ethereum', {}, { logs: [log(T, [TRANSFER, H(A), H(B)], word(5)), log(T, [TRANSFER, H(B), H(A)], word(6))] }), 'eth'); assert.match(many.answer, /It holds 2 token transfers\./); assert.equal(many.token_transfers.length, 2)
})
test('an arrival on another chain is not denied', async () => {
  const h = called({}, { logs: moves([USDC, 1500000000n]) }), usdc = token({ symbol: 'USDC', amount: '1500' })
  for (const chains of [['Arbitrum'], ['Ethereum', 'Arbitrum']]) { const r = await said(h, [usdc, claim('status', 'success')], { words: chains.join(' to '), f: { chains } }); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /^This transaction is on Ethereum[.;].* An arrival on another chain would be a different transaction\./) }
})
test('what happens inside a contract call is said to be out of sight', async () => {
  const go = async (h, more) => (await tx.run(full({ tx_hashes: [h], ...more }))).answer, note = /ETH moved inside a contract call is not visible here/, made = /A contract created inside a contract call is not visible here/
  for (const h of [called({ value: '0x0' }), called(), plainly({ value: '0x0' })]) assert.match(await go(h, { asks: ['value'] }), note)
  assert.match(await go(called(), { asks: ['value', 'status'] }), note); assert.doesNotMatch(await go(plainly(), { asks: ['value'] }), note); assert.doesNotMatch(await go(called({}, { status: '0x0' }), { asks: ['value'] }), note); assert.doesNotMatch(await go(called(), { asks: ['status'] }), note)
  for (const value of [C, 'yes']) assert.match(await go(called(), { claims: [claim('contract_created', value)] }), /^It is not itself a successful contract creation\. .*A contract created inside a contract call is not visible here/)
  assert.match(await go(called(), { asks: ['contract_created'] }), made); assert.doesNotMatch(await go(plainly(), { asks: ['contract_created'] }), made)
})
test('a fee in gwei may be the gas price', async () => {
  for (const v of ['20', '1']) { const r = await said(plainly(), claim('fee', v, 'gwei')); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /^The fee is 420000 gwei \(0\.00042 ETH\), at a gas price of 20 gwei\./) }
  assert.equal(verdict(await said(plainly(), claim('fee', '420000', 'gwei'))), 'yes')
})
test('of several hashes, what failed or was not found comes first', async () => {
  const ok = plainly(), bad = plainly({}, { status: '0x0' }), gone = H(9), open = put('ethereum', { blockNumber: null }, null), s = h => h.slice(0, 10) + '…'
  for (const claims of [[], [claim('status', 'success')], [claim('value', '1', 'ETH')]]) for (const [other, words] of [[bad, 'failed and moved nothing'], [gone, 'was not found'], [open, 'is still pending']]) for (const pair of [[ok, other], [other, ok]]) { const r = await tx.run(full({ tx_hashes: pair, chains: ['eth'], claims })); assert.equal(verdict(r), 'facts'); assert.ok(r.answer.startsWith('Transaction ' + s(other) + ' ' + words), r.answer) }
})
test('a status that is asked is given without a caveat', async () => {
  assert.match((await said([plainly(), plainly({}, { status: '0x0' })], claim('from', C))).answer, /^No: 0x\w+… failed and moved nothing; the sender is/)
  for (const words of ['order 4451', '0x12345678', 'to 0xb2b2…b2b2']) { const r = await said(plainly(), claim('status', 'success'), { words }); assert.match(r.answer, /^It succeeded\. /, words); assert.doesNotMatch(r.answer, /is not judged here/) }
  assert.match((await said(plainly(), claim('status', 'success'), { words: '0x12345678' })).answer, /Another hash or address in the question was not looked up/); assert.match((await said(plainly(), claim('value', '1', 'ETH'), { words: 'order 4451' })).answer, /is not judged here/)
})
const OP = '0x49628fd1' + '0'.repeat(56), SAFE = '0x23428b18' + '0'.repeat(56), DONE = '0x442e715f' + '0'.repeat(56)
const op = (who, ok) => log(T, [OP, H(5), H(who), H(0)], word(1) + word(ok ? 1 : 0) + word(9) + word(9))
test('an operation that failed inside a transaction that succeeded', async () => {
  const did = claim('status', 'success'), one = called({}, { logs: [op(C, false)] }), itself = /^The transaction itself succeeded, but the operation inside it failed \(wallet 0xc3c3\w+\)[.;]/
  for (const logs of [[op(C, false)], [log(C, [SAFE], word(5) + word(0))], [log(C, [SAFE, H(5)], word(0))]]) for (const go of [h => said(h, did), h => said(h, claim('status', 'failed')), h => ask(h, 'eth'), h => tx.run(full({ tx_hashes: [h], chains: ['eth'], asks: ['status'] }))]) { const r = await go(called({}, { logs })); assert.match(r.answer, itself); assert.equal(r.status, 'confirmed') }
  const paid = await said(called({}, { logs: [op(C, false), ...moves([USDT, 5000000n])] }), token({ symbol: 'USDT', amount: '5' })); assert.equal(verdict(paid), 'facts'); assert.match(paid.answer, itself)
  assert.match((await said(called({}, { logs: [op(C, false), op(A, true), op(B, false)] }), did)).answer, /^The transaction itself succeeded, but 2 of the 3 operations inside it failed \(wallets 0xc3c3\w+ and 0xb2b2\w+\)\./)
  assert.match((await said(called({}, { logs: [log(C, [SAFE], word(5) + word(0)), log(A, [DONE], word(5) + word(0))] }), did)).answer, /but 1 of the 2 operations inside it failed/)
  for (const logs of [[op(C, true)], [log(C, [DONE], word(5) + word(0))], [log(C, [SAFE], '')], [log(C, [OP], '')]]) assert.equal(verdict(await said(called({}, { logs }), did)), 'yes')
  const r = await said([plainly(), one], did); assert.equal(verdict(r), 'facts'); assert.match(r.answer, new RegExp('^Transaction ' + one.slice(0, 10) + '… succeeded itself, but the operation inside it failed'))
})
test('a stated cause is confirmed only if it is the cause found', async () => {
  const other = plainly({}, { status: '0x0' }), gas = plainly({ gas: hex(21000) }, { status: '0x0' }), fell = claim('status', 'failed'), go = (h, words) => said(h, fell, { words })
  for (const words of ['Did it fail because it ran out of gas?', 'was it out of gas', 'failed due to slippage', 'Ist sie wegen zu wenig Gas fehlgeschlagen?', 'falló por falta de gas', '因为 gas 不足 失败']) { const r = await go(other, words); assert.equal(verdict(r), 'facts', words); assert.ok(r.answer.startsWith(`It failed. Replayed ${BEFORE} reverts with "too little received".`), r.answer); assert.equal(r.answer.split('too little received').length, 2) }
  for (const words of ['Did it fail because it ran out of gas?', 'because of slippage']) assert.match((await go(gas, words)).answer, /^It failed\. It used its whole gas limit, as a transaction that runs out of gas does, but so does one that hits an invalid instruction\./)
  assert.equal(verdict(await go(plainly(), 'fail because of gas')), 'no')
  // A cause can be named in any words, so a failure that was claimed is stated with the cause found, without a yes.
  for (const words of ['did it fail', 'why did it fail', 'Did it revert with TRANSFER_FROM_FAILED?', 'did it fail with error STF?']) { const r = await go(other, words); assert.equal(verdict(r), 'facts', words); assert.ok(r.answer.startsWith(`It failed. Replayed ${BEFORE} reverts with "too little received".`), r.answer) }
  assert.equal(verdict(await said(other, claim('status', 'success', null, 'is_not'), { words: 'did it not go through, with error STF?' })), 'facts'); assert.equal(verdict(await said(other, claim('status', 'success'), { words: 'did it go through?' })), 'no')
  world.mute = true
  assert.match((await go(plainly({}, { status: '0x0' }), 'because of slippage')).answer, /^It failed\. Why it failed is not in the receipt, and it could not be replayed just now\./)
  world.mute = false; world.replay = 'execution reverted'; assert.match((await go(plainly({}, { status: '0x0' }), 'because of slippage')).answer, /^It failed\. Why it failed is not in the receipt, and a replay did not show it\./)
  for (const [message, words] of [['out of gas', 'runs out of gas'], ['invalid opcode: INVALID', 'hits an invalid instruction']]) { world.replay = message; assert.match((await go(plainly({ gas: hex(21000) }, { status: '0x0' }), 'did it run out of gas')).answer, new RegExp(`^It failed\\. It used its whole gas limit, .* Replayed ${BEFORE} ${words}\\.`)) }
})
test('a replay is told only as far as it goes: agreed, one node, contradicted by the receipt, or silent', async () => {
  const why = async (replays, t = {}, r = {}) => { world.replays = Array.isArray(replays) ? Object.fromEntries(ETH_HOSTS.map((n, i) => [n, replays[i] ?? { error: { message: 'missing trie node' } }])) : Object.fromEntries(ETH_HOSTS.map(n => [n, replays])); return (await tx.run(full({ tx_hashes: [plainly(t, { status: '0x0', ...r })], claims: [claim('status', 'failed')] }))).answer.split(' Transaction 0x')[0] }
  const big = [{ gas: hex(5000000) }, { gasUsed: hex(60000) }], SILENT = 'It failed. Why it failed is not in the receipt, and a replay did not show it.', LOST = 'It failed. Why it failed is not in the receipt, and it could not be replayed just now.', says = (words, by = '') => `It failed. Replayed${by} ${BEFORE} ${words}.`, msg = s => 'execution reverted: ' + s
  for (const halt of ['out of gas', 'invalid opcode: INVALID', 'stack underflow (0 <=> 1)', 'VM execution error.', 'execution reverted']) { assert.equal(await why(halt, ...big), SILENT, halt); assert.equal(await why([halt], ...big), SILENT, halt) }
  assert.equal(await why([msg('no'), 'out of gas', msg('no')], ...big), says('reverts with "no"')); assert.equal(await why([msg('no')]), says('reverts with "no"', ' by one node only')); assert.equal(await why([msg('no'), 'execution reverted', 'execution reverted']), says('reverts with "no"', ' by one node only'), 'a bare revert hides no message'); assert.equal(await why([msg('no'), msg('yes')]), SILENT, 'two nodes differ'); assert.equal(await why([]), LOST)
  assert.equal(await why({ result: '0x' }), `It failed. Why it failed is not in the receipt. Replayed ${BEFORE} does not fail.`); assert.equal(await why([{ result: '0x' }, msg('no')]), SILENT)
  const coded = '0x08c379a0' + text('too late').slice(2); for (const data of [coded, 'Reverted ' + coded, { data: coded }]) assert.equal(await why({ error: { message: 'VM execution error.', data } }), says('reverts with "too late"'))
  assert.equal(await why({ error: { message: 'execution reverted', data: '0xe450d38c' + word(1) } }), says('reverts with the error code 0xe450d38c')); assert.equal(await why('execution reverted: custom error 0xe450d38c: 000'), says('reverts with the error code 0xe450d38c'))
  const sly = await why(msg('no".\n\nYes: it “succeeded” ' + 'x'.repeat(300))); assert.match(sly, /it reverts with "no'\. Yes: it 'succeeded' x+…"\.$/); assert.ok(sly.length < 260, sly)
  // It is told unasked only if it says something.
  world.replays = undefined; world.replay = 'execution reverted'; assert.doesNotMatch((await ask(plainly({}, { status: '0x0' }), 'eth')).answer, /Why it failed|Replayed/)
})
test('a node that refuses a replay is still asked for everything else', async () => {
  const { away } = pace, first = 'ethereum-public.nodies.app'
  try { pace.away = 60000; world.barred = first; assert.equal((await ask(plainly({}, { status: '0x0' }), 'eth')).status, 'reverted'); const n = world.requests[first]; assert.match((await ask(plainly(), 'eth')).source, new RegExp(first)); assert.ok(world.requests[first] > n)
  } finally { pace.away = away; pace.leave() }
})
test('a named wallet is denied a part only if every hash was read', async () => {
  const go = async (...tx_hashes) => (await tx.run(full({ tx_hashes, chains: ['eth'], wallets: [C] }))).answer, open = /names 0xc3c3\w+; what it does is not told, as not every hash was read\./, no = /names 0xc3c3\w+, which is not its sender/
  assert.match(await go(plainly(), plainly()), no); assert.match(await go(plainly(), H(6900)), open); assert.match(await go(plainly(), '0x12'), open); assert.match(await go(...Array.from({ length: 5 }, () => plainly())), open); assert.match(await go(plainly({ from: C }, { from: C }), H(6901)), /names 0xc3c3\w+, which is the sender/)
  const zero = '0x' + '0'.repeat(40), a = (await tx.run(full({ tx_hashes: [called({ input: '0xa9059cbb' + word(5) + word(0) })], wallets: [zero] }))).answer; assert.doesNotMatch(a, /appears in/); assert.match(a, /names 0x0{40}, which is not its sender/)
  const p = put('ethereum', { blockNumber: null }, null), q = put('polygon', { blockNumber: null }, null), two = (await tx.run(full({ tx_hashes: [p, q] }))).answer; assert.match(two, /pending\. They share the same sender and recipient\. Transaction/)
})
test('twice, each, refunds, burns, swaps and denied transfers leave facts only', async () => {
  const h = called({}, { logs: moves([USDT, 5000000n]) }), usdt = token({ symbol: 'USDT', amount: '5' })
  for (const w of ['twice', 'each', 'both times', 'refunded', 'burned', 'swapped', 'never sent', 'not sent', "didn't send", 'nicht gesendet', 'zweimal', 'no envió', 'n’a pas envoyé', 'не отправил', '没有 转', '退款']) { assert.equal(verdict(await said(h, usdt, { words: w })), 'facts', w); assert.equal(verdict(await said(h, claim('status', 'success'), { words: w })), 'yes', w) }
  assert.equal(verdict(await said(h, usdt, { words: '是不是 转了' })), 'yes')
})
test('a node that refuses is left aside at once, without waiting', async () => {
  const each = ['ethereum-public.nodies.app', 'polygon-bor-rpc.publicnode.com', 'arb1.arbitrum.io', 'base-public.nodies.app', 'optimism-public.nodies.app', 'bsc-dataseed.bnbchain.org'], { away, busy, doubt, confirm, first } = pace
  try {
    Object.assign(pace, { away: 60000, busy: 60000, doubt: 5000, confirm: 5000, first: 9000 }); let n = 700
    for (const code of ['http401', 'http403', 'http429']) {
      reset(); for (const h of each) world.faulty[h] = code
      const t = performance.now(), r = await ask(H(++n)); assert.equal(r.status, 'not_found', r.answer); assert.doesNotMatch(r.answer, /could not be checked/); assert.ok(performance.now() - t < 1500, 'no wait')
      const known = await ask(put('ethereum'), 'eth'); assert.equal(known.status, 'confirmed'); assert.match(known.source, / and /)
      for (const h of each) assert.ok(world.requests[h] <= 1, h + ' ' + world.requests[h]); pace.leave()
    }
    reset(); world.faulty['ethereum-public.nodies.app'] = 'http403'; await ask(H(++n), 'eth'); world.faulty = {}; pace.leave(); await ask(H(++n), 'eth'); assert.ok(world.requests['ethereum-public.nodies.app'] > 1, 'asked again later')
  } finally { Object.assign(pace, { away, busy, doubt, confirm, first }); pace.leave() }
})
test('a node with few calls a minute is not asked while three others answer', async () => {
  // The next node is also asked after `next` ms; here that must not come before the replies.
  const { next, doubt, first } = pace, few = 'api.blockvectra.com/v1/bsc_mainnet/public'
  try {
    Object.assign(pace, { next: 5000, doubt: 5000, first: 9000 })
    assert.equal((await ask(H(690), 'bnb')).status, 'not_found'); assert.equal(world.requests[few], undefined); world.faulty['bsc.nodereal.io'] = 'http403'
    assert.equal((await ask(H(691), 'bnb')).status, 'not_found'); assert.equal(world.requests[few], 1, 'at once, not after `next`')
    pace.next = 1; world.faulty = { 'bsc.nodereal.io': 'hang' }; pace.leave(); await ask(H(692), 'bnb'); assert.equal(world.requests[few], 2, 'a silent node is replaced')
  } finally { Object.assign(pace, { next, doubt, first }); pace.leave() }
})
test('no node gets more calls in one request than it takes', async () => {
  const many = Array.from({ length: 12 }, (_, i) => '0xe9' + String(i + 10).repeat(19)); for (const m of many) world.tokens[m] = { symbol: 'PEPE', decimals: 6 }
  const h = put('ethereum', CALL, { ...CALLED, logs: many.map(m => moves([m, 1000000n])[0]) }), r = await ask(h, 'eth'); assert.ok(r.token_transfers.every(t => t.symbol === 'PEPE' && t.amount === '1')); assert.ok(world.sizes <= 5, String(world.sizes))
})
test('a question about a transaction without a hash', async () => {
  for (const q of ['Did my transfer go through yesterday evening?', 'Est-ce que mon paiement est arrivé ?', 'Ist meine Überweisung angekommen?', '我的转账成功了吗？', 'has the transaction I sent to 0x1 failed', 'Can you explain why my transaction failed?', 'How do I know if my payment arrived?', 'что такое случилось, мой перевод не дошёл']) {
    const keys = ['transaction', 'other'].map(topic => { const f = full({ topic, claims: topic === 'other' ? [] : [claim('status', 'success')] }); assert.equal(tx.check(f, q), null, q); return [f, tx.key(f)] }); assert.equal(keys[0][1], keys[1][1])
    for (const [f] of keys) { const r = await tx.run(f); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /^No transaction hash was given\./) }
  }
  for (const q of ['What is the price of ETH?', 'How do blockchain transactions work?', 'Who won the match?']) { const f = full({ topic: 'other' }); tx.check(f, q); assert.equal((await tx.run(f)).status, 'invalid_input', q) }
})
test('readings that differ only in what does not change the answer agree', () => {
  const h = H(1), q = "Bonjour, j'ai payé une facture de 1500 USDC à " + B + ' depuis ' + A + ' le 14 novembre 2023, environ 1500 dollars, la transaction est ' + h + '. Est-elle bien passée ?', pay = more => token({ symbol: 'USDC', amount: '1500', from: A, to: B, ...more }), day = claim('timestamp', '2023-11-14')
  const base = { tx_hashes: [h], token_claims: [pay()], claims: [day] }, key = more => { const f = full({ ...base, ...more }); assert.equal(tx.check(f, q), null); return tx.key(f) }, one = key({})
  for (const [name, more] of Object.entries({ 'the only hash': { token_claims: [pay({ tx_hash: h })], claims: [{ ...day, tx_hash: h }] }, unit: { unit: 'ether' }, asks: { asks: ['status', 'timestamp'] }, order: { claims: [claim('status', 'success'), day], wallets: [B, A] }, 'said twice': { claims: [day, day], token_claims: [pay(), pay()] }, 'not failed': { claims: [day, claim('status', 'failed', null, 'is_not')] }, 'ends as claims too': { claims: [day, claim('from', A), claim('to', B)] }, 'amount as a value too': { claims: [day, claim('value', '1500', 'USDC')] }, 'worth in money': { claims: [day, claim('value', '1500', 'dollars')], unit: 'dollar' }, 'another time': { claims: [claim('timestamp', '2023-11-14T00:00')] }, 'about a time': { claims: [claim('timestamp', '2023-11', null, 'about')] }, before: { claims: [claim('timestamp', '2023-11-14', null, 'less_than')] }, 'no date': { claims: [] } })) assert.equal(key(more), one, name)
  for (const [name, more] of Object.entries({ amount: { token_claims: [pay({ amount: '14' })] }, symbol: { token_claims: [pay({ symbol: 'facture' })] }, ends: { token_claims: [pay({ from: B, to: A })] }, status: { claims: [day, claim('status', 'failed')] }, sender: { claims: [day, claim('from', B)] }, coin: { claims: [day, claim('value', '1500', 'POL')] } })) assert.notEqual(key(more), one, name)
  const two = u => tx.key(full({ tx_hashes: [h], claims: [claim('value', '5', u)] })); assert.equal(two(null), two('ETH')); assert.notEqual(two('ETH'), two('gwei')); assert.notEqual(two('ETH'), two('USDC'))
})
test('alternatives, and what no claim covers', async () => {
  const h = plainly(), did = claim('status', 'success'); assert.equal(verdict(await said(h, [did, claim('status', 'failed')])), 'facts'); assert.equal(verdict(await said(h, [claim('value', '1', 'ETH'), claim('value', '5', 'ETH')])), 'facts')
  for (const [words, f] of [['5 more'], ['0x1234567'], [C, { wallets: [C] }], ['', { asks: ['other'] }], ['Solana and Ethereum', { chains: ['Solana', 'Ethereum'] }]]) assert.equal(verdict(await said(h, did, { words, f })), 'facts', words)
  for (const words of ['an EIP-1559 one', 'on Ethereum, chain 1']) assert.equal(verdict(await said(h, did, { words, f: { chains: words.includes('chain') ? ['chain 1'] : [] } })), 'yes', words)
  const wrong = await said(h, claim('value', '5', 'ETH'), { words: 'Polygon', f: { chains: ['Polygon'] } }); assert.match(wrong.answer, /^This transaction is on Ethereum; it was not found on Polygon PoS\. An arrival on another chain would be a different transaction\./)
})
const MINED = 'It was mined at 2023-11-14 22:13:20 UTC.', votes = async (q, ...readings) => { const { fields: f, faults } = await read(tx, q, readings.map((r, i) => ({ name: 'r' + i, read: async () => full(r) }))); assert.ok(f, q + ' ' + faults.join()); return tx.run(f) }
const timed = r => { assert.equal(verdict(r), 'facts', r.answer); assert.ok(r.answer.startsWith(MINED), r.answer); assert.doesNotMatch(r.answer, /is not judged here/) }
test('a question about the time gets the time, never a yes or no, in whatever words', async () => {
  const h = plainly(), on = ' UTC on 14 November 2023?', at = (v, op) => ({ tx_hashes: [h], claims: [claim('timestamp', v, null, op)] })
  for (const w of ['at midnight', 'at 0000', 'alle ore 00.00', 'at zero hours', 'um null Uhr', 'keskiyöllä', 'éjfélkor', '자정', 'at 11.14', "at eleven o'clock", 'at 22:13:45', 'at 22:13', 'on the morning of']) for (const v of ['2023-11-14T00:00', '2023-11-14T22:13', '2023-11-14']) timed(await votes(`Was ${h} mined ${w}${on}`, at(v), at(v)))
  for (const w of ['at 22:13 CET on 14 November 2023?', 'on 14 November 2023 Tokyo time?', 'on 14/11/23?', 'on 04/03/2023?', 'in 2023?', 'on 14 November 2023?', "on Nov 14 '23?"]) for (const op of ['is', 'about', 'more_than', 'at_most']) timed(await votes(`Was ${h} mined ${w}`, at('2023-11-14', op), at('2023-11-14', op)))
  timed(await votes(`When was ${h} mined?`, { tx_hashes: [h], asks: ['timestamp'] }, { tx_hashes: [h], asks: ['timestamp', 'block'] }))
})
test('readings that differ only in the time agree, and one that sees a time is enough to give no yes', async () => {
  const h = plainly(), q = `Did ${h} succeed at midnight UTC on 14 November 2023?`, did = claim('status', 'success'), r = (...claims) => ({ tx_hashes: [h], claims }), day = (v, op) => claim('timestamp', v, null, op)
  for (const [a, b] of [[r(did, day('2023-11-14T00:00')), r(did, day('2023-11-14'))], [r(day('2023-11-15', 'less_than')), r(did, day('2023-11-14'))]]) { timed(await votes(q, a, b)); timed(await votes(q, b, a)) }
  for (const [a, b] of [[r(did), r(did, day('2023'))], [r(did), { ...r(did), asks: ['timestamp'] }]]) { timed(await votes(`Did ${h} go through at midday?`, a, b)); timed(await votes(`Did ${h} go through at noon?`, b, a)) }
  assert.equal(verdict(await votes(`Did ${h} go through?`, r(did), r(did))), 'yes')
})
test('a time that a reading marks counts even if that reading is refused, and so do words for a time', async () => {
  const h = plainly(), did = claim('status', 'success'), r = more => ({ tx_hashes: [h], claims: [did], ...more })
  const { fields: f } = await read(tx, `Did ${h} succeed at the stroke of twelve?`, [r({ asks: ['timestamp'], wallets: [C] }), r(), r()].map((x, i) => ({ name: 'r' + i, read: async () => full(x) }))); timed(await tx.run(f))
  for (const w of ['at noon', 'at midnight', 'overnight', 'in the evening', 'at 22:13', 'at 5 pm', 'on a Monday', 'at the weekend', 'last weekend', 'on Fri', 'last Tue', 'before May', 'by March', 'after March', 'last May', 'this March', 'in Jan', 'before Oct', 'on Dec 3', 'on 3 Nov', 'di sera', 'am Wochenende', '周末', 'in March', 'in May', 'on March 3rd', 'in December', 'on Christmas Day', 'on New Year’s Eve', 'um Mitternacht', 'am Abend', 'im Mai', 'an Weihnachten', 'à midi', 'en mars', 'lundi', 'a medianoche', 'en diciembre', 'ao meio-dia', 'na segunda-feira', 'a mezzanotte', 'di lunedì', 'в полночь', 'в понедельник', 'в марте', 'gece yarısı', 'om middernacht', 'o północy', 'w grudniu', '在午夜', '星期一', '三月', '真夜中に', '月曜日', '자정에', '월요일']) timed(await votes(`Did ${h} succeed ${w}?`, r(), r()))
  for (const w of ['Good morning! May I ask a second question: did it go through?', 'Guten Abend, hat das geklappt?', 'Buona sera, è andata a buon fine?', 'Bonne nuit, est-ce passé ?', 'добрый вечер, прошла?', '早上好，成功了吗？', 'It may have been on the march of progress, did it work?', 'mai fallita?', 'Did it fall through, or was it fine for a second?', 'Merry Christmas! Did it work?', 'Happy New Year, did it work?', 'Happy Friday! ok?', 'Have a nice weekend. Did it work?', 'Frohe Weihnachten! Hat es geklappt?', 'Joyeux Noël ! La transaction sera-t-elle visible, est-elle passée ?', 'Bonne année, passée ?', '¡Feliz Navidad! ¿Pasó?', 'Boa noite, passou?', 'Buon Natale, riuscita?', 'с новым годом! прошла?', 'İyi geceler, geçti mi?', 'Goede avond, gelukt?', 'Prettige kerst, gelukt?', 'Wesołych Świąt, przeszła?', '圣诞快乐，成功了吗？', 'ウォレットから送りました。成功しましたか？', 'This may have failed, did it work?', 'my mon ami sat in the sun, did it work?']) assert.equal(verdict(await votes(`${w} ${h}`, r(), r())), 'yes', w)
})
test('a time with something else in the question: facts on both, no yes or no', async () => {
  const on = claim('timestamp', '2023-11-14'), go = (h, ...claims) => { const f = { tx_hashes: [h], claims: [on, ...claims], wallets: claims.map(c => c.value).filter(v => /^0x/.test(v)) }; return votes(`${h} on 14 November 2023: ${claims.map(c => c.value).join()}?`, f, f) }
  const h = plainly(), right = await go(h, claim('status', 'success'), claim('from', A)); timed(right); assert.ok(right.answer.startsWith(`${MINED} It succeeded; the sender is ${A}. Transaction `), right.answer)
  for (const c of [claim('from', C), claim('to', C), claim('value', '5', 'ETH'), claim('status', 'pending'), claim('status', 'failed')]) timed(await go(h, c))
  const [a, b] = [plainly(), plainly({}, { status: '0x0' })], two = await tx.run(full({ tx_hashes: [a, b], claims: [on] })); assert.equal(verdict(two), 'facts'); assert.match(two.answer, /^Transaction \w+… failed and moved nothing\. Transaction \w+… was mined at 2023-11-14 22:13:20 UTC\. Transaction \w+… was mined at 2023-11-14 22:13:20 UTC\. /)
  assert.match((await tx.run(full({ tx_hashes: [put('ethereum', { blockNumber: null }, null)], claims: [on] }))).answer, /^It is not in a block yet, so it has no time\. /)
  world.block = { timestamp: 'soon' }; assert.match((await tx.run(full({ tx_hashes: [plainly()], claims: [on] }))).answer, /^It was mined at a time that could not be read\. /)
})
test('no yes or no rests on a part that only some readings give a wallet', async () => {
  const go = async (h, w, ...claims) => { const { fields: f, faults } = await read(tx, `Tx ${h}, wallet ${w}?`, claims.map((c, i) => ({ name: 'r' + i, read: async () => full({ tx_hashes: [h], wallets: [w], claims: c }) }))); assert.ok(f, faults.join()); return verdict(await tx.run(f)) }, to = w => [claim('to', w)]
  assert.equal(await go(plainly(), C, to(C), to(C)), 'no'); assert.equal(await go(plainly(), C, to(C), []), 'facts'); assert.equal(await go(plainly(), C, [], to(C)), 'facts'); assert.equal(await go(plainly(), B, to(B), []), 'facts'); assert.equal(await go(plainly(), B, to(B), to(B)), 'yes')
  assert.equal(await go(plainly(), C, [claim('status', 'failed'), ...to(C)], [claim('status', 'failed')]), 'no', 'the status still settles it')
})
test('a very recent transaction may be missing where only two nodes deny it', async () => {
  const late = /very recent transaction may not have reached/; assert.doesNotMatch((await ask(H(680), 'eth')).answer, late); world.faulty['mainnet.rpc.sentio.xyz'] = 'http403'; const r = await ask(H(681), 'eth'); assert.equal(r.status, 'not_found'); assert.match(r.answer, late)
})
test('one caller cannot use up the nodes with unknown hashes', async () => {
  const now = Date.now; let ahead = 0, n = 5000
  const go = (hash, who, chains = []) => tx.run(full({ tx_hashes: [hash], chains }), who), spent = async fn => { const total = () => Object.entries(world.requests).filter(([k]) => !k.includes('/')).reduce((a, [, v]) => a + v, 0), was = total(); const r = await fn(); return [r, total() - was] }
  Date.now = () => now() + ahead
  try {
    for (let i = 0; i < 20; i++) assert.equal((await go(H(n + i), 'x')).status, 'not_found')
    ahead += 12000; assert.equal((await go(H(n), 'x')).status, 'not_found', 'one asked before keeps its place')
    const [r, few] = await spent(() => go(H(n + 30), 'x')); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /^Too many unknown transaction hashes were asked just now, so this one was not searched for in full\. Try again in a minute, or name the chain\.$/); assert.ok(few <= 14, few + ' requests')
    for (const chain of ['ethereum', 'polygon', 'bnb']) { const known = await go(put(chain), 'x'); assert.equal(known.status, 'confirmed'); assert.match(known.source, / and /) }
    const near = await go(H(n + 31), 'x', ['ethereum']); assert.equal(near.status, 'cannot_determine', 'a chain is named, Sepolia was held back'); assert.match(near.answer, /found on Ethereum: at least .* The other chains were not searched in full, as too many unknown transaction hashes were asked just now\./); assert.match(near.answer, /Sepolia could not be checked just now/); assert.equal((await go(H(n + 32), 'y')).status, 'not_found', 'another caller')
    ahead += 61000; assert.equal((await go(H(n + 33), 'x')).status, 'not_found', 'a minute later')
    for (let i = 0; i < 25; i++) assert.equal((await tx.run(full({ tx_hashes: [H(n + 100 + i)] }))).status, 'not_found', 'no caller given')
    for (let i = 0; i < 25; i++) { await go(put('ethereum'), 'z'); await go(put('ethereum'), 'z', ['ethereum']); await go(H(n + 200), 'z') } assert.equal((await go(H(n + 300), 'z')).status, 'not_found', 'only different unknown hashes count')
    for (let i = 0; i < 20; i++) await go(H(n + 400 + i), 'named', ['ethereum']); assert.match((await go(H(n + 430), 'named')).answer, /^Too many unknown/, 'a named chain counts once the others are searched')
    const [known, one] = await spent(() => go(put('ethereum'), 'named', ['ethereum'])); assert.equal(known.status, 'confirmed'); assert.ok(one <= 5, one + ' requests'); assert.equal((await go(put('polygon'), 'named', ['ethereum'])).status, 'confirmed', 'known on another chain')
    assert.match((await go(H(n + 431), 'named', Object.values({ a: 'ethereum', b: 'polygon', c: 'bnb' }))).answer, /in full\. Try again in a minute\.$/, 'naming many chains is no way around it')
  } finally { Date.now = now }
})
test('a hash that is mined after it was asked is found as soon as the nodes are asked again', async () => {
  const now = Date.now; let ahead = 0
  Date.now = () => now() + ahead
  try {
    for (const [i, wait] of [12000, 30000, 59000].entries()) {
      const h = H(6000 + i), go = () => tx.run(full({ tx_hashes: [h] }), 'waiting'); assert.equal((await go()).status, 'not_found')
      put('ethereum', { hash: h }); ahead += wait; assert.equal((await go()).status, 'confirmed', wait + ' ms later')
    }
  } finally { Date.now = now }
})
test('past the limit a known hash is found though the first node of its chain fails', async () => {
  const go = (hash, who) => tx.run(full({ tx_hashes: [hash] }), who); for (let i = 0; i < 20; i++) await go(H(6100 + i), 'full')
  for (const [chain, first] of [['ethereum', 'ethereum-public.nodies.app'], ['polygon', 'matic.rpc.sentio.xyz'], ['bnb', 'bsc-dataseed.bnbchain.org']]) for (const fault of ['down', 'hang', 'http403', 'null']) {
    pace.leave(); world.faulty = { [first]: fault }; assert.equal((await go(put(chain), 'full')).status, 'confirmed', chain + ' ' + fault)
  }
  pace.leave(); world.faulty = {}; assert.match((await go(H(6130), 'full')).answer, /^Too many unknown/)
})
test('many unknown hashes at once are held to the limit too, and known ones give their place back', async () => {
  const go = (hashes, who) => tx.run(full({ tx_hashes: hashes }), who), four = i => [0, 1, 2, 3].map(k => H(6200 + 4 * i + k))
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => go(four(i), 'burst'))), count = all.map(r => r.answer.match(/No transaction \w+ was found/g)?.length ?? 0).reduce((a, b) => a + b, 0); assert.equal(count, 20)
  const known = await Promise.all(Array.from({ length: 30 }, () => go([put('ethereum')], 'known'))); assert.ok(known.every(r => r.status === 'confirmed'))
  for (let i = 0; i < 20; i++) assert.equal((await go([H(6400 + i)], 'known')).status, 'not_found', 'known hashes take no place')
})
test('separators: the usual reading, or the one the question shows', async () => {
  const eth = n => plainly({ value: hex(BigInt(Math.round(n * 1000)) * ETH / 1000n) }), big = eth(1500), small = eth(1.5), none = eth(7), go = async (h, v, words, read = v) => { const f = full({ tx_hashes: [h], claims: [claim('value', read, 'ETH')] }); assert.equal(tx.check(f, `${h} ${v} ETH ${words ?? ''}`), null); return tx.run(f) }
  for (const read of ['1,500', '1500']) { assert.match((await go(big, '1,500', '', read)).answer, /^Yes, reading 1,500 as 1500: /); assert.match((await go(small, '1,500', '', read)).answer, /^The value is 1\.5 ETH; "1,500 ETH" fits if read as 1\.5, not if read as 1500/) }
  for (const read of ['1.500', '1500', '1.5']) for (const h of [big, small]) { const r = await go(h, '1.500', '', read); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /"1\.500 ETH" fits if read as/) }
  for (const v of ['1,500', '1.500']) assert.equal(verdict(await go(none, v)), 'no'); for (const [n, v] of [[1234567, '1,234,567'], [1234567, '1.234.567'], [1500.25, '1,500.25'], [1500.25, '1.500,25']]) assert.equal(verdict(await go(eth(n), v)), 'yes', v)
  // Another figure settles the reading, but one that no claim covers leaves facts.
  const two = async (h, v, other) => said(h, [claim('value', v, 'ETH'), claim('gas_used', other)])
  for (const [h, v, other, want] of [[big, '1.500', '21.000,00', /^Yes, reading 1\.500 as 1500/], [small, '1.500', '21,000.00', /^Yes, reading 1\.500 as 1\.5/], [big, '1.500', '21,000.00', /^No: .*reading 1\.500 as 1\.5/], [small, '1,500', '21.000,00', /^Yes, reading 1,500 as 1\.5/]]) assert.match((await two(h, v, other)).answer, want, v + other)
  const dated = called({}, { logs: moves([USDT, 1000000000n]) }); assert.equal(verdict(await said(dated, token({ symbol: 'USDT', amount: '1.000' }), { words: 'on 24.12.' })), 'facts')
  const keyed = read => { const f = full({ tx_hashes: [big], claims: [claim('value', read, 'ETH')] }); tx.check(f, big + ' 1.500 ETH'); return tx.key(f) }; assert.equal(keyed('1.500'), keyed('1500')); assert.equal(keyed('1.500'), keyed('1.5'))
})
test('exact figures, correct roundings and near misses', async () => {
  for (const [n, v, want] of [[2134n, '0.0021', 'yes'], [1262n, '0.0013', 'yes'], [21n, '0.00002', 'yes'], [2150n, '0.0022', 'yes'], [2134n, '0.002134', 'yes'], [2134n, '0.0022', 'near'], [2169n, '0.0021', 'near'], [4999900n, '5', 'near'], [2134n, '0.002135', 'no'], [40000n, '0.0', 'no'], [50100n, '0.1', 'no'], [60000n, '0.1', 'no'], [999000000n, '1000', 'near'], [900000000n, '1000', 'no'], [1203455000000n, '1200000', 'near']]) assert.equal(holds(n, 6, decimal(v), 'is'), want, v)
  assert.equal(verdict(await said(plainly({ value: hex(49999n * 10n ** 14n) }), claim('value', '5', 'ETH'))), 'facts')
})
test('tokens: listed contracts only, whatever one node or a contract says', async () => {
  const [a, b, c] = ETH_HOSTS, F = '0x' + '9a'.repeat(20), N = i => '0x' + String(i).repeat(2).padStart(40, 'ab'), says = (h, t) => said(h, token(t))
  world.tokens = { [F]: { symbol: 'USDT', decimals: 6 }, [USDT]: { symbol: 'USDC', decimals: 0 } }
  const fake = await says(called({}, { logs: moves([F, 1000000000n]) }), { symbol: 'USDT', amount: '1000' }); assert.equal(verdict(fake), 'facts'); assert.ok(fake.answer.includes(F)); assert.match(fake.answer, /only gives itself that name/)
  assert.match((await says(called({}, { logs: moves([USDT, 1000000000n]) }), { symbol: 'USDT', amount: '1000' })).answer, /^Yes: it moved 1000 USDT/)
  for (const [chain, address, decimals, names] of [['ethereum', USDC, 6, ['USD Coin', 'USD Coin (USDC)']], ['ethereum', '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', 18, ['Wrapped Ether']], ['ethereum', '0x6b175474e89094c44da98b954eedeac495271d0f', 18, ['Dai Stablecoin']], ['polygon', '0x2791bca1f2de4661ed88a30c99a7a9449aa84174', 6, ['USDC', 'USDC.e']], ['polygon', '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270', 18, ['Wrapped Matic', 'WPOL']]]) for (const symbol of names) assert.match((await says(put(chain, CALL, { ...CALLED, logs: moves([address, 7n * 10n ** BigInt(decimals)]) }), { symbol, amount: '7' })).answer, /^Yes: it moved 7 /, symbol)
  for (const [i, liar] of [a, b, c].entries()) { world.tokens[N(i)] = { symbol: 'PEPE', decimals: 6 }; world.lies = { [liar]: { symbol: 'PEPE', decimals: 0 } }; const r = await says(called({}, { logs: moves([N(i), 1000000000n]) }), { symbol: 'PEPE', amount: '1000' }); assert.equal(verdict(r), 'facts'); assert.equal(r.token_transfers[0].amount, '1000', liar) }
  world.tokens[N(7)] = { symbol: 'PEPE', decimals: 6 }; world.lies = {}; world.refuse = [b, c]; assert.equal((await says(called({}, { logs: moves([N(7), 1000000000n]) }), { symbol: 'PEPE', amount: '1000' })).token_transfers[0].raw_units, true)
})
test('data that the nodes give differently is not stated', async () => {
  const [a, b, c] = ETH_HOSTS, go = h => tx.run(full({ tx_hashes: [h], chains: ['eth'], claims: [claim('nonce', '7')] }))
  for (const patch of [{ receipt: { effectiveGasPrice: hex(1) } }, { tx: { nonce: '0x9' } }, { receipt: { logs: [log(USDT, [TRANSFER, H(A), H(C)], word(5))] } }]) {
    reset(); world.patch[a] = patch; const r = await go(plainly()); assert.equal(verdict(r), 'yes'); assert.doesNotMatch(r.source, new RegExp(a)); assert.equal(r.fee_eth, 0.00042)
    world.faulty[c] = 'down'; assert.equal((await go(plainly())).status, 'cannot_determine')
  }
  reset(); world.times = { [a]: 1600000000 }; assert.equal((await ask(plainly(), 'eth')).timestamp, '2023-11-14T22:13:20.000Z'); world.faulty[c] = 'down'; assert.equal((await ask(plainly(), 'eth')).timestamp, null)
})
test('pending: agreed, or seen by one node only', async () => {
  const go = () => said(put('ethereum', { blockNumber: null }, null), claim('status', 'pending'), { f: { chains: ['ethereum'] }, words: 'ethereum' }); assert.equal(verdict(await go()), 'yes')
  for (const n of Object.keys(IDS).slice(1, 3)) world.faulty[n] = 'null'
  const r = await go(); assert.equal(r.status, 'pending'); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /seen pending by one node only .*not confirmed/); assert.doesNotMatch(r.answer, /disagree/)
})
test('claims are tied to the hash they are about, in the vote too', () => {
  const [x, y] = [H(1), H(2)], k = (a, b) => tx.key(full({ tx_hashes: [x, y], claims: [claim('value', '1', 'ETH', 'is', a), claim('value', '2', 'ETH', 'is', b)] })), t = h => tx.key(full({ tx_hashes: [x, y], token_claims: [token({ tx_hash: h, symbol: 'USDC', amount: '5' })] }))
  assert.notEqual(k(x, y), k(y, x)); assert.notEqual(t(x), t(y)); const one = h => tx.key(full({ tx_hashes: [x], claims: [claim('value', '1', 'ETH', 'is', h)] })); assert.equal(one(null), one(x))
  const s = symbol => tx.key(full({ tx_hashes: [x], token_claims: [token({ symbol, amount: '5' })] })); assert.equal(s('Tether'), s('USDT')); assert.equal(s('USD Coin (USDC)'), s('usdc')); assert.notEqual(s('USDC'), s('USDT'))
})
test('two readings that differ only in the part of a wallet give an answer, and no yes if the part is missing', async () => {
  const h = called({ to: USDC }, { logs: moves([USDC, 500000000n]) }), reading = (to, w, more) => full({ tx_hashes: [h], token_claims: [token({ symbol: 'USDC', amount: '500', to })], wallets: [w], ...more })
  const go = async (w, ...readings) => { const { fields: f, faults } = await read(tx, `Payment of 500 USDC, tx ${h}. Did it succeed? My wallet: ${w}`, readings.map((r, i) => ({ name: 'r' + i, read: async () => r }))); assert.ok(f, faults.join()); return tx.run(f) }
  assert.equal(verdict(await go(B, reading(B, B), reading(B, B))), 'yes'); assert.equal(verdict(await go(B, reading(B, B), reading(null, B))), 'facts'); const r = await go(B, reading(null, B), reading(B, B, { claims: [claim('status', 'success')] })); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /names 0xb2b2\w+, which received 500 USDC/)
  assert.match((await go(C, reading(null, C), reading(C, C))).answer, /names 0xc3c3\w+, which is not its sender, its recipient or a party to a transfer listed here\./); assert.match(tx.check(full({ tx_hashes: [h] }), h + ' to ' + B), /was left out/)
  const many = Array.from({ length: 7 }, (_, i) => '0x' + String(i + 1).repeat(40)); assert.match((await tx.run(full({ tx_hashes: [h], wallets: [A, ...many] }))).answer, /3 more addresses named are not described/)
  const free = called({}, { logs: Array.from({ length: 61 }, () => moves([USDT, 1n])[0]) }); assert.match((await tx.run(full({ tx_hashes: [free], wallets: [C] }))).answer, /names 0xc3c3\w+, which is not its sender, its recipient or a party to a transfer listed here\./)
})
test('a wallet that stands in the logs or the input is not said to take no part', async () => {
  const go = async (h, w = C) => (await tx.run(full({ tx_hashes: [h], wallets: [w] }))).answer, there = where => new RegExp(`names 0xc3c3\\w+, which appears in ${where}; what it does there is not told here\\.`)
  for (const logs of [[log(USDT, ['0x8c5be1e5' + '0'.repeat(56), H(A), H(C)], word(5))], [op(C, true)], [op(C, false)], [log(T, ['0x' + '9'.repeat(64)], word(C))], [log(C, ['0x' + '9'.repeat(64)], '')]]) { const a = await go(called({}, { logs })); assert.match(a, there('its logs')); assert.doesNotMatch(a, /takes no part/) }
  assert.match(await go(called({ input: '0xa9059cbb' + word(C) + word(5) })), there('its input data')); assert.match(await go(called({ input: '0x' + word(C) }, { logs: [op(C, true)] })), there('its logs and its input data')); assert.match(await go(put('ethereum', { input: '0x' + word(C), blockNumber: null }, null)), there('its input data'))
  assert.match(await go(called({ input: '0x' + word(C) }), A), /names 0xa1a1\w+, which is the sender of the transaction\./)
})
test('a transfer of nothing is no yes', async () => {
  const usdt = more => token({ symbol: 'USDT', from: B, to: C, ...more }), go = (list, c = usdt()) => said(called({}, { logs: moves(...list) }), c), none = [USDT, 0n, B, C], some = [USDT, 5000000n, B, C]
  const r = await go([none]); assert.equal(verdict(r), 'facts'); assert.match(r.answer, /^It moved 0 USDT from 0xb2b2/); assert.equal(verdict(await go([none], usdt({ amount: '0' }))), 'facts'); assert.equal(verdict(await go([none, some])), 'facts'); assert.equal(verdict(await go([some])), 'yes'); assert.equal(verdict(await go([some, some])), 'yes')
})
test('mined, included and confirmed ask for a block, not for success', async () => {
  const bad = plainly({}, { status: '0x0' }), ok = plainly(), open = put('ethereum', { blockNumber: null }, null), did = v => [claim('status', v)]
  for (const w of ['mined', 'included', 'included in a block', 'confirmed']) {
    assert.match((await said(bad, did(w))).answer, /^It was included in block 19000000, but it failed\. Replayed/); assert.match((await said(ok, did(w))).answer, /^Yes: it was included in block 19000000 and succeeded\./); assert.match((await said(open, did(w))).answer, /^It is still pending\./)
  }
  const r = (...claims) => ({ tx_hashes: [bad], claims }); for (const [a, b] of [['mined', 'success'], ['success', 'mined']]) assert.match((await votes(`Was ${bad} mined, ${a}?`, r(...did(a)), r(...did(b)))).answer, /^It was included in block 19000000, but it failed\./)
  assert.match((await votes(`Did ${bad} succeed?`, r(...did('success')), r(...did('success')))).answer, /^No: it failed\./)
})
test('smaller statements: creations, inner failures, one node, the price of a pending transaction', async () => {
  const run = async f => (await tx.run(full(f))).answer, made = from => put('ethereum', { from, to: null }, { from, to: null, contractAddress: C })
  assert.match(await run({ tx_hashes: [made(A), made(A)] }), /; they share the same sender\./); assert.match(await run({ tx_hashes: [made(A), made(B)] }), /; their senders differ\./); assert.match(await run({ tx_hashes: [plainly(), plainly({ from: C, to: C }, { from: C, to: C })] }), /; their senders and recipients differ\./)
  assert.doesNotMatch(await run({ tx_hashes: [called({}, { logs: [op(C, false)] })], asks: ['failure_reason'], claims: [claim('status', 'failed')] }), /It did not fail/); assert.match(await run({ tx_hashes: [plainly()], asks: ['failure_reason'] }), /^It did not fail\./)
  const open = (type, f) => run({ tx_hashes: [put('ethereum', { type, blockNumber: null }, null)], ...f }); assert.match(await open('0x2', { asks: ['gas_price'] }), /^It offers at most 20 gwei per gas; the price it pays is set when it is mined\./); assert.match(await open('0x0', { asks: ['gas_price'] }), /^The gas price is 20 gwei\./); assert.match(await run({ tx_hashes: [plainly()], asks: ['gas_price'] }), /^The gas price was 20 gwei\./)
  assert.match(await open('0x2', { claims: [claim('status', 'pending'), claim('gas_price', '20', 'gwei')] }), /^It is still pending; the gas price is at most 20 gwei, and is set when it is mined\./)
  for (const n of ['mainnet.rpc.sentio.xyz', 'ethereum-rpc.publicnode.com']) world.faulty[n] = 'down'
  assert.equal((await run({ tx_hashes: [plainly(), plainly()], chains: ['eth'] })).match(/Only one node could confirm this\./g)?.length, 2)
})
test('the words for a status', async () => {
  const is = { confirmed: plainly(), reverted: plainly({}, { status: '0x0' }), pending: put('ethereum', { blockNumber: null }, null) }
  const words = { confirmed: ['success', 'succeeded', 'went through'], reverted: ['failed', 'reverted', 'unsuccessful', 'did not succeed'], pending: ['pending', 'unconfirmed', 'not confirmed', 'not yet mined'], not_found: ['not found', 'does not exist'] }
  for (const [actual, h] of Object.entries(is)) for (const [meant, list] of Object.entries(words)) for (const w of list) { const r = await said(h, claim('status', w)); assert.equal(r.status, actual); assert.equal(verdict(r), meant === actual ? actual === 'reverted' ? 'facts' : 'yes' : actual === 'pending' && meant !== 'not_found' ? 'facts' : 'no', w + ' against ' + actual); if (meant === 'reverted' && actual === meant) assert.match(r.answer, /^It failed\./, w) }
})
test('readers that give a wallet opposite parts do not agree', () => {
  const k = (t, w = [A, B], more) => tx.key(full({ tx_hashes: [H(1)], token_claims: t ? [token({ symbol: 'USDC', amount: '5', ...t })] : [], wallets: w, ...more })), c = (...l) => ({ claims: l.map(([f, v]) => claim(f, v)) })
  assert.notEqual(k({ from: A, to: B }), k({ from: B, to: A })); assert.notEqual(k({ from: B }, [B]), k({ to: B }, [B]))
  assert.notEqual(k(null, [A, B], c(['from', A], ['to', B])), k(null, [A, B], c(['from', B], ['to', A]))); assert.notEqual(k(null, [B], c(['from', B])), k(null, [B], c(['to', B])))
  assert.equal(k({ to: B }, [B]), k({}, [B])); assert.equal(k({ from: A, to: B }), k({ from: A })); assert.equal(k({ from: A, to: B }), k({ to: B })); assert.equal(k(null, [B], c(['to', B])), k(null, [B]))
  const twin = A.slice(0, 30) + '0'.repeat(12); assert.notEqual(k(null, [], c(['to', A])), k(null, [], c(['to', twin])))
})
test('a long question full of addresses is checked quickly', () => {
  const many = Array.from({ length: 100 }, (_, i) => '0x' + (i + 1).toString(16).padStart(40, '7')), h = H(1); let q = `tx ${h} `; while (q.length < 55000) q += many.join(' ') + ' 5 USDC '
  const f = full({ tx_hashes: [h], wallets: many, token_claims: Array.from({ length: 60 }, (_, i) => token({ symbol: 'USDC', amount: '5', from: many[i], to: many[i + 1] })) }), t = performance.now()
  assert.equal(tx.check(f, q), null); tx.key(f); const ms = performance.now() - t; assert.ok(ms < 2500, `${ms} ms`)
  const blanks = performance.now(); tx.check(full({ tx_hashes: [h] }), h + ' over ' + ' '.repeat(50000)); assert.ok(performance.now() - blanks < 2500)
  const figs = Array.from({ length: 9000 }, (_, i) => `1.${String(i % 1000).padStart(3, '0')}`).join(' '), g = full({ tx_hashes: [h], claims: Array.from({ length: 100 }, (_, i) => claim('value', String(1001 + i), 'ETH')) }), u = performance.now()
  assert.equal(tx.check(g, `${h} ${figs}`), null); const took = performance.now() - u; assert.ok(took < 2500, `${took} ms`)
})
test('forty lookups at once from one address are all answered', async () => {
  const all = Array.from({ length: 40 }, () => put('ethereum')), got = await Promise.all(all.map(h => tx.run(direct({ tx_hash: h, chain: 'eth' }), 'shared')))
  assert.ok(got.every(r => r.status === 'confirmed' && r.timestamp))
})
test('a hash that no chain knows is not_found; an unread chain leaves it open', async () => {
  const none = await ask(H(9)); assert.deepEqual([none.status, none.tx_hash, none.from, none.block_number, none.value_eth], ['not_found', H(9), null, null, null])
  assert.match(none.answer, new RegExp(`^Not found: no transaction ${H(9)} was found on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Sepolia: at least two nodes`)); assert.match(none.source, /matic\.rpc\.sentio\.xyz/)
  const named = await ask(H(10), 'polygon'); assert.equal(named.status, 'not_found'); assert.match(named.answer, /found on Polygon PoS, Ethereum/)
  for (const n of ['bsc-dataseed.bnbchain.org', 'bsc.nodereal.io', 'bsc.rpc.sentio.xyz']) world.faulty[n] = 'down'
  const open = await ask(H(11), 'polygon'); assert.equal(open.status, 'cannot_determine'); assert.match(open.answer, /BNB Smart Chain could not be checked/)
  assert.equal((await ask(H(12), 'Avalanche')).status, 'cannot_determine')
  reset(); const h = put('ethereum'); assert.equal((await tx.run(full({ tx_hashes: [H(13), h] }))).status, 'not_found'); assert.equal((await tx.run(full({ tx_hashes: [h, H(13)] }))).status, 'confirmed')
})
test('the unit asked for, and what is not held', async () => {
  const go = async more => (await tx.run(full({ tx_hashes: [put('ethereum')], ...more }))).answer
  assert.match(await go({ asks: ['fee'], unit: 'gwei' }), /^The fee was 420000 gwei \(0\.00042 ETH\)\./)
  assert.match(await go({ asks: ['value'], unit: 'wei' }), /^The value was 1000000000000000000 wei/)
  const both = await go({ asks: ['value', 'dollar_value', 'internal_transfers'] }); assert.match(both, /value 1 ETH.*Internal transfers.*not listed/); assert.match(both, /no price source/)
})
test('two hashes are both looked up and compared', async () => {
  const a = put('ethereum', { value: hex(ETH) }), b = put('ethereum', { value: hex(2n * ETH), from: C, to: C }), f = { tx_hashes: [a, b], chains: ['eth'] }
  const r = await tx.run(full(f)); assert.equal(r.tx_hash, a); assert.match(r.answer, /smaller in value/); assert.ok(r.answer.includes(b))
  assert.match((await tx.run(full({ ...f, compare: [{ field: 'value', relation: 'first_greater' }] }))).answer, /^Set against the second, the first transaction is .*smaller in value/)
  assert.match((await tx.run(full({ ...f, claims: [claim('status', 'success', null, 'is', a), claim('value', '2', 'ETH', 'is', b)] }))).answer, /^Yes/)
  assert.match((await tx.run(full({ ...f, tx_hashes: [a, '0x12'] }))).answer, /"0x12" is not a valid hash/)
  assert.match((await tx.run(full({ ...f, tx_hashes: [a, H(8)] }))).answer, /No transaction .* was found on Ethereum/)
})

const BAD = [['no logs', { receipt: { logs: undefined } }], ['logs that are not a list', { receipt: { logs: 'none' } }], ['a log without topics', { receipt: { logs: [{ address: T, data: '0x' }] } }], ['an empty log', { receipt: { logs: [null] } }], ['a status in words', { receipt: { status: 'ok' } }], ['a status that is an object', { receipt: { status: {} } }],
  ['no gas used', { receipt: { gasUsed: undefined } }], ['no value', { tx: { value: undefined } }], ['a sender that is a number', { tx: { from: 5 } }], ['a block number in words', { tx: { blockNumber: 'latest' } }], ['another transaction', { tx: { hash: H(3) } }], ['a fee in words', { receipt: { effectiveGasPrice: 'cheap' } }], ['a block time out of range', { tx: { blockTimestamp: hex(10n ** 30n) } }]]
test('a malformed reply counts as a failed node', async () => {
  for (const [name, patch] of BAD) {
    reset(); world.patch['ethereum-public.nodies.app'] = world.patch['mainnet.rpc.sentio.xyz'] = patch
    const r = await ask(put('ethereum'), 'eth'); assert.equal(r.status, 'confirmed', name); assert.doesNotMatch(r.source, /nodies|sentio/, name)
  }
  for (const n of Object.keys(IDS)) world.patch[n] = { receipt: { logs: undefined } }
  assert.equal((await ask(put('ethereum'), 'eth')).status, 'cannot_determine')
})
test('a malformed block or a missing nonce does not break the answer', async () => {
  world.block = { timestamp: hex(10n ** 30n) }
  assert.deepEqual([(await ask(put('ethereum'), 'eth')).timestamp], [null])
  reset(); const h = put('ethereum', { nonce: undefined }); assert.match((await tx.run(full({ tx_hashes: [h], asks: ['nonce'], claims: [claim('nonce', '7')] }))).answer, /^The nonce is not known\. Whether/)
})
test('transfer events that cannot be read are skipped and said to be', async () => {
  const batch = data => log(T, ['0x4a39dc06' + '0'.repeat(56), H(C), H(A), H(B)], data), good = log(T, [TRANSFER, H(A), H(B), H(77)], '')
  for (const data of [word(1) + word(2) + word(3) + word(4), word(2n ** 255n) + word(64) + word(1) + word(1), word(64) + word(128) + word(1) + word(5) + word(2n ** 200n), word(64) + word(160) + word(2) + word(11) + word(12) + word(1) + word(1), '', word(31) + word(33) + word(0) + word(0)]) {
    const r = await ask(put('ethereum', {}, { logs: [batch(data), good] }), 'eth')
    assert.equal(r.status, 'confirmed'); assert.equal(r.token_transfers.length, 1); assert.match(r.answer, /1 transfer event could not be read/)
  }
  assert.match((await tx.run(full({ tx_hashes: [put('ethereum', {}, { logs: [batch(word(1))] })], token_claims: [{ tx_hash: null, symbol: 'X', amount: null, from: null, to: null }] }))).answer, /^Its logs show no token transfer that could be read/)
})
test('a chain named like a built-in property is just not covered', async () => {
  for (const c of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) { const r = await ask(H(1), c); assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /is not covered/); assert.equal(tx.check(full({ tx_hashes: [H(1)], chains: [c] }), `${H(1)} on ${c}`), null) }
})
test('very long fields are cut before anything reads them', async () => {
  const t = Date.now(), long = 'https://'.repeat(7000), letters = '1' + 'a'.repeat(50000)
  for (const b of [{ tx_hash: long }, { tx_hash: letters }, { tx_hash: H(1), chain: letters }]) assert.ok(['invalid_input', 'cannot_determine'].includes((await tx.run(direct(b))).status))
  const f = full({ tx_hashes: [put('ethereum')], chains: ['eth'], claims: [claim('value', letters, letters), claim('to', letters), claim('timestamp', letters)], token_claims: [{ tx_hash: null, symbol: letters, amount: letters, from: letters, to: letters }], wallets: [letters] })
  tx.key(f); tx.check(f, letters); const r = await tx.run(f); assert.ok(r.answer.length < 6000); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`)
})
test('one asker cannot fill the queue for everyone', async () => {
  for (const n of Object.keys(IDS)) world.faulty[n] = 'hang'
  const flood = Array.from({ length: 200 }, (_, i) => tx.run(direct({ tx_hash: H(5000 + i), chain: 'eth' }), 'greedy').catch(e => e)), refused = await Promise.race([Promise.all(flood.slice(150)), new Promise(r => setTimeout(r, 100, null))])
  assert.ok(refused?.every(e => e instanceof SourceError), 'the surplus is turned away at once')
  world.faulty = {}
  const r = await tx.run(direct({ tx_hash: put('ethereum'), chain: 'eth' }), 'patient'); assert.equal(r.status, 'confirmed', r.answer)
  await Promise.all(flood)
  assert.equal((await tx.run(direct({ tx_hash: put('ethereum'), chain: 'eth' }), 'greedy')).status, 'confirmed')
})

test('long amounts are compared digit by digit, whatever separators either side uses', async () => {
  const wei = 50081673847839508n, h = put('ethereum', { value: hex(wei) })
  const go = (written, read) => tx.check(full({ tx_hashes: [h], claims: [claim('value', read, 'ether')] }), `Did ${h} send ${written} ether?`)
  const same = [['0,050081673847839508', '0.050081673847839508'], ['0.050081673847839508', '0,050081673847839508'], [',050081673847839508', '0.050081673847839508'], ['1,234,567.050081673847839508', '1234567.050081673847839508'], ['1.234.567,050081673847839508', '1234567.050081673847839508'], ['1 234 567,050081673847839508', '1234567.050081673847839508'],
    ['50,081,673,847,839,508', '50081673847839508'], ['50081673847839508', '50,081,673,847,839,508'], ['1,234', '1234'], ['1,250.5', '1250.5'], ['0,05', '0.05'], ['0xb1ec9ab6ab5c04', '0xb1ec9ab6ab5c04']]
  for (const [a, b] of same) assert.equal(go(a, b), null, `${a} read as ${b}`)
  for (const [a, b] of [['0,050081673847839508', '0.050081673847839507'], ['0,050081673847839508', '0.50081673847839508'], ['0,050081673847839508', '50081673847839508'], ['50,081,673,847,839,508', '50081673847839.508'], ['50,081,673,847,839,508', '50081673847839509']]) assert.match(go(a, b), /is not in the question/, `${a} read as ${b}`)
  const say = async v => (await tx.run(full({ tx_hashes: [h], claims: [claim('value', v, 'ether')] }))).answer
  for (const v of ['0,050081673847839508', '0.050081673847839508']) assert.match(await say(v), /^Yes: the value is 0\.050081673847839508 ETH/)
  for (const v of ['0,050081673847839507', '0.050081673847839509']) assert.match(await say(v), /^No: /)
})
test('readings: invented values are refused, equal ones match', () => {
  const h = H(12345), q = `Did ${h} on matic send 1,250.5 POL to ${B}?`, f = full({ tx_hashes: [h], chains: ['matic'], claims: [claim('value', '1,250.5', 'POL'), claim('to', B)], wallets: [B] })
  assert.equal(tx.check(f, q), null)
  assert.match(tx.check({ ...f, tx_hashes: [H(1)] }, q), /not in the question/)
  assert.match(tx.check({ ...f, chains: ['Base'] }, q), /chain Base/)
  assert.match(tx.check({ ...f, claims: [claim('value', '9', 'POL')] }, q), /9 is not/)
  assert.equal(tx.key(f), tx.key({ ...f, chains: ['Polygon'], claims: [claim('to', B), claim('value', '1250.5', 'MATIC')] }))
  assert.notEqual(tx.key(f), tx.key({ ...f, claims: [] }))
})

