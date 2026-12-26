import { answered, unknown, invalid } from './lib.mjs'
import { S, numberInText, inText } from './reader.mjs'

const line = S.obj({ item: S.maybeNumber, code: S.maybeText, name: S.text, qty: S.maybeNumber, unit_price: S.maybeNumber, line_total: S.maybeNumber, pack_size: S.maybeNumber })
const HEADER = ['subtotal', 'discount', 'discount_percent', 'shipping', 'tax_rate_percent', 'tax', 'total']
const KINDS = ['invoice', 'purchase_order', 'receipt', 'ledger']
const doc = S.obj({ kind: S.one(...KINDS), number: S.maybeText, lines: S.list(line), ...Object.fromEntries(HEADER.map(k => [k, S.maybeNumber])), currency: S.maybeText, net_days: S.maybeNumber })

// A name counts as copied if all its words are there: "Pose de 4 portes" gives "Pose de portes".
const split = s => s.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const allWords = (s, q) => { const all = new Set(split(q)); return split(s).every(w => all.has(w)) }
// A currency can be shown by a sign or a word instead of its code.
const SIGNS = /\p{Sc}|dollar|euro|pound|sterling|yen|yuan|rupee|naira|franc|\bkr\b|zł|\brs\b/iu

const cents = x => Math.round((x + Number.EPSILON) * 100) / 100
const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol + 1e-9
const known = (...v) => v.every(x => x !== null)

const words = s => s.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w.length > 3 ? w.replace(/s$/, '') : w)
// `item` is the reader's number for goods that are the same in several documents, however each one words them.
function same(a, b) {
  const numbered = a.item != null && b.item != null
  if (numbered && a.item === b.item) return true
  if (numbered) return a.name !== '' && words(a.name).join(' ') === words(b.name).join(' ') && a.code === b.code
  if (a.code && b.code) return a.code.toLowerCase() === b.code.toLowerCase()
  const names = i => [i.name, i.code].filter(Boolean).map(s => words(s).join(' ')), x = names(a), y = names(b)
  if (x.some(s => s && y.includes(s))) return true
  const p = new Set(words(a.name)), q = new Set(words(b.name)), [s, l] = p.size <= q.size ? [p, q] : [q, p]
  return s.size > 0 && [...s].every(w => l.has(w)) && ![...l].some(w => !s.has(w) && /\d/.test(w))
}

const shorter = (a, b) => { const [s, l] = [words(a), words(b)].sort((x, y) => x.length - y.length); return s.every(w => l.includes(w)) }

// Adds up lines of one document that are the same item at the same price, such as split deliveries.
function merge(lines) {
  const out = []
  for (const i of lines) {
    const m = out.find(x => same(x, i) && x.unit_price === i.unit_price && x.pack_size === i.pack_size)
    if (m && known(m.qty, i.qty)) { m.qty = Number((m.qty + i.qty).toFixed(6)); m.line_total = known(m.line_total, i.line_total) ? cents(m.line_total + i.line_total) : null } else out.push({ ...i })
  }
  return out
}

const worth = l => l.line_total ?? (known(l.qty, l.unit_price) ? cents(l.qty * l.unit_price) : null)

// Puts an order or receipt line and an invoice line in the same unit when one counts packs and the other pieces.
function sameUnit(ref, i) {
  const pieces = l => l.pack_size > 1 ? { ...l, qty: l.qty === null ? null : l.qty * l.pack_size, unit_price: l.unit_price === null ? null : l.unit_price / l.pack_size } : l
  if (ref.pack_size === i.pack_size || !(ref.pack_size > 1 || i.pack_size > 1)) return [ref, i]
  const both = [pieces(ref), pieces(i)]
  if (ref.pack_size > 1 && i.pack_size > 1) return both
  // Only one line states its pack size: the other may still count packs, so the closer reading holds.
  const k = known(ref.qty, i.qty) ? 'qty' : 'unit_price', gap = ([a, b]) => known(a[k], b[k]) ? Math.abs(Math.log(a[k] / b[k])) : 0
  return gap(both) < gap([ref, i]) ? both : [ref, i]
}

// Each fault carries `amount`: how much more (or less) is billed because of it, or null if that cannot be told.
function compare(inv, po, receipt) {
  const out = [], open = [], label = i => i.code ?? (i.name || [...P, ...R].find(x => x.name && same(i, x))?.name || 'an unnamed line')
  const add = (item, type, expected, actual, amount = null, note) => { if (!out.some(d => d.item === item && d.type === type)) out.push({ item, type, expected, actual, amount, ...(note && { note }) }) }
  // An order that states a percentage off, billed at prices that already include it.
  const off = inv.discount === null && inv.discount_percent === null && po?.discount_percent ? 1 - po.discount_percent / 100 : 1
  const I = merge(inv.lines), P = merge(po?.lines ?? []).map(l => off === 1 ? l : { ...l, unit_price: l.unit_price === null ? null : cents(l.unit_price * off), line_total: l.line_total === null ? null : cents(l.line_total * off) }), R = merge(receipt?.lines ?? [])
  // Prefer an exact name before a looser one, so "Bolt M8" never pairs with "Bolt" while its own line exists. Two single lines also pair if one name is empty or only a shorter form of the other (washers, M8 washers).
  const find = (list, i) => list.find(x => i.item != null && x.item === i.item) ?? list.find(x => words(x.name).join(' ') === words(i.name).join(' ') && same(i, x)) ?? list.find(x => same(i, x)) ?? (I.length === 1 && list.length === 1 && shorter(i.name, list[0].name) ? list[0] : undefined)
  if (known(po?.currency ?? null, inv.currency) && po.currency.toUpperCase() !== inv.currency.toUpperCase()) add('currency', 'currency', po.currency, inv.currency)
  if (known(po?.net_days ?? null, inv.net_days) && po.net_days !== inv.net_days) add('payment terms', 'payment_terms', po.net_days, inv.net_days, null, `are ${inv.net_days} days on the invoice and ${po.net_days} days on the order`)
  if (known(po?.shipping ?? null, inv.shipping) && !near(po.shipping, inv.shipping)) add('shipping', 'shipping', po.shipping, inv.shipping, cents(inv.shipping - po.shipping))
  for (const i of I) {
    const p = find(P, i), r = find(R, i), credit = i.qty < 0 || i.line_total < 0
    if (P.length && !p && !credit) add(label(i), 'missing_on_po', null, i.qty ?? worth(i), worth(i))
    if (R.length && !r && !credit && i.qty !== null) add(label(i), 'missing_on_receipt', i.qty, null, P.length && !p ? 0 : worth(i))
    const [o, io] = p ? sameUnit(p, i) : [null, i], [g, ig] = r ? sameUnit(r, i) : [null, i]
    const billed = known(io.qty, o?.unit_price ?? io.unit_price) ? io.qty * (o?.unit_price ?? io.unit_price) : i.line_total
    const wrong = [[o, io, 'ordered'], [g, ig, 'received']].filter(([x, y]) => x && known(x.qty, y.qty) && !near(x.qty, y.qty, 1e-6))
    const part = o && g && wrong.length === 1 && wrong[0][0] === o && known(g.qty, ig.qty) && io.qty < o.qty
    if (part) open.push(`${Number((o.qty - io.qty).toFixed(6))} of ${label(i)}`)
    else if (wrong.length) {
      const [x, y] = wrong.sort((a, b) => a[0].qty / a[1].qty - b[0].qty / b[1].qty)[0]
      add(label(i), 'quantity', x.qty, y.qty, billed !== null && y.qty ? cents(billed * (1 - x.qty / y.qty)) : null, wrong.length > 1 && wrong[0][0].qty !== wrong[1][0].qty ? `quantity is ${i.qty} on the invoice, but ${wrong.map(([z, , how]) => `${z.qty} ${how}`).join(' and ')}` : undefined)
    }
    if (o && known(o.unit_price, io.unit_price)) { if (!near(o.unit_price, io.unit_price, o === p && io === i ? 1e-6 : 0.005)) add(label(i), 'unit_price', o.unit_price, io.unit_price, io.qty === null ? null : cents((io.unit_price - o.unit_price) * io.qty)) }
    // A price for the whole line, with no unit price to compare.
    else if (o && !wrong.length && known(worth(p), worth(i)) && !near(worth(p), worth(i))) add(label(i), 'line_total', worth(p), worth(i), cents(worth(i) - worth(p)))
    if (known(i.qty, i.unit_price, i.line_total) && !near(cents(i.qty * i.unit_price), i.line_total)) add(label(i), 'line_total', cents(i.qty * i.unit_price), i.line_total, cents(i.line_total - i.qty * i.unit_price))
  }
  const billedAs = (list, x) => find(I, x) || I.some(i => find(list, i) === x)
  for (const x of P) if (!billedAs(P, x)) {
    // Ordered, not delivered and not billed yet.
    if (R.length && !find(R, x)) open.push(x.qty === null ? label(x) : `${x.qty} of ${label(x)}`)
    else add(label(x), 'missing_on_invoice', x.qty, null, worth(x) === null ? null : -worth(x))
  }
  for (const x of R) if (!billedAs(R, x)) add(label(x), 'missing_on_invoice', x.qty, null)

  const totals = I.map(worth)
  const sum = !I.length || totals.includes(null) ? null : cents(totals.reduce((a, b) => a + b, 0))
  const shipping = inv.shipping ?? 0, discount = inv.discount ?? (inv.discount_percent !== null && sum !== null ? cents(sum * inv.discount_percent / 100) : 0)
  const agreed = off !== 1 || sum === null ? null : po?.discount_percent ? cents(sum * po.discount_percent / 100) : po?.discount && !out.length && !open.length ? po.discount : null
  if (agreed !== null && !near(agreed, discount, 0.01)) add('discount', 'discount', agreed, discount, cents(agreed - discount))
  // The subtotal may already be net of the discount and may include shipping.
  const forms = sum === null ? [] : [[0, 0], [1, 0], [0, 1], [1, 1]].map(([d, f]) => cents(sum - d * discount + f * shipping))
  if (inv.subtotal !== null && sum !== null && !forms.some(x => near(inv.subtotal, x))) add('subtotal', 'subtotal', sum, inv.subtotal, cents(inv.subtotal - sum))
  const sub = inv.subtotal ?? sum, rate = inv.tax_rate_percent ?? po?.tax_rate_percent ?? null
  // Tax worked out and rounded line by line can differ from the tax on the sum by half a cent a line.
  const slack = Math.max(0.01, 0.005 * (I.length + 1))
  if (sub !== null) {
    const right = sum !== null && (inv.subtotal === null || forms.some(x => near(inv.subtotal, x))), net = right ? sum - discount : sub - discount
    // Discount and shipping may or may not be part of the taxed amount.
    const due = rate === null ? [] : [net, net + shipping, right ? sum : sub].map(b => cents(b * rate / 100))
    if (known(inv.tax) && due.length && !due.some(d => near(d, inv.tax, slack))) add('tax', 'tax', due[0], inv.tax, cents(inv.tax - due[0]))
    if (inv.total !== null) {
      const want = (inv.tax !== null ? [inv.tax] : due.length ? due : [0]).map(t => cents(net + shipping + t))
      if (!want.some(w => near(w, inv.total, inv.tax === null ? slack : 0.01))) add('total', 'total', want[0], inv.total, cents(inv.total - want[0]))
    }
  }
  // An order total may be stated before tax or shipping, so with lines it only has to equal one of the invoice's own sums.
  if (!out.length && !open.length && known(po?.total ?? null, inv.total)) {
    const own = I.length ? [inv.total, inv.subtotal, sum, cents(inv.total - (inv.tax ?? 0)), cents(inv.total - (inv.shipping ?? 0)), sum === null ? null : cents(sum - discount)] : [inv.total]
    if (!own.some(x => x !== null && near(x, po.total, x === inv.total ? slack : 0.01))) add('total', 'total', po.total, inv.total, cents(inv.total - po.total))
  }
  return { out, open }
}

function againstLedger(inv, ledger) {
  const entries = ledger.lines.length ? ledger.lines : [{ code: null, name: ledger.number ?? '', line_total: ledger.total }]
  // One invoice posted as a whole: the ledger names the invoice, the supplier or an account, not the goods.
  if (!entries.some(l => inv.lines.some(i => same(l, i)))) {
    const sums = inv.lines.map(worth), whole = inv.total ?? (sums.length && !sums.includes(null) ? cents(sums.reduce((a, b) => a + b, 0)) : null)
    const id = s => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), prefix = id(inv.number).match(/^\p{L}+/u)?.[0], text = l => id(l.name + (l.code ?? ''))
    const digits = (inv.number ?? '').match(/\d{3,}/g)?.at(-1)
    const named = inv.number ? entries.filter(l => text(l).includes(id(inv.number)) || digits && `${l.name} ${l.code ?? ''}`.split(/\D+/).includes(digits)) : []
    if (!named.length && prefix && entries.every(l => new RegExp(`${prefix}\\d`, 'u').test(text(l)))) return [{ item: inv.number, type: 'total', expected: whole, actual: null, amount: whole, note: 'is not in the ledger' }]
    const posted = (named.length ? named : entries).map(worth).filter(x => x !== null)
    if (whole === null || !posted.length) return null
    const all = cents(posted.reduce((a, b) => a + b, 0))
    const times = named.length > 1 ? posted.filter(x => near(x, whole)).length : 0
    if (times > 1 && !near(all, whole)) return [{ item: inv.number, type: 'total', expected: whole, actual: all, amount: cents(all - whole), note: `is posted ${times} times in the ledger, ${all} in all instead of ${whole}` }]
    if ([...posted, all].some(x => near(x, whole))) return []
    const actual = [...posted, all].sort((a, b) => Math.abs(a - whole) - Math.abs(b - whole))[0]
    return [{ item: inv.number ?? 'total', type: 'total', expected: whole, actual, amount: cents(actual - whole), note: `is ${whole} on the invoice and ${actual} in the ledger` }]
  }
  const out = []
  for (const i of inv.lines) {
    const item = i.code ?? i.name, exact = entries.filter(x => words(x.name).join(' ') === words(i.name).join(' ')), l = exact[0] ?? entries.find(x => same(x, i))
    if (!l) { out.push({ item, type: 'missing_on_po', expected: i.line_total, actual: null, amount: i.line_total, note: 'is not in the ledger' }); continue }
    const parts = exact.map(worth), all = parts.length > 1 && !parts.includes(null) ? cents(parts.reduce((a, b) => a + b, 0)) : l.line_total
    if (known(i.line_total, all) && !near(i.line_total, all)) out.push({ item, type: 'total', expected: i.line_total, actual: all, amount: cents(all - i.line_total), ...(parts.filter(x => x === i.line_total).length > 1 && { note: `is posted ${parts.length} times in the ledger, ${all} in all instead of ${i.line_total}` }) })
  }
  for (const l of entries) if (!inv.lines.some(i => same(l, i))) out.push({ item: l.code ?? l.name, type: 'missing_on_invoice', expected: l.line_total, actual: null, amount: l.line_total })
  return out
}

// Several documents of one kind, such as two part deliveries or an invoice and its credit note, count as one.
function joined(documents, kind) {
  const d = documents.filter(x => x.kind === kind)
  if (d.length < 2) return d[0] ?? null
  const shared = k => d.every(x => x[k] === d[0][k]) ? d[0][k] : null, sum = k => d.some(x => x[k] === null) ? null : cents(d.reduce((a, x) => a + x[k], 0))
  const lines = d.flatMap(x => x.lines.length || x.total === null ? x.lines : [{ item: null, code: null, name: x.number ?? kind.replace('_', ' '), qty: null, unit_price: null, line_total: x.total, pack_size: null }])
  return { number: null, lines, subtotal: sum('subtotal'), discount: null, discount_percent: shared('discount_percent'), shipping: null, tax_rate_percent: shared('tax_rate_percent'), tax: d.some(x => x.tax !== null) ? cents(d.reduce((a, x) => a + (x.tax ?? 0), 0)) : null, total: d.some(x => x.discount || x.discount_percent || x.shipping) ? null : sum('total'), currency: shared('currency'), net_days: shared('net_days') }
}

function run({ topic, documents, wanted_but_not_given: absent, unresolved, tolerance, tolerance_percent, tolerance_rule, review }) {
  let [inv, po, receipt, ledger] = KINDS.map(k => joined(documents, k))
  // "Ledger" is also used for the order itself. Entries with quantities are compared line by line like an order.
  if (!po && ledger?.lines.some(l => l.qty !== null)) [po, ledger] = [ledger, null]
  if (topic === 'other') return invalid('This service reconciles invoices with purchase orders, receipts or a ledger; the question is about something else.')
  if (unresolved.length) { const what = unresolved.map(k => `which version of the ${k.replace('_', ' ')} is right`); return unknown(`The question gives contradictory versions of one document and does not say ${what.join(' or ')}, so it cannot be reconciled yet.`, what) }
  if (review) {
    const { billed, due, explanation } = review, by = "a language model's review of the terms in the question"
    if (due === null || billed === null) return unknown(explanation, review.missing.length ? review.missing : ['the terms the invoice depends on'])
    const amount = cents(billed - due), item = inv?.number ?? 'invoice'
    return answered(`${amount ? 'Does not reconcile' : 'Reconciles'}: ${explanation}${amount ? ` Billed ${billed}, due ${due}, difference ${amount}.` : ''}`,
      { reconciled: !amount, discrepancy: amount, explanation, mismatched_items: amount ? [item] : [], discrepancies: amount ? [{ item, type: 'terms', expected: due, actual: billed, amount }] : [] }, 'the documents supplied in the question', by)
  }
  const has = d => d && (d.lines.length > 0 || d.total !== null)
  const other = has(po) || has(receipt), noLedger = absent.includes('ledger') && other
  const missing = [...new Set([...absent.filter(d => d !== 'ledger' || !other), ...(has(inv) ? [] : ['invoice']), ...(other || has(ledger) ? [] : ['purchase_order'])])].map(d => `the ${d.replace('_', ' ')} contents`)
  if (missing.length) return unknown(`The question does not include ${missing.join(' or ')}, so nothing can be reconciled.`, missing)
  if (other && !inv.lines.length && (po?.total ?? null) === null) return unknown('The invoice shows only a total and there is nothing to compare it with.', ['line items or an order total'])
  const blank = inv.lines.find(l => l.qty === null && l.unit_price === null && l.line_total === null)
  if (blank) return unknown(`The invoice gives no quantity, price or amount for ${blank.code ?? blank.name}, so it cannot be checked.`, [`the invoice figures for ${blank.code ?? blank.name}`])
  const posted = has(ledger) ? againstLedger(inv, ledger) : []
  if (!posted) return unknown('The invoice and the ledger share no amount that could be compared.', ['the invoice total and the ledger amount'])
  const { out: compared, open } = compare(inv, po, receipt), MONEY = ['shipping', 'discount', 'unit_price', 'line_total', 'subtotal', 'tax', 'total']
  const limits = d => [tolerance !== null && (d.amount !== null && Math.abs(d.amount) <= tolerance + 1e-9), tolerance_percent !== null && Math.abs(d.actual - d.expected) <= Math.abs(d.expected) * tolerance_percent / 100 + 1e-9].filter((_, i) => [tolerance, tolerance_percent][i] !== null)
  const allowed = d => MONEY.includes(d.type) && known(d.expected, d.actual) && limits(d).length > 0 && (tolerance_rule === 'either' ? limits(d).some(Boolean) : limits(d).every(Boolean))
  const all = [...compared, ...posted], out = all.filter(d => !allowed(d)), accepted = all.filter(allowed)
  const place = { missing_on_po: 'is missing on the purchase order', missing_on_invoice: 'is missing on the invoice', missing_on_receipt: 'is missing on the receipt' }
  const say = d => d.note || place[d.type] ? `${d.item} ${d.note ?? place[d.type]}` : `${d.item}${d.item === d.type ? '' : ` ${d.type.replace('_', ' ')}`} is ${d.actual} instead of ${d.expected}`
  // The faults add up to one sum of money: what is billed or posted beyond what the other documents support.
  const net = out.some(d => d.amount === null) || compared.some(d => out.includes(d)) && posted.some(d => out.includes(d)) ? null : cents(Math.abs(out.reduce((a, d) => a + d.amount, 0)))
  const explanation = (out.length ? `Does not reconcile: ${out.map(say).join('; ')}.${net === null ? '' : net ? ` Net difference: ${net}.` : ' These faults cancel out, so the net difference is 0.'}` : accepted.length ? 'Reconciles within the tolerance stated.' : 'Reconciles: every line, quantity, price and total supplied ties out.')
    + (accepted.length ? ` Accepted as within tolerance: ${accepted.map(say).join('; ')}.` : '') + (open.length ? ` Still open on the order, not delivered or billed: ${open.join('; ')}.` : '') + (noLedger ? ' No separate ledger was supplied, so this compares the documents given.' : '')
  return answered(explanation,
    { reconciled: !out.length, discrepancy: net, explanation, mismatched_items: [...new Set(out.map(d => d.item))], discrepancies: out, documents: Object.entries({ invoice: inv, purchase_order: po, receipt, ledger }).filter(([, d]) => has(d)).map(([k]) => k) },
    'the documents supplied in the question', 'supplied documents')
}

const REVIEW = { ...S.obj({ billed: S.maybeNumber, due: S.maybeNumber, explanation: S.text, missing: S.list(S.text) }), type: ['object', 'null'] }

export const invoice = {
  effort: 'medium',
  schema: S.obj({ topic: S.one('invoice_check', 'other'), documents: S.list(doc), wanted_but_not_given: S.list(S.one(...KINDS)), unresolved: S.list(S.one(...KINDS)), tolerance: S.maybeNumber, tolerance_percent: S.maybeNumber, tolerance_rule: S.one('both', 'either'), review: REVIEW }),
  guide: `Service: reconciles an invoice with a purchase order, a goods receipt or a ledger.
- topic: "invoice_check" if the question asks whether billing agrees with an order, a delivery or a ledger; also for bare data such as JSON or CSV that holds an invoice and another document; "other" for anything else, even if it mentions invoices (writing a reminder, explaining a term).
- documents: one entry per document whose contents are in the question. kind invoice is what was billed or charged; purchase_order is what was ordered or agreed; receipt is what arrived, was delivered, counted, weighed or signed for. Leave out a document that is only mentioned.
- If the text says goods were "ordered and received" or "received in full", give both a purchase_order and a receipt with those lines.
- If a later revision replaces an order, give only the latest one. If two versions of one document contradict each other and nothing says which is right, name its kind in unresolved; else unresolved is empty. An invoice that differs from its order or receipt is not a contradiction.
- A credit note is a further invoice document whose quantities, amounts and total are negative; its unit prices stay positive.
- number: the document's own number as written (INV-204, PO-9), else null.
- lines: one entry per goods or service line, extra charges billed as a line with their own quantity included. Put the item in name, spelled as on the invoice, without its quantity, unit of measure or price ("250 gloves (box)" -> "gloves (box)"; "85 un. Café 1kg" -> "Café 1kg"). Keep words in brackets that belong to the name ("Support (hours)"). Put a separate SKU or item number in code, else null; if a code is the only name, put it in name and leave code null.
- qty, unit_price and line_total only as stated for that line and document; line_total is the amount printed for the line.
- item: number the goods across the documents, starting at 1. Lines that mean the same goods or service get the same number even if one document abbreviates, translates, reorders or rounds the name, uses another code, or only gives a position ("line 1", "Pos. 10") or an amount. Another size, type, model, grade or part number is a different item. If a line has no name of its own, leave name empty. null for ledger lines and for invoices listed as lines.
- pack_size: pieces in one box, pack or carton if the text states it for a line counted in such packs (10 boxes, 50 per box -> qty 10, pack_size 50), else null.
- currency: the three-letter code of the document, from its code or sign, else null. A bare $ is the dollar the other documents name, or USD if none does.
- discount_percent: 5 for "less 5%", on an order only if its condition is met; discount is the amount taken off, if stated.
- net_days: the days allowed for payment if the document states them (Net 30 -> 30), else null.
- subtotal is the stated sum before tax (net, goods, taxable value, sum of lines, excl. VAT). tax is the stated tax amount. tax_rate_percent is 8.25 for 8.25%. total is the final amount to pay. discount and shipping only when stated as header amounts outside the lines, as positive numbers. Freight, delivery and postage are shipping even if printed below the goods lines, unless they have their own quantity. If an order says its price includes delivery, its shipping is 0. These are never lines.
- Rate and price columns are unit_price. An amount in a purchase order header goes to its total.
- ledger: the entries of an account, ledger or statement, each as a line: name = the invoice number it refers to, or else the supplier or account as written; line_total = the amount posted or paid. Give every separate posting its own line, also when two are identical. Give a posting that shows both its debit and its credit side once, and leave out the payment of an invoice whose posting is shown. If what is called a ledger lists ordered goods with quantities, it is a purchase_order; if it lists received goods, a receipt.
- When a supplier's statement or bill is compared with our own books, what the supplier shows is the invoice and what we booked is the ledger.
- One invoice keeps its goods lines, number and total, also when it is compared with a ledger. Only when the question compares several invoices with a ledger, give one invoice document with each invoice as a line (name = invoice number, line_total = amount).
- wanted_but_not_given: documents the question asks to compare whose contents are not in it. Not a document it says does not exist or does not apply.
- tolerance: a difference in money the question says is accepted, else null. tolerance_percent: 2 if it accepts prices or amounts up to 2% off, else null. tolerance_rule: "either" only if both are stated and meeting one is enough, else "both".
- review: null in the ordinary case, where the lines, quantities, prices, discount, shipping, tax and tolerance above carry everything. Fill it only if what is due depends on a stated rule those fields cannot carry: prices in tiers, the cheaper of several rates, a minimum charge, an agreed allowance for delivering more or fewer pieces, a deposit or earlier invoice deducted, progress or retention billing, or prices that an order leaves to a document that is not in the question. A quantity, price or total that is simply wrong, a unit or pack size, a part delivery, a credit note and a duplicate posting never need it. This one field is your own work, done step by step:
  - billed: the amount this invoice asks for, as printed on it, before tax if it shows that. due: the amount it should ask for under the stated terms, on the same basis. Equal if the invoice is right. due is null if the terms needed are not in the question; missing then names them, else missing is empty.
  - explanation: two or three plain sentences with the rule, the calculation and the figures. State nothing that is not in the question or does not follow from it, and do not repeat a conclusion the question suggests without working it out.`,
  check(f, q) {
    for (const d of f.documents) {
      const k = d.kind
      for (const l of d.lines) {
        for (const s of [l.name, l.code]) if (s !== null && !inText(s, q) && !allWords(s, q)) return `${k}: "${s}" is not in the question`
        for (const n of [l.qty, l.unit_price, l.line_total, l.pack_size]) if (n !== null && !numberInText(n, q)) return `${k}: ${n} is not in the question`
      }
      if (d.number !== null && !inText(d.number, q)) return `${k}: number ${d.number} is not in the question`
      for (const h of HEADER) if (d[h] !== null && d[h] !== 0 && !numberInText(d[h], q)) return `${k}: ${h} ${d[h]} is not in the question`
      if (d.currency !== null && !inText(d.currency, q) && !SIGNS.test(q)) return `${k}: currency ${d.currency} is not in the question`
      if (d.net_days && !numberInText(d.net_days, q)) return `${k}: ${d.net_days} days is not in the question`
    }
    if (f.review && f.review.billed !== null && !numberInText(f.review.billed, q)) return `billed ${f.review.billed} is not in the question`
    if (f.review && !f.review.explanation.trim()) return 'review: no explanation'
    for (const n of [f.tolerance, f.tolerance_percent]) if (n && !numberInText(n, q)) return `tolerance ${n} is not in the question`
    return null
  },
  key: f => { const { status, discrepancies, missing } = run(f); return JSON.stringify([status, (f.review && missing.length ? ['terms'] : discrepancies ?? missing).map(d => typeof d === 'string' ? d : [d.type, d.expected, d.actual].join('|')).sort()]) },
  run
}
