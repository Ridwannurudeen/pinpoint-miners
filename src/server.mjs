import http from 'node:http'
import { appendFile } from 'node:fs/promises'
import { createHash, timingSafeEqual } from 'node:crypto'
import { SourceError, unknown, invalid } from './lib.mjs'
import { read, configured, usage, spentToday } from './reader.mjs'
import { direct, question } from './direct.mjs'
import { cve } from './cve.mjs'
import { onchain } from './onchain.mjs'
import { hashpriceAt } from './hashprice.mjs'
import { sanctions } from './sanctions.mjs'
import { invoice } from './invoice.mjs'
import { regression } from './regression.mjs'
import { dns, direct as dnsDirect, fields as dnsFields } from './dns.mjs'
import { email, direct as emailDirect, fields as emailFields } from './email.mjs'
import { tx, direct as txDirect, fields as txFields } from './tx.mjs'
import { triage, direct as triageDirect, fields as triageFields } from './triage.mjs'
import { fx, direct as fxDirect, fields as fxFields } from './fx.mjs'
import { convert, direct as convertDirect, fields as convertFields } from './convert.mjs'
import { cert, direct as certDirect, fields as certFields } from './cert.mjs'
import { price, direct as priceDirect, fields as priceFields } from './price.mjs'
import { patch } from './patch.mjs'
import { temperature, direct as temperatureDirect } from './temperature.mjs'
import { macro, direct as macroDirect } from './macro.mjs'
import { registry, direct as registryDirect } from './registry.mjs'
import { supply, direct as supplyDirect } from './supply.mjs'

Object.assign(direct, { dns: dnsDirect, email: emailDirect, tx: txDirect, triage: triageDirect, fx: fxDirect, convert: convertDirect, cert: certDirect, price: priceDirect })
Object.assign(direct, { temperature: temperatureDirect, macro: macroDirect, registry: registryDirect, supply: supplyDirect })

const FIELDS = {
  invoice: [invoice, ['reconciled', 'discrepancy', 'explanation', 'mismatched_items', 'discrepancies']],
  regression: [regression, ['regression_found', 'verdict', 'summary', 'failing_tests', 'still_failing', 'fixed_tests', 'new_failures', 'not_run']],
  sanctions: [sanctions, ['verdict', 'name', 'matched', 'matches', 'lists', 'match_score']],
  onchain: [onchain, ['chain', 'address', 'block', 'metric', 'balance_gwei', 'balance_wei', 'balance', 'tx_count', 'is_contract']],
  cve: [cve, ['cve_id', 'cvss_score', 'severity', 'cvss_version', 'vector', 'published', 'affected']],
  hashprice: [hashpriceAt, ['block_height', 'difficulty', 'subsidy_sats', 'fees_sats', 'hashprice_sats_per_ph_day', 'hashprice_144_block_sats_per_ph_day', 'hashrate_eh_s', 'hashprice_usd_per_ph_day']],
  dns: [dns, dnsFields],
  email: [email, emailFields],
  tx: [tx, txFields],
  triage: [triage, triageFields],
  fx: [fx, fxFields],
  convert: [convert, convertFields],
  cert: [cert, certFields],
  price: [price, priceFields],
  patch: [patch, ['conclusion', 'passed', 'commit', 'pipeline']],
  temperature: [temperature, ['temperature_c', 'station', 'station_name', 'place', 'observed_at', 'station_distance_km']],
  macro: [macro, ['rate_pct', 'country', 'country_code', 'indicator', 'indicator_code', 'year', 'updated']],
  registry: [registry, ['legal_name', 'registration_id', 'active', 'jurisdiction', 'registered_address', 'incorporated', 'lei', 'entity_status', 'registration_status', 'registered_as', 'registry_authority', 'registry_authority_id', 'headquarters_address', 'alternative_names', 'candidates']],
  supply: [supply, ['total_supply', 'symbol', 'name', 'decimals', 'chain', 'contract', 'block', 'block_time', 'total_supply_raw', 'burn_balances', 'burned_total', 'burned_share_percent', 'confirmed_by']]
}

// For these a question sent along with the fields says more than the fields do. They are the fallback if it cannot be read.
const QUESTION_FIRST = new Set(['hashprice', 'patch', 'dns', 'email', 'tx', 'triage', 'cert', 'price'])
const needsReader = (pilot, body, given) => !given || QUESTION_FIRST.has(pilot) && typeof body.query === 'string' && body.query.trim() !== ''

// Questions read by a model cost money, so there is a ceiling for the day and a share for each caller.
const DAILY_USD = Number(process.env.DAILY_USD ?? 1), DAILY_PER_CALLER = 2000
let callers = { day: '', n: new Map() }
function refused(caller) {
  const day = new Date().toISOString().slice(0, 10)
  if (callers.day !== day) callers = { day, n: new Map() }
  const n = (callers.n.get(caller) ?? 0) + 1
  callers.n.set(caller, n)
  return n > DAILY_PER_CALLER || spentToday() >= DAILY_USD
}

export async function ask(pilot, body, readers = configured(), caller) {
  const [spec, fields] = FIELDS[pilot], query = question(pilot, body), given = body && direct[pilot]?.(body)
  let out
  if (!given && !query) out = invalid('No question was given.', ['a question'])
  else try {
    let asked = given
    if (needsReader(pilot, body, given)) try {
      const { fields: found, faults } = await read(spec, query, readers)
      if (faults.length) console.error(pilot, faults.join(' | '))
      asked = found ?? given
    } catch (e) { if (!given || !(e instanceof SourceError)) throw e; console.error(pilot, e.message) }
    out = asked ? await spec.run(asked, caller) : unknown('The question could not be read with certainty, so nothing was looked up or calculated.', ['a clearer wording of the question'])
  } catch (e) {
    if (!(e instanceof SourceError)) throw e
    out = unknown(`The data source could not be read just now (${e.message}).`, ['a working data source'])
  }
  if (pilot === 'regression' && out.status === 'cannot_determine') Object.assign(out, { verdict: 'inconclusive', summary: out.answer })
  return { status: out.status, answer: out.answer, ...Object.fromEntries(fields.map(f => [f, null])), as_of: null, source: null, ...out }
}

const hash = s => createHash('sha256').update(s).digest()
// Fields that hold whole texts. Any other field is a name, a number or an identifier, and is short.
const DOCUMENTS = new Set(['query', 'invoice', 'ledger', 'change'])
// Without MINER_KEY the server is open, as Telegraph needs to test a new miner. The daily limits below still apply.
const allowed = req => !process.env.MINER_KEY || timingSafeEqual(hash(req.headers['x-api-key'] ?? ''), hash(process.env.MINER_KEY))

export const server = http.createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
  const pilot = req.url.slice(1).split('?')[0]
  if (pilot === 'health') return send(200, { ok: true, readers: configured().map(r => r.name), usage, spent_today_usd: spentToday() })
  if (req.method !== 'POST' || !Object.hasOwn(FIELDS, pilot)) return send(404, { error: 'unknown path' })
  if (!allowed(req)) return send(401, { error: 'missing or wrong x-api-key' })
  let raw = ''
  req.setEncoding('utf8')
  try {
    for await (const c of req) { raw += c; if (raw.length > 60000) return send(413, { error: 'question too long' }) }
  } catch (e) { return console.error(pilot, `request cut off: ${e.message}`) }
  let body
  try { body = JSON.parse(raw) } catch { return send(400, { error: 'body must be JSON' }) }
  const long = Object.entries(body ?? {}).find(([k, v]) => typeof v === 'string' && v.length > 500 && !DOCUMENTS.has(k) && !(pilot === 'triage' && k === 'cve_id')); if (long) return send(400, { error: `${long[0].slice(0, 40)} is too long` })
  try {
    const given = body && direct[pilot]?.(body)
    const over = needsReader(pilot, body, given) && refused(req.headers['x-real-ip'] ?? 'local')
    if (over && !given) return send(429, { error: 'daily limit reached, try again tomorrow' })
    const out = await ask(pilot, body, over ? [] : undefined, req.headers['x-real-ip'])
    send(200, out)
    // Temporary, to find misunderstood questions; off unless a file is set.
    if (process.env.QUESTION_LOG) await appendFile(process.env.QUESTION_LOG, JSON.stringify({ at: new Date().toISOString(), agent: req.headers['user-agent'], pilot, body, out }) + '\n', { mode: 0o600 }).catch(e => console.error('question log', e.message))
  } catch (e) { console.error(pilot, e); send(500, { error: 'internal error' }) }
})

if (process.argv[1]?.endsWith('server.mjs')) {
  const port = Number(process.env.PORT ?? 8787)
  server.listen(port, '127.0.0.1', () => console.log(`pilots on http://127.0.0.1:${port}`))
}
