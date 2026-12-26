// Keeps removals.json, everyone OFAC took off the SDN list since 2005. The first run reads all records and takes about 40 minutes; later runs add what is new.
import fs from 'node:fs'
import { DATA } from './lib.mjs'
import { fromArchives, fromChanges } from './ofac-removals.mjs'

const CHANGES = 'https://sanctionslistservice.ofac.treas.gov/changes/', ARCHIVE = 'https://www.treasury.gov/ofac/downloads/'
const FIRST = '2022-09-22' // the change records follow this day; the yearly text files cover the time up to it
const FILE = new URL('removals.json', DATA), LISTS = new URL('sanctions.json', DATA)
const BEFORE = new URL('raw/listed-before.json', DATA) // the lists as they were at the last run: whoever is removed now is still in them

const sleep = s => new Promise(r => setTimeout(r, s * 1000))

// OFAC allows a limited number of requests and says how long to wait beyond that, so they go one by one with a pause.
async function get(url, end) {
  let pause = 3
  for (let i = 0; ; i++) try {
    await sleep(pause)
    const res = await fetch(url, { signal: AbortSignal.timeout(120000) })
    pause = res.status === 429 ? Number(res.headers.get('retry-after') ?? 300) + 20 : 10
    const body = Buffer.from(await res.arrayBuffer())
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    if (end && !body.subarray(-200).toString().trimEnd().endsWith(end)) throw new Error('the download is incomplete')
    return body.toString('utf8')
  } catch (e) {
    if (i === 3) throw new Error(`${url}: ${e.message}`)
  }
}

async function archive() {
  const texts = []
  for (let y = 2005; y <= 2022; y++) texts.push(await get(`${ARCHIVE}${y < 2016 ? 'sdnew' : 'sdnnew'}${String(y).slice(2)}.txt`))
  return { through: 0, issued: FIRST, parties: fromArchives(texts).filter(p => p.removed <= FIRST) }
}

function save(now) {
  fs.writeFileSync(new URL('removals.json.part', DATA), JSON.stringify(now))
  fs.renameSync(new URL('removals.json.part', DATA), FILE)
}

// A damaged file is built anew.
function saved() {
  if (!fs.existsSync(FILE)) return null
  try { const now = JSON.parse(fs.readFileSync(FILE, 'utf8')); return Array.isArray(now.parties) ? now : null } catch (e) { console.error(`removals.json: ${e.message}`); return null }
}

const now = saved() ?? await archive()
const known = new Map(JSON.parse(fs.readFileSync(fs.existsSync(BEFORE) ? BEFORE : LISTS, 'utf8')).parties.filter(p => p.list === 'OFAC SDN').map(p => [p.uid, p]))
const news = []
for (let y = 2023; y <= new Date().getUTCFullYear(); y++) news.push(...JSON.parse(await get(`${CHANGES}history/${y}`)).map(p => p.publicationID).filter(id => id > now.through))
// Saved after each record, so that a run that is stopped goes on where it was.
for (const id of news.sort((a, b) => a - b)) {
  const xml = await get(CHANGES + id, '</sanctionsData>')
  for (const p of fromChanges(xml, known)) if (p.names) now.parties.push(p); else { console.error(`publication ${id} removes entry ${p.uid} without naming it, and it is not known here`); process.exitCode = 1 }
  now.through = id
  now.issued = xml.match(/<datePublished>(\d{4}-\d\d-\d\d)/)[1]
  save(now)
}
fs.copyFileSync(LISTS, BEFORE)
console.log(`${now.parties.length} removals, through publication ${now.through} of ${now.issued}`)
