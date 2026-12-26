// Downloads the official OFAC, UN and EU files, then rebuilds sanctions.json and adds new OFAC removals to removals.json. A file that cannot be downloaded keeps its last good copy, and the run then ends as failed.
import fs from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { DATA } from './lib.mjs'

const OFAC = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/'
const FILES = {
  'sdn_advanced.xml': [`${OFAC}SDN_ADVANCED.XML`, '</Sanctions>'],
  'cons_advanced.xml': [`${OFAC}CONS_ADVANCED.XML`, '</Sanctions>'],
  'un.xml': ['https://scsanctions.un.org/resources/xml/en/consolidated.xml', '</CONSOLIDATED_LIST>'],
  'eu.csv': ['https://webgate.ec.europa.eu/fsd/fsf/public/files/csvFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw']
}
const RAW = new URL('raw/', DATA)
fs.mkdirSync(RAW, { recursive: true })

function ending(file) {
  const fd = fs.openSync(file), size = fs.fstatSync(fd).size, buf = Buffer.alloc(Math.min(size, 200))
  fs.readSync(fd, buf, 0, buf.length, size - buf.length); fs.closeSync(fd)
  return buf.toString('utf8').trimEnd()
}

async function download(name, [url, end]) {
  const part = new URL(`${name}.part`, RAW), res = await fetch(url, { headers: { 'accept-encoding': 'identity' }, signal: AbortSignal.timeout(300000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(part))
  // The CSV has no closing mark, so its length is checked if the server states it. If not, it is sent in chunks, and a cut-off transfer fails above.
  const length = res.headers.get('content-length')
  if (end ? !ending(part).endsWith(end) : length !== null && fs.statSync(part).size !== Number(length)) throw new Error('the download is incomplete')
  fs.renameSync(part, new URL(name, RAW))
}

await Promise.all(Object.entries(FILES).map(async ([name, from]) => {
  let e
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 20000 * i))
    try { return await download(name, from) } catch (x) { e = x }
  }
  if (!fs.existsSync(new URL(name, RAW))) throw new Error(`${name}: ${e.message}`)
  console.error(`${name}: ${e.message}; the last copy is used`)
  process.exitCode = 1
}))
await import('./build-sanctions.mjs')
await import('./build-removals.mjs')
