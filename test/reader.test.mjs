import test from 'node:test'
import assert from 'node:assert/strict'
import { read, numberInText, blockNumber, misfit, configured } from '../src/reader.mjs'
import { ask } from '../src/server.mjs'
import { hashpriceAt } from '../src/hashprice.mjs'
import { onchain, chainOf } from '../src/onchain.mjs'
import { cve } from '../src/cve.mjs'

// A reader that gives the listed replies in turn; an Error is thrown.
const fake = (...replies) => { const r = { name: 'fake', calls: 0, read: async () => { const x = replies[Math.min(r.calls++, replies.length - 1)]; if (x instanceof Error) throw x; return x } }; return r }
const at = (...heights) => ({ topic: 'mining_revenue', coin: null, when: heights.length ? 'height' : 'not_stated', heights: heights.map(String), hashes: [], date: null, fees: 'block', money: 'sats', per: 'ph', claim: null, fleet: null, fleet_unit: 'ph', joules_per_th: null, usd_per_kwh: null, usd_per_btc: null })
const Q = 'hashprice at block 800000 or 700000?'

for (const [n, text] of [[1234.5, 'total 1,234.50'], [1250, '€1.250,00'], [1234.5, "1'234.50"], [19000000, 'block 19 million'], [1000000, 'block one million (1,000,000)'], [709632, 'Taproot block, 709,632'], [500, 'height minus 500'], [-500, 'height -500'], [16, 'block 0x10'], [12, 'a dozen pens'], [25, 'twenty-five chairs'], [0.12, '@ .12'], [17000000, '17 000 000'], [1200000, '1.2m'], [60, 'PAPER-A4,60,4.35'], [4.35, 'PAPER-A4,60,4.35']])
  test(`number found: ${n} in "${text}"`, () => assert.equal(numberInText(n, text), true))
for (const [n, text] of [[500, 'block 5000'], [12.5, 'total 125'], [800000, 'latest block'], [7, 'item A17'], [1250.5, '€1.250,00'], [3, 'none given'], [234, 'total 1,234.50']])
  test(`number not found: ${n} in "${text}"`, () => assert.equal(numberInText(n, text), false))

for (const [text, n] of [['19,000,000', 19000000], ['0x121eac0', 19000000], ['19 million', 19000000], ['18.5m', 18500000], ['nineteen million', 19000000], ['eight hundred and forty thousand', 840000], ['block 709 632', 709632], ['1.000.000', 1000000], ['minus 500', -500], ['-5', -5], ['12.5', 12.5], ['700,000.5', 700000.5], ['Half-millionth', 500000], ['half a million', 500000], ['the 800,000th block', 800000], ['one-millionth', 1000000], ['a million', 1000000], ['#800000', 800000], ['the merge', NaN], ['0xzz', NaN], ['', NaN]])
  test(`block number "${text}"`, () => assert.equal(blockNumber(text), n))

test('two readers that agree are read once', async () => {
  const a = fake(at(800000)), b = fake(at(800000))
  assert.deepEqual((await read(hashpriceAt, Q, [a, b])).fields.heights, ['800000']); assert.equal(a.calls + b.calls, 2)
})
test('a disagreement goes to a second round and the majority wins', async () => {
  assert.deepEqual((await read(hashpriceAt, Q, [fake(at(800000)), fake(at(700000), at(800000))])).fields.heights, ['800000'])
})
test('a lasting disagreement gives no reading', async () => {
  assert.equal((await read(hashpriceAt, Q, [fake(at(800000)), fake(at(700000))])).fields, null)
})
test('looking for a number stays fast in a long question', () => {
  const t = performance.now(); for (const q of ['1'.repeat(60000), '1.'.repeat(30000), '1,'.repeat(30000)]) assert.equal(numberInText(77.25, q), false)
  assert.ok(performance.now() - t < 1000); assert.equal(numberInText(1200000, 'about 1.2 million'), true)
})
test('a value that is not in the question is refused', async () => {
  assert.equal((await read(hashpriceAt, Q, [fake(at(812345)), fake(at(812345))])).fields, null)
})
test('one provider down: the other must agree with itself', async () => {
  const down = fake(new Error('HTTP 500'))
  assert.deepEqual((await read(hashpriceAt, Q, [down, fake(at(800000))])).fields.heights, ['800000'])
  assert.equal((await read(hashpriceAt, Q, [down, fake(at(800000), at(700000))])).fields, null)
})
test('all providers down is a source failure, not a guess', async () => {
  assert.equal((await ask('hashprice', { query: Q }, [fake(new Error('HTTP 500'))])).status, 'cannot_determine')
  assert.equal((await ask('hashprice', { query: Q }, [])).status, 'cannot_determine')
})
test('a reply that does not fit the schema is refused', () => {
  assert.match(misfit(hashpriceAt.schema, { topic: 'mining_revenue', coin: null, when: 'height' }), /heights is absent/)
  assert.match(misfit(hashpriceAt.schema, { ...at(1), when: 'soon' }), /not an allowed value/)
  assert.match(misfit(hashpriceAt.schema, { ...at(), heights: [1] }), /is number/)
  assert.equal(misfit(hashpriceAt.schema, at(1)), null)
})
test('readers are set up only for the keys present', () => {
  assert.deepEqual(configured({ ANTHROPIC_API_KEY: '', DEEPSEEK_API_KEY: 'x' }).map(r => r.name), ['deepseek-flash', 'deepseek-flash'])
  assert.deepEqual(configured({ ANTHROPIC_API_KEY: 'x', DEEPSEEK_API_KEY: 'x' }).map(r => r.name), ['claude-haiku-5-5', 'deepseek-flash'])
})

const status = async (spec, f) => (await spec.run(f)).status
test('hashprice never falls back to the latest block', async () => {
  assert.equal(await status(hashpriceAt, at()), 'cannot_determine')
  assert.equal(await status(hashpriceAt, at(-500)), 'invalid_input')
  assert.equal(await status(hashpriceAt, { ...at(), when: 'date' }), 'cannot_determine')
  assert.equal(await status(hashpriceAt, at(1, 2, 3, 4, 5, 6)), 'cannot_determine')
  assert.equal(await status(hashpriceAt, { ...at(), when: 'height', hashes: ['0000abc'] }), 'invalid_input')
  assert.equal(await status(hashpriceAt, { ...at(), when: 'date', date: '2008-12-31' }), 'invalid_input')
  assert.equal(await status(hashpriceAt, { ...at(), when: 'date', date: '2999-01-01' }), 'cannot_determine')
  assert.equal(await status(hashpriceAt, { ...at(5), coin: 'Litecoin' }), 'cannot_determine')
  assert.equal(await status(hashpriceAt, { ...at(5), coin: 'Bitcoin Cash' }), 'cannot_determine')
  assert.equal(await status(hashpriceAt, { ...at(-5), coin: 'bitcoin mainnet' }), 'invalid_input')
})
const acct = { topic: 'account_at_block', addresses: ['0x' + 'a'.repeat(40)], chains: [], blocks: ['5'], metric: 'balance', token: null, claim: null, details: false }
test('onchain declines what it cannot answer', async () => {
  for (const [change, want] of [[{ blocks: [] }, 'cannot_determine'], [{ blocks: ['-1'] }, 'invalid_input'], [{ addresses: ['0x12'] }, 'invalid_input'], [{ addresses: [] }, 'cannot_determine'], [{ chains: ['solana'] }, 'cannot_determine'], [{ chains: ['avalanche'], token: 'AVAX' }, 'cannot_determine'], [{ token: 'USDC' }, 'invalid_input'], [{ topic: 'other' }, 'invalid_input']])
    assert.equal(await status(onchain, { ...acct, ...change }), want, JSON.stringify(change))
})
test('onchain finds the chain in the question', () => {
  const a = acct.addresses[0]
  assert.equal(onchain.check({ ...acct, chains: ['ethereum'] }, `${a} ETH at block 5`), null)
  assert.equal(onchain.check({ ...acct, chains: ['polygon'] }, `${a} MATIC at block 5`), null)
  assert.match(onchain.check({ ...acct, chains: ['polygon'] }, `${a} ETH at block 5`), /polygon/)
  assert.match(onchain.check({ ...acct, chains: ['base'] }, `${a} ETH at block 5`), /base/)
})
test('onchain knows other names for its chains and keeps test networks apart', () => {
  assert.deepEqual(['Polygon PoS', 'matic network', 'mainnet', 'mainnet ETH', 'Arbitrum One', 'ETH mainnet'].map(chainOf), ['polygon', 'polygon', 'ethereum', 'ethereum', 'arbitrum', 'ethereum'])
  assert.deepEqual(['Sepolia', 'Ethereum Classic', 'Polygon zkEVM', 'Arbitrum Nova', 'base'].map(chainOf), ['sepolia', 'ethereum classic', 'polygon zkevm', 'arbitrum nova', 'base'])
})
test('cve declines what it cannot answer', async () => {
  const f = { topic: 'cvss_lookup', cve_ids: [], cvss_version: null, claim: null, versions: false, details: false }
  assert.equal(await status(cve, f), 'cannot_determine')
  assert.equal(await status(cve, { ...f, cve_ids: ['CVE-2021-44'] }), 'invalid_input')
  assert.equal(await status(cve, { ...f, cve_ids: ['CVE-1990-1234'] }), 'invalid_input')
  assert.equal(await status(cve, { ...f, topic: 'other' }), 'invalid_input')
})

test('each provider gets a correct request and its reply is read', async t => {
  const sent = [], reply = at(800000), json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body); sent.push({ url: String(url), body })
    if (String(url).includes('openai')) return json({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(reply) }] }], usage: { input_tokens: 1, output_tokens: 1 } })
    return String(url).includes('deepseek') ? json({ choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } })
      : json({ id: 'm', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(reply) }], usage: { input_tokens: 1, output_tokens: 1 } })
  })
  const r = await read(hashpriceAt, Q, configured({ ANTHROPIC_API_KEY: 'test', DEEPSEEK_API_KEY: 'test', OPENAI_API_KEY: 'test' }))
  assert.deepEqual([r.fields, r.faults, sent.length], [reply, [], 3])
  const [c, d, o] = ['anthropic', 'deepseek', 'openai'].map(h => sent.find(s => s.url.includes(h)))
  assert.equal(c.url, 'https://api.anthropic.com/v1/messages')
  assert.deepEqual([c.body.model, c.body.output_config.effort, c.body.output_config.format.type], ['claude-haiku-5-5', 'low', 'json_schema'])
  assert.deepEqual([d.url, d.body.model, d.body.response_format.type], ['https://api.deepseek.com/chat/completions', 'deepseek-flash', 'json_object'])
  assert.deepEqual([o.url, o.body.model, o.body.text.format.strict, o.body.store], ['https://api.openai.com/v1/responses', 'gpt-6-luna', true, false])
})
