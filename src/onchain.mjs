import { getJson, memo, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText, blockNumber } from './reader.mjs'

// PublicNode (publicnode.com/terms, Automated Access) and BlockVectra (blockvectra.com/en/terms, sections 14 and 22) allow
// automated use without a key, but only serve recent state (PublicNode asks for a personal token for archive requests,
// BlockVectra keeps the most recent 1000 blocks), so they confirm recent blocks and the nodes already listed cover older
// ones. dRPC is kept because no keyless provider with confirmed terms serves Polygon PoS state at old blocks (PublicNode
// needs a token for archive data, BlockVectra keeps recent state, Nodies asks for a paid plan on Polygon), so it is still
// needed for two sources to agree on a past block there.
const CHAINS = {
  ethereum: { coin: 'ETH', explorer: 'https://etherscan.io', rpcs: ['https://eth.drpc.org', 'https://rpc.mevblocker.io', 'https://eth-mainnet.public.blastapi.io', 'https://ethereum-rpc.publicnode.com', 'https://api.blockvectra.com/v1/eth_mainnet/public'] },
  polygon: { coin: 'POL', explorer: 'https://polygonscan.com', rpcs: ['https://polygon.drpc.org', 'https://rpc-mainnet.matic.quiknode.pro', 'https://polygon-bor-rpc.publicnode.com', 'https://api.blockvectra.com/v1/polygon_mainnet/public'] },
  arbitrum: { coin: 'ETH', explorer: 'https://arbiscan.io', rpcs: ['https://arbitrum-one.public.blastapi.io', 'https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-public.nodies.app', 'https://arbitrum-one-rpc.publicnode.com', 'https://api.blockvectra.com/v1/arb_mainnet/public'] }
}

// The chain a wording such as "Polygon PoS", "matic network" or "mainnet" stands for; test networks and other chains keep their own name.
export function chainOf(name) {
  const n = name.toLowerCase().trim()
  if (/sepolia|goerli|holesky|hoodi|amoy|mumbai|nova|testnet|zkevm|classic|pow\b/.test(n)) return n
  return /^(ethereum|ether|eth|mainnet|l1)\b/.test(n) ? 'ethereum' : /^(polygon|matic|pol)\b/.test(n) ? 'polygon' : /^arb(itrum)?\b/.test(n) ? 'arbitrum' : n
}

async function rpc(url, method, params) {
  const r = await getJson(url, { timeout: 12000, tries: 2, body: { jsonrpc: '2.0', id: 1, method, params } })
  if (r?.error || r?.result == null) throw new SourceError(`${new URL(url).host}: ${r?.error?.message ?? 'no result'}`)
  return r.result
}

// First provider to answer wins; a second one is given a few seconds to confirm or contradict it.
async function read(chain, method, params) {
  const calls = CHAINS[chain].rpcs.map(async u => ({ host: new URL(u).host, value: BigInt(await rpc(u, method, params)) }))
  let first
  try { first = await Promise.any(calls) } catch (e) { throw new SourceError(e.errors.map(x => x.message).join('; ')) }
  const others = calls.map(p => p.then(v => v.host !== first.host ? v : Promise.reject()))
  const second = await Promise.race([Promise.any(others).catch(() => null), new Promise(r => setTimeout(r, 4000, null))])
  if (second && second.value !== first.value) throw new SourceError(`${first.host} and ${second.host} disagree`)
  return { value: first.value, hosts: [first.host, second?.host].filter(Boolean) }
}
const firstOk = async (chain, method, params) => {
  try { return await Promise.any(CHAINS[chain].rpcs.map(u => rpc(u, method, params))) } catch (e) { throw new SourceError(e.errors.map(x => x.message).join('; ')) }
}
const blockTime = memo(async key => {
  const [chain, block] = key.split(':')
  const b = await firstOk(chain, 'eth_getBlockByNumber', ['0x' + Number(block).toString(16), false])
  return new Date(Number(b.timestamp) * 1000).toISOString()
})

export function formatUnits(wei) {
  const s = wei.toString().padStart(19, '0')
  return (s.slice(0, -18) + '.' + s.slice(-18)).replace(/\.?0+$/, '')
}

async function run({ topic, addresses, chains, blocks: written, metric, token, claim, details }) {
  const blocks = written.map(blockNumber)
  if (topic === 'other' || metric === 'other') return invalid('This service reads a native-coin balance or a transaction count for one address at a stated block.')
  const accounts = [...new Set(addresses.map(a => a.toLowerCase()))], bad = addresses.find(a => !/^0x[0-9a-f]{40}$/i.test(a)), named = [...new Set(chains.map(chainOf))]
  if (bad) return invalid(`"${bad}" is not a valid address: it needs 0x followed by exactly 40 hexadecimal characters.`, ['a valid address'])
  if (blocks.some(b => b < 0 || !Number.isInteger(b))) return invalid('A block number must be a whole number, zero or higher.', ['a valid block number'])
  if (!accounts.length) return unknown('No account address was given.', ['the account address (0x and 40 hexadecimal characters)'])
  if (accounts.length > 1) return unknown('More than one address was given; ask about one at a time.', ['one address'])
  const other = named.find(c => !Object.hasOwn(CHAINS, c))
  if (other) return unknown(`${other} is not covered. Chains covered: ethereum, polygon, arbitrum.`, [`a data source for ${other}`])
  if (token !== null) return invalid(`This service reads native-coin balances, not ${token} holdings.`)
  if (named.length > 1) return unknown(`The question names more than one chain (${named.join(', ')}).`, ['one chain'])
  if (!blocks.length) return unknown('No block number was given, and the answer depends on it.', ['the block number'])
  if (new Set(blocks).size > 1) return unknown(`The question gives more than one block (${blocks.join(', ')}).`, ['one block number'])
  const chain = named[0] ?? 'ethereum'
  const block = blocks[0], tag = '0x' + block.toString(16)
  const tip = Number(await firstOk(chain, 'eth_blockNumber', []))
  if (block > tip) return unknown(`Block ${block} does not exist yet on ${chain}; the latest is ${tip}.`, [`${chain} reaching block ${block}`])

  const address = accounts[0], coin = CHAINS[chain].coin
  const get = m => read(chain, m === 'balance' ? 'eth_getBalance' : 'eth_getTransactionCount', [address, tag])
  const [r, extra, time, code] = await Promise.all([
    get(metric), get(metric === 'balance' ? 'tx_count' : 'balance').catch(() => null),
    blockTime(`${chain}:${block}`).catch(() => null), firstOk(chain, 'eth_getCode', [address, tag]).catch(() => null)
  ])
  const [wei, count] = metric === 'balance' ? [r.value, extra?.value] : [extra?.value, r.value], bal = wei === undefined ? null : formatUnits(wei)
  const sent = count === undefined ? null : Number(count)
  // Since EIP-7702 a wallet can carry a short pointer to a contract's code and is still a wallet.
  const kind = code === null ? null : code === '0x' ? 'a wallet or unused address, not a contract' : code.startsWith('0xef0100') ? 'a wallet that delegates to a contract' : 'a contract'
  const more = !details ? '' : [kind && ` The address was ${kind} at that block.`, metric === 'balance' ? sent !== null && ` Its nonce (transactions sent) was ${sent}.` : bal !== null && ` Its balance was ${bal} ${coin}.`].filter(Boolean).join('')
  const checked = claim ? judge(claim, metric === 'balance' ? Number(bal) : sent, metric === 'balance' ? 0.005 : 0) : ''
  return answered(
    checked + (metric === 'balance' ? `${bal} ${coin} was the balance of ${address} at ${chain} block ${block}.` : `${r.value} transactions had been sent by ${address} as of ${chain} block ${block} (its nonce).`) + more,
    { chain, address, block, metric, balance_gwei: bal === null ? null : Number(wei) / 1e9, balance_wei: wei?.toString() ?? null, balance: bal, unit: metric === 'balance' ? coin : 'transactions', tx_count: sent, is_contract: kind && kind === 'a contract', confirmed_by: r.hosts.length },
    `block ${block}${time ? ` (${time})` : ''}`, `${metric === 'balance' ? 'eth_getBalance' : 'eth_getTransactionCount'} via ${r.hosts.join(' and ')}`)
}

export const onchain = {
  effort: 'low',
  schema: S.obj({ topic: S.one('account_at_block', 'other'), addresses: S.list(S.text), chains: S.list(S.text), blocks: S.list(S.text), metric: S.one('balance', 'tx_count', 'other'), token: S.maybeText, claim: CLAIM, details: { type: 'boolean' } }),
  guide: `Service: reads one account's native-coin balance (ETH, POL, MATIC) or its transaction count at a stated block.
- topic: "account_at_block" if the question asks what an address held or how many transactions it had sent, even if the address or block is missing or malformed; "other" only if it asks for neither.
- addresses: every account or contract address the question asks about, exactly as written, malformed ones included. Not transaction hashes.
- chains: the network asked about: "ethereum", "polygon" or "arbitrum" (Arbitrum One), otherwise the name as written, test networks included ("sepolia", "base"). Empty if none is named. The word ETH as a coin does not name a chain.
- blocks: each block number asked about, copied exactly as written ("19,000,000", "0x121eac0", "19 million", "-5", "minus 5"). If one block is written in two ways, give both. Do not convert it. A date is not a block.
- metric: "balance" for how much of the native coin the address held, contained or had locked; "tx_count" for its nonce, how many transactions it had sent, or whether it had sent any; "other" only if it asks for neither. If it asks for both, use "balance".
- token: the token symbol or name if the question asks for holdings of a token that is not the chain's native coin, else null. Asking for the native coin inside a token contract (ETH in the WETH contract) is not a token request.
- claim: about the balance in whole coins, or the count. ${CLAIM_GUIDE} Leave it null for a figure given in wei or gwei.
- details: true if the question asks for more than the one figure: both the balance and the nonce, or also whether the address is a contract.`,
  check: (f, q) => {
    const a = f.addresses.find(x => !inText(x, q)); if (a) return `"${a}" is not in the question`
    const said = { ethereum: /eth|mainnet|\bl1\b/i, polygon: /polygon|matic|\bpol\b/i, arbitrum: /\barb/i }
    const c = f.chains.find(x => !(said[chainOf(x)]?.test(q) ?? inText(x, q))); if (c) return `chain ${c} is not in the question`
    const b = f.blocks.find(x => !inText(x, q) || Number.isNaN(blockNumber(x))); if (b !== undefined) return `block ${b} is not in the question`
    if (f.claim && !numberInText(f.claim.figure, q)) return `${f.claim.figure} is not in the question`
    return f.token === null || inText(f.token, q) ? null : `token ${f.token} is not in the question`
  },
  key: f => JSON.stringify(f.topic === 'other' || f.metric === 'other' ? ['other'] : [f.addresses.map(a => a.toLowerCase()).sort(), f.chains.length ? [...new Set(f.chains.map(chainOf))].sort() : ['ethereum'], [...new Set(f.blocks.map(blockNumber))].sort(), f.metric, f.token !== null, f.claim]),
  run
}
