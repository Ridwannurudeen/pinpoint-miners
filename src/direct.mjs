import { direct as patchDirect } from './patch.mjs'

// Fields sent on their own, as Telegraph does for these four services, need no model to read them.
// Each function returns the same fields a reader would, or null if its main field is absent.
const text = x => typeof x === 'number' ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
const WALLET = /^(?:0x\S*|bc1\S+|(?=\S*\d)[1-9A-HJ-NP-Za-km-z]{25,110})$/i

export const direct = {
  patch: patchDirect,
  onchain(b) {
    const address = text(b.address); if (!address) return null
    const block = text(b.block), metric = text(b.metric)?.toLowerCase() ?? 'balance'
    return { topic: 'account_at_block', addresses: [address], chains: [text(b.chain) ?? 'ethereum'], blocks: block ? [block] : [], metric: ['balance', 'tx_count'].includes(metric) ? metric : 'other', token: null, claim: null, details: false }
  },
  hashprice(b) {
    const height = text(b.block_height)
    return height && { topic: 'mining_revenue', coin: null, when: 'height', heights: [height], hashes: [], date: null, fees: 'block', money: 'sats', per: 'ph', claim: null, fleet: null, fleet_unit: 'ph', joules_per_th: null, usd_per_kwh: null, usd_per_btc: null }
  },
  cve(b) {
    const id = text(b.cve_id)
    return id && { topic: 'cvss_lookup', cve_ids: [id.match(/CVE-\d{4}-\d{4,}/i)?.[0] ?? id], cvss_version: text(b.cvss_version), claim: null, versions: false, details: false }
  },
  sanctions(b) {
    let name = text(b.name); if (!name) return null
    const identifiers = [], imo = name.match(/\bIMO\W{0,3}(\d+)\b/i) ?? name.match(/^(\d{7})$/)
    if (WALLET.test(name)) { identifiers.push({ kind: 'wallet', value: name }); name = '' }
    else if (imo) { identifiers.push({ kind: 'imo', value: imo[1] }); name = name.replace(imo[0], '').replace(/^[\s,()-]+|[\s,()-]+$/g, '') }
    const born = text(b.birth_date)
    return { topic: 'screening', names: name ? [name] : [], identifiers, birth_date: born && /^\d{4}(-\d\d-\d\d)?$/.test(born) ? born : null, other_birth_date: null, other_parties: [], as_of: null, today: true, lists: [], other_lists: [] }
  }
}

const PARTS = { invoice: { invoice: 'Invoice', ledger: 'Ledger' }, regression: { change: 'Change' }, hashprice: { block_height: 'Block height' }, triage: { cve_id: 'CVE' }, cert: { host: 'Host' }, price: { symbol: 'Symbol' }, patch: { patch: 'Patch' } }
// The question to read. Telegraph may send the documents beside it, so any that hold a figure missing from it are added.
export function question(pilot, b) {
  const query = text(b?.query), numbers = s => s.match(/\d+(?:[.,]\d+)*/g) ?? [], known = new Set(numbers(query ?? ''))
  const parts = Object.entries(PARTS[pilot] ?? {}).map(([k, label]) => [label, b?.[k] && typeof b[k] === 'object' ? JSON.stringify(b[k]) : text(b?.[k])])
  const extra = parts.filter(([, v]) => v && (!query || numbers(v).some(n => !known.has(n)))).map(([label, v]) => `${label}: ${v}`)
  return [query, ...extra].filter(Boolean).join('\n\n')
}
