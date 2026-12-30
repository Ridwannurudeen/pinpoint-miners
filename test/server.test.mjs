import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { server } from '../src/server.mjs'
import { question, direct } from '../src/direct.mjs'
import { count } from '../src/reader.mjs'

let port
before(async () => { process.env.MINER_KEY = 'test-key'; server.listen(0, '127.0.0.1'); await once(server, 'listening'); port = server.address().port })
after(() => { delete process.env.MINER_KEY; server.close(); server.closeAllConnections() })
const post = (path, headers, body = '{"query":""}') => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers, body })

test('a question without the right key is refused', async () => {
  for (const headers of [{}, { 'x-api-key': 'wrong' }, { 'x-api-key': 'test-kez' }, { 'x-api-key': '' }]) assert.equal((await post('/cve', headers)).status, 401)
})
test('the right key is answered, and unknown paths and bad bodies are not', async () => {
  const key = { 'x-api-key': 'test-key' }, res = await post('/cve', key)
  assert.equal(res.status, 200)
  assert.equal((await res.json()).status, 'invalid_input')
  assert.equal((await post('/nothing', key)).status, 404)
  assert.equal((await post('/cve', key, '{')).status, 400)
  assert.equal((await post('/cve', key, 'x'.repeat(60001))).status, 413)
})
test('item 14: a direct() parser that throws is caught and answered as JSON 500, not left unhandled', async () => {
  const key = { 'x-api-key': 'test-key' }, original = direct.cve
  direct.cve = () => { throw new TypeError('boom') }
  try {
    const res = await post('/cve', key, '{"cve_id":"CVE-1"}')
    assert.equal(res.status, 500)
    assert.deepEqual(await res.json(), { error: 'internal error' })
  } finally { direct.cve = original }
  assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200)
})
test('a caller that hangs up halfway does not stop the server', async () => {
  const s = net.connect(port, '127.0.0.1')
  await once(s, 'connect')
  s.write('POST /cve HTTP/1.1\r\nhost: x\r\nx-api-key: test-key\r\ncontent-length: 500\r\n\r\n{"query":')
  await new Promise(r => setTimeout(r, 100))
  s.destroy()
  await new Promise(r => setTimeout(r, 100))
  assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200)
})
test('a short field that is far too long is refused at once', async () => {
  const key = { 'x-api-key': 'test-key' }
  for (const [path, field] of [['/sanctions', 'name'], ['/hashprice', 'block_height'], ['/cve', 'cve_id']]) {
    const res = await post(path, key, JSON.stringify({ [field]: 'a' + ' '.repeat(50000) + 'b' })); assert.equal(res.status, 400); assert.match((await res.json()).error, new RegExp(`^${field} is too long`))
  }
  const t = performance.now(), many = Array.from({ length: 5000 }, (_, i) => i + 1000).join(' ')
  assert.equal(question('invoice', { query: many, invoice: many }), many); assert.ok(performance.now() - t < 200)
})
test('questions are saved only when a file is set, and a failure to save does not lose the reply', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pilots-')), file = path.join(dir, 'q.jsonl'), key = { 'x-api-key': 'test-key' }
  try {
    process.env.QUESTION_LOG = file; assert.equal((await post('/cve', key, '{"cve_id":"CVE-1"}')).status, 200)
    process.env.QUESTION_LOG = path.join(dir, 'no', 'q.jsonl'); assert.equal((await post('/cve', key, '{"cve_id":"CVE-2"}')).status, 200)
    delete process.env.QUESTION_LOG; assert.equal((await post('/cve', key, '{"cve_id":"CVE-3"}')).status, 200)
    await new Promise(r => setTimeout(r, 50))
    assert.deepEqual(fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l).body.cve_id), ['CVE-1'])
  } finally { delete process.env.QUESTION_LOG; fs.rmSync(dir, { recursive: true }) }
})
test('one caller cannot use up the day, and the day has a ceiling', async () => {
  const headers = ip => ({ 'x-api-key': 'test-key', 'x-real-ip': ip }), question = '{"query":" "}'
  for (let i = 0; i < 2000; i++) assert.equal((await post('/cve', headers('203.0.113.1'), question)).status, 200)
  assert.equal((await post('/cve', headers('203.0.113.1'), question)).status, 429)
  assert.equal((await post('/cve', headers('203.0.113.2'), question)).status, 200)
  count('gpt-6-luna', 11e6, 0)
  assert.equal((await post('/cve', headers('203.0.113.3'), question)).status, 429)
  assert.equal((await (await post('/onchain', headers('203.0.113.3'), '{"address":"0x12"}')).json()).status, 'invalid_input')
})
