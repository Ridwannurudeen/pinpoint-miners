import { pathToFileURL } from 'node:url'

export class SourceError extends Error {}

// Where sanctions.json and the downloaded lists are kept.
export const DATA = process.env.DATA_DIR ? pathToFileURL(`${process.env.DATA_DIR}/`) : new URL('../data/', import.meta.url)

export const invalid = (answer, missing = []) => ({ status: 'invalid_input', answer, missing })
export const unknown = (answer, missing = []) => ({ status: 'cannot_determine', answer, missing })
export const answered = (answer, fields, as_of, source) => ({ status: 'answered', answer, ...fields, as_of, source, missing: fields.missing ?? [] })

const sleep = ms => new Promise(r => setTimeout(r, ms))

// Reads a JSON reply, but never more than this once unpacked, so that no source can fill the memory.
const MAX_REPLY = 10e6
async function jsonOf(res) {
  const chunks = []; let size = 0
  for await (const c of res.body) { size += c.length; if (size > MAX_REPLY) throw new Error('the reply is too large'); chunks.push(c) }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)))
}

export async function getJson(url, { timeout = 20000, tries = 2, body } = {}) {
  let last
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(700 * i)
    try {
      const res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { accept: 'application/json', 'user-agent': 'pilot-miner/0.1', ...(body && { 'content-type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(timeout)
      })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await jsonOf(res)
    } catch (e) { last = e }
  }
  throw new SourceError(`${new URL(url).host}: ${last.message}`)
}

// At most `max` calls in any `windowMs` window, and at most `parallel` in flight.
export function limiter({ max = Infinity, windowMs = 0, parallel = Infinity }) {
  const starts = [], queue = []
  let active = 0, timer = null
  const pump = () => {
    while (queue.length && active < parallel) {
      const now = Date.now()
      while (starts.length && now - starts[0] >= windowMs) starts.shift()
      if (starts.length >= max) {
        timer ??= setTimeout(() => { timer = null; pump() }, windowMs - (now - starts[0]) + 5)
        return
      }
      starts.push(now); active++
      const { fn, resolve, reject } = queue.shift()
      fn().then(resolve, reject).finally(() => { active--; pump() })
    }
  }
  return fn => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); pump() })
}

export function memo(fn, limit = 2000, ttl = Infinity) {
  const cache = new Map()
  return key => {
    if (!cache.has(key) || Date.now() - cache.get(key).at > ttl) {
      if (cache.size >= limit) cache.delete(cache.keys().next().value)
      const p = fn(key); cache.set(key, { p, at: Date.now() })
      p.catch(() => cache.delete(key))
    }
    return cache.get(key).p
  }
}

// Whether a figure the asker states fits the real one, in words. `within` is the share it may be off.
export function judge({ figure, compare }, real, within = 0) {
  const words = { above: 'above', at_least: 'at least', below: 'below', at_most: 'at most' }[compare]
  if (words) return `${{ above: real > figure, at_least: real >= figure, below: real < figure, at_most: real <= figure }[compare] ? 'Yes, it is' : 'No, it is not'} ${words} ${figure}: `
  if (Math.abs(figure - real) <= (within + 1e-12) * Math.abs(real)) return `Yes, ${figure} is right${within ? ` to within ${within * 100}%` : ''}: `
  const times = figure / real, off = Math.abs(times - 1) * 100
  return `No, ${figure} is ${!Number.isFinite(times) ? 'wrong' : times > 10 ? `${Number(times.toPrecision(3))} times the real figure` : `${Number(off.toPrecision(2))}% too ${times > 1 ? 'high' : 'low'}`}: `
}

// Entries per sanctions list.
export const sizes = parties => parties.reduce((n, p) => ({ ...n, [p.list]: n[p.list] + 1 }), { 'OFAC SDN': 0, 'OFAC Consolidated': 0, 'UN Security Council': 0, 'EU Consolidated': 0 })

// A list that shrinks a lot or goes back in time points to a broken download or a changed format, so the old one is kept.
export function fault(old, now) {
  const before = sizes(old.parties), after = sizes(now.parties)
  for (const [list, n] of Object.entries(before)) if (after[list] < 0.9 * n) return `${list} fell from ${n} to ${after[list]} entries`
  for (const k of ['ofac', 'un', 'eu']) if (!now.issued[k] || now.issued[k] < old.issued[k]) return `the ${k} list is dated ${now.issued[k]}, before ${old.issued[k]}`
  return null
}
