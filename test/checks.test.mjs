import test from 'node:test'
import assert from 'node:assert/strict'
import { invoice } from '../src/invoice.mjs'
import { regression } from '../src/regression.mjs'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import os from 'node:os'
import { sanctions } from '../src/sanctions.mjs'
import { fromArchives, fromChanges } from '../src/ofac-removals.mjs'
import { direct, question } from '../src/direct.mjs'
import { fault, memo } from '../src/lib.mjs'

const L = (name, qty = null, unit_price = null, line_total = null, code = null, pack_size = null) => ({ item: null, code, name, qty, unit_price, line_total, pack_size })
const D = (kind, lines, head = {}) => ({ kind, number: null, lines, subtotal: null, discount: null, discount_percent: null, shipping: null, tax_rate_percent: null, tax: null, total: null, currency: null, net_days: null, ...head })
const ASK = { topic: 'invoice_check', wanted_but_not_given: [], unresolved: [], tolerance: null, tolerance_percent: null, tolerance_rule: 'both', review: null }
const inv = (...documents) => invoice.run({ ...ASK, documents })
const found = r => r.discrepancies.map(d => `${d.item}:${d.type}`).sort()
const PO = D('purchase_order', [L('Widget', 10, 5), L('Gear', 4, 12.5)])
const BILL = [L('Widget', 10, 5, 50), L('Gear', 4, 12.5, 50)]

for (const [name, docs, want] of [
  ['clean', [PO, D('receipt', [L('Widget', 10), L('Gear', 4)]), D('invoice', BILL, { subtotal: 100, tax_rate_percent: 10, tax: 10, total: 110 })], []],
  ['two part deliveries add up', [PO, D('receipt', [L('Widget', 6), L('Gear', 4)]), D('receipt', [L('Widget', 4)]), D('invoice', BILL)], []],
  ['short receipt', [PO, D('receipt', [L('Widget', 8), L('Gear', 4)]), D('invoice', BILL)], ['Widget:quantity']],
  ['price', [PO, D('invoice', [L('Widget', 10, 6, 60), BILL[1]])], ['Widget:unit_price']],
  ['line, subtotal', [PO, D('invoice', [L('Widget', 10, 5, 55), BILL[1]], { subtotal: 100 })], ['Widget:line_total', 'subtotal:subtotal']],
  ['tax', [PO, D('invoice', BILL, { subtotal: 100, tax_rate_percent: 8, tax: 9, total: 109 })], ['tax:tax']],
  ['total', [PO, D('invoice', BILL, { subtotal: 100, tax_rate_percent: 10, tax: 10, total: 120 })], ['total:total']],
  ['discount and shipping', [PO, D('invoice', BILL, { subtotal: 100, discount: 10, shipping: 5, tax_rate_percent: 10, tax: 9, total: 104 })], []],
  ['extra and missing lines', [PO, D('invoice', [BILL[0], L('Cable', 1, 3, 3)])], ['Cable:missing_on_po', 'Gear:missing_on_invoice']],
  ['ledger', [D('invoice', [L('INV-1', null, null, 500), L('INV-2', null, null, 750)]), D('ledger', [L('INV-1', null, null, 500), L('INV-2', null, null, 705)])], ['INV-2:total']]
]) test(`invoice: ${name}`, () => assert.deepEqual(found(inv(...docs)), want))
test('invoice: a document that is not supplied', () => {
  assert.equal(inv(PO).status, 'cannot_determine')
  assert.equal(inv(PO, D('invoice', [L('Widget')])).status, 'cannot_determine')
  assert.equal(invoice.run({ ...ASK, documents: [PO, D('invoice', BILL)], wanted_but_not_given: ['receipt'] }).status, 'cannot_determine')
  assert.equal(invoice.run({ ...ASK, topic: 'other', documents: [] }).status, 'invalid_input')
})
test('invoice: an invented figure or item is refused', () => {
  const f = { ...ASK, documents: [D('invoice', [L('Widget', 10, 5, 50)])], wanted_but_not_given: [] }
  assert.equal(invoice.check(f, '10 Widget at 5.00 = 50.00'), null)
  assert.match(invoice.check(f, '10 Widget at 5.00'), /50 is not in the question/)
  assert.match(invoice.check(f, '10 Gadget at 5.00 = 50.00'), /"Widget" is not/)
})

const T = o => Object.entries(o).map(([name, result]) => ({ name, result }))
test('regression: every kind of change', () => {
  const r = regression.run({ topic: 'test_comparison', baseline: T({ a: 'pass', b: 'fail', c: 'fail', d: 'pass', e: 'pass' }), current: T({ a: 'fail', b: 'fail', c: 'pass', d: 'not_run', e: 'pass', n: 'fail' }) })
  assert.deepEqual([r.regression_found, r.failing_tests, r.still_failing, r.fixed_tests, r.not_run, r.new_failures], [true, ['a'], ['b'], ['c'], ['d'], ['n']])
})
test('regression: a total that contradicts the tests listed is mentioned', () => {
  const f = { topic: 'test_comparison', baseline: T({ a: 'pass', b: 'pass', c: 'pass' }), current: T({ a: 'pass', b: 'fail', c: 'pass' }), conflict: { run: 'current', total: '3 passed, 0 failed' }, review: null }
  assert.match(regression.run(f).summary, /^Regression: .*The stated total "3 passed, 0 failed" does not match the tests listed/); assert.equal(regression.run(f).conflict, '3 passed, 0 failed')
  assert.equal(regression.run({ ...f, conflict: { run: 'baseline', total: '3 passed, 0 failed' } }).conflict, null); assert.equal(regression.run({ ...f, conflict: { run: 'current', total: '2 passed, 1 failed' } }).conflict, null)
  assert.match(regression.check(f, 'a b c'), /is not in the question/)
})
test('regression: missing runs, invented and double tests', () => {
  const f = { topic: 'test_comparison', baseline: null, current: T({ a: 'fail' }) }
  assert.equal(regression.run(f).status, 'cannot_determine')
  assert.equal(regression.run({ ...f, topic: 'other' }).status, 'invalid_input')
  assert.equal(regression.check({ ...f, current: T({ 'Ledger.posts': 'fail' }) }, 'classname="Ledger" name="posts"'), null)
  assert.equal(regression.check({ ...f, current: T({ 'ubuntu / 3.11: test_x': 'fail' }) }, '| ubuntu | 3.11 | test_x | FAIL |'), null)
  assert.match(regression.check({ ...f, current: T({ 'ubuntu / 3.12: test_x': 'fail' }) }, '| ubuntu | 3.11 | test_x | FAIL |'), /3\.12/)
  assert.match(regression.check({ ...f, current: T({ test_x: 'fail' }) }, 'test_y failed'), /test_x/)
  assert.match(regression.check({ ...f, current: [...T({ a: 'fail' }), ...T({ a: 'pass' })] }, 'a'), /two results/)
})
test('regression: a change or a model evaluation is judged, a full comparison never is', () => {
  const judged = (verdict, more = {}) => ({ verdict, regression_found: verdict === 'fail', summary: 'Because.', failing_tests: [], missing: verdict === 'inconclusive' ? ['the diff'] : [], ...more })
  const f = { topic: 'code_change', baseline: null, current: null, review: judged('fail', { failing_tests: ['test_x'] }) }
  const r = regression.run(f)
  assert.deepEqual([r.status, r.verdict, r.regression_found, r.answer, r.failing_tests], ['answered', 'fail', true, 'Because.', ['test_x']])
  assert.match(r.source, /language model/)
  assert.equal(regression.run({ ...f, topic: 'test_comparison', baseline: T({ a: 'pass' }), current: T({ a: 'pass' }), review: judged('fail') }).verdict, 'pass')
  assert.equal(regression.run({ ...f, topic: 'test_comparison', current: T({ test_x: 'fail' }) }).verdict, 'fail')
  assert.deepEqual([regression.run({ ...f, review: judged('inconclusive') }).status, regression.run({ ...f, review: judged('inconclusive') }).missing], ['cannot_determine', ['the diff']])
  assert.equal(regression.run({ ...f, review: null }).status, 'cannot_determine')
  assert.match(regression.check(f, 'test_y fails'), /test_x/)
  assert.equal(regression.key(f), regression.key({ ...f, review: { ...f.review, summary: 'Other words.' } }))
  assert.notEqual(regression.key(f), regression.key({ ...f, review: judged('pass') }))
  const green = { ...f, topic: 'test_comparison', baseline: T({ a: 'pass' }), current: T({ a: 'pass' }), review: null }
  assert.equal(regression.key(green), regression.key({ ...f, review: judged('pass') }))
  assert.notEqual(regression.key({ ...green, current: T({ a: 'fail' }) }), regression.key(f))
})

const screen = (names, more = {}) => sanctions.run({ topic: 'screening', names, identifiers: [], birth_date: null, other_birth_date: null, other_parties: [], as_of: null, today: true, lists: [], other_lists: [], ...more })
for (const [names, more, want] of [
  [['Vladimir Putin'], {}, 'match'], [['PUTIN, Vladimir Vladimirovich'], { lists: ['OFAC'] }, 'match'], [['viktor bout'], {}, 'match'], [['Igor Sechin'], {}, 'match'], [['Bank Melli Iran'], {}, 'match'],
  [['Ramzan Kadirov'], {}, 'possible_match'], [['Jennifer Oakes-Whitfield'], { birth_date: '1984' }, 'no_match'], [['Greenfield Dairy Cooperative of Wisconsin'], {}, 'no_match'],
  [['Vladimir Putin'], { birth_date: '1990-10-07' }, 'no_match'], [['Vladimir Putin'], { as_of: '2019-01-01', today: false }, 'no_match'], [['Vladimir Putin'], { other_lists: ['UK'] }, 'cannot_determine'],
  [[], {}, 'cannot_determine'], [[], { identifiers: [{ kind: 'wallet', value: '0x098B716B8Aaf21512996dC57EB0615e2383E2f96' }] }, 'match'], [[], { identifiers: [{ kind: 'wallet', value: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' }] }, 'no_match'], [[], { topic: 'other' }, 'invalid_input'], [[], { identifiers: [{ kind: 'wallet', value: 'T9yD14Nj9j' }] }, 'invalid_input'], [[], { identifiers: [{ kind: 'wallet', value: 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb' }] }, 'no_match'],
  [[], { identifiers: [{ kind: 'imo', value: 'IMO 98887' }] }, 'invalid_input'], [['Bank Sepah of Iran'], {}, 'match'], [['Bank Sepah (Iran)'], {}, 'match'], [['Bank Sepah of Canada'], {}, 'possible_match'], [['Bank of America'], {}, 'no_match']
]) test(`sanctions: ${names} ${JSON.stringify(more)}`, () => { const r = screen(names, more); assert.equal(r.verdict ?? r.status, want, r.answer) })
test('sanctions: one ship number written two ways is one reading', () => {
  const f = n => ({ topic: 'screening', names: ['Pola Harita'], identifiers: [{ kind: 'imo', value: n }], birth_date: null, other_birth_date: null, other_parties: [], as_of: null, today: true, lists: [], other_lists: [] })
  assert.equal(sanctions.key(f('IMO 9888792')), sanctions.key(f('9888792')))
  assert.equal(sanctions.run(f('9888792')).verdict, 'match')
})
test('sanctions: day-first birth date supports a loose spelling', () => {
  const r = screen(['Masoud Azhar Alwi'], { birth_date: '1968-07-10' })
  assert.ok(['match', 'possible_match'].includes(r.verdict), r.answer)
})

for (const [body, want] of [
  [{ name: 'Vladimir Putin' }, 'match'], [{ name: 'Kim Jong Un, DPRK leader' }, 'match'], [{ name: 'Bashar al-Assad (Syria)' }, 'match'], [{ name: '0x098B716B8Aaf21512996dC57EB0615e2383E2f96' }, 'match'],
  [{ name: 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb' }, 'no_match'], [{ name: 'vessel IMO 98887' }, 'no_match'], [{ name: 'Vladimir Putin', birth_date: '1990-10-07' }, 'no_match'], [{ name: 'Marjorie Applethwaite' }, 'no_match'], [{ name: 'Internationalization Consulting' }, 'no_match']
]) test(`sanctions sent as fields: ${JSON.stringify(body)}`, () => {
  const r = sanctions.run(direct.sanctions(body))
  assert.equal(r.verdict ?? r.status, want, r.answer)
  assert.deepEqual([typeof r.name, r.lists.length, r.match_score >= 0 && r.match_score <= 1, r.matched], ['string', 4, true, want === 'match'])
})
test('fields for the other services, and none when the main one is absent', () => {
  assert.deepEqual(direct.onchain({ address: '0xab', block: 23000000 }), { topic: 'account_at_block', addresses: ['0xab'], chains: ['ethereum'], blocks: ['23000000'], metric: 'balance', token: null, claim: null, details: false })
  assert.deepEqual(direct.hashprice({ block_height: 840000 }).heights, ['840000'])
  assert.deepEqual(direct.hashprice({ block_height: 0 }).heights, ['0'])
  assert.deepEqual(direct.cve({ cve_id: 'the CVE-2024-3094 backdoor' }).cve_ids, ['CVE-2024-3094'])
  for (const f of Object.values(direct)) assert.equal(f({ query: 'anything' }), null)
})
test('a sanctions list that shrinks or goes back in time is refused', () => {
  const list = (n, ofac = '2026-12-18') => ({ issued: { ofac, un: '2026-12-24', eu: '2026-12-16' }, parties: ['OFAC SDN', 'OFAC Consolidated', 'UN Security Council', 'EU Consolidated'].flatMap(l => Array.from({ length: l === 'OFAC SDN' ? n : 10 }, () => ({ list: l }))) })
  assert.equal(fault(list(100), list(95)), null)
  assert.match(fault(list(100), list(80)), /OFAC SDN fell from 100 to 80/)
  assert.match(fault(list(100), list(100, '2026-12-01')), /ofac list is dated/)
  assert.match(fault(list(100), list(100, null)), /ofac list is dated null/)
})
test('money in a discrepancy', () => {
  const bill = (tax, total) => inv(PO, D('invoice', BILL, { subtotal: 100, tax_rate_percent: 10, tax, total }))
  assert.deepEqual([bill(10, 110).discrepancy, bill(10, 120).discrepancy, bill(9, 200).discrepancy], [0, 10, 90])
})

const BOOK = (...lines) => D('ledger', lines.map(([name, amount]) => L(name, null, null, amount)))
const ONE = D('invoice', [L('consulting', 8, 100)], { number: 'INV-9', total: 800 })
for (const [name, docs, want] of [
  ['posted under an account name', [ONE, BOOK(['accounts payable', 800])], []],
  ['posted with another amount', [ONE, BOOK(['accounts payable', 780])], ['INV-9:total']],
  ['found by its number among others', [ONE, BOOK(['INV-8', 40], ['INV-9 Acme', 800])], []],
  ['only another invoice is posted', [ONE, BOOK(['INV-8', 800])], ['INV-9:total']],
  ['posted in two parts', [ONE, BOOK(['INV-9 net', 700], ['INV-9 VAT', 100])], []],
  ['a ledger that lists the ordered goods', [D('invoice', BILL), D('ledger', [L('Widget', 10, 5), L('Gear', 4, 12)])], ['Gear:unit_price']],
  ['an order total that fits none of the sums', [{ ...PO, total: 95 }, D('invoice', BILL, { total: 100 })], ['total:total']],
  ['goods without a name', [D('invoice', [L('', 100, 50)], { total: 5000 }), D('ledger', [L('', 100, 50)], { total: 5000 })], []],
  ['goods without a name at another price', [D('invoice', [L('', 100, 50)], { total: 5000 }), D('ledger', [L('units', 100, 48)], { total: 4800 })], ['an unnamed line:unit_price']],
  ['an order total before tax', [{ ...PO, total: 100 }, D('invoice', BILL, { tax: 10, total: 110 })], []]
]) test(`invoice and ledger: ${name}`, () => assert.deepEqual(found(inv(...docs)), want))
test('invoice: called a ledger, but an order was given', () => {
  const r = invoice.run({ ...ASK, documents: [PO, D('invoice', BILL)], wanted_but_not_given: ['ledger'] })
  assert.equal(r.reconciled, true); assert.match(r.explanation, /No separate ledger/)
  assert.equal(invoice.run({ ...ASK, documents: [D('invoice', BILL)], wanted_but_not_given: ['ledger'] }).status, 'cannot_determine')
})
test('documents sent beside the question are added only when they hold something new', () => {
  const invoice = 'INV-9 total 640.00', ledger = 'INV-9 posted 600.00'
  assert.equal(question('invoice', { invoice, ledger }), `Invoice: ${invoice}\n\nLedger: ${ledger}`)
  assert.equal(question('invoice', { query: 'Does INV-9 reconcile?', invoice, ledger }), `Does INV-9 reconcile?\n\nInvoice: ${invoice}\n\nLedger: ${ledger}`)
  assert.equal(question('invoice', { query: `${invoice}. ${ledger}. Match?`, invoice, ledger }), `${invoice}. ${ledger}. Match?`)
  assert.equal(question('regression', { change: 'a passed, now a failed' }), 'Change: a passed, now a failed')
  assert.equal(question('cve', { query: 5 }), '5'); assert.equal(question('invoice', null), '')
})

const one = (kind, qty, price, head) => D(kind, [L('lamp', qty, price)], head), BILLED = (qty, price, head) => D('invoice', [L('lamp', qty, price, qty * price)], { total: qty * price, ...head })
const packs = (kind, qty, price, pack_size) => D(kind, [L('washers', qty, price, null, null, pack_size)])
for (const [name, docs, want, money] of [
  ['one price too high', [one('purchase_order', 15, 220), BILLED(15, 240)], ['lamp:unit_price'], 300],
  ['more billed than received', [one('purchase_order', 100, 18.2), one('receipt', 60), BILLED(100, 18.2)], ['lamp:quantity'], 728],
  ['more billed than ordered and received', [one('purchase_order', 100, 10), one('receipt', 60), BILLED(120, 10)], ['lamp:quantity'], 600],
  ['quantity and price', [one('purchase_order', 10, 5), BILLED(12, 6)], ['lamp:quantity', 'lamp:unit_price'], 22],
  ['a charge that was not ordered', [one('purchase_order', 2, 50), D('receipt', [L('lamp', 2)]), D('invoice', [L('lamp', 2, 50, 100), L('freight', null, null, 85)], { total: 185 })], ['freight:missing_on_po'], 85],
  ['freight although the order includes delivery', [one('purchase_order', 200, 6.75, { shipping: 0, total: 1350 }), D('invoice', [L('lamp', 200, 6.75, 1350)], { shipping: 85, total: 1435 })], ['shipping:shipping'], 85],
  ['freight the order does not mention', [one('purchase_order', 200, 6.75, { total: 1350 }), D('invoice', [L('lamp', 200, 6.75, 1350)], { shipping: 85, total: 1435 })], [], 0],
  ['a shorter name on the receipt', [D('purchase_order', [L('M8 washers', 500, 0.5)]), D('receipt', [L('washers', 500)]), D('invoice', [L('M8 washers', 500, 0.5, 250)])], [], 0],
  ['another part of the same family', [D('purchase_order', [L('BRG-6204-2RS', 80, 4.1)]), D('invoice', [L('BRG-6204-ZZ', 80, 4.1, 328)])], ['BRG-6204-2RS:missing_on_invoice', 'BRG-6204-ZZ:missing_on_po'], 0],
  ['a flat price above the order', [D('purchase_order', [L('audit', null, null, 5000)]), D('invoice', [L('audit', null, null, 5500)])], ['audit:line_total'], 500],
  ['a part delivery billed as received', [one('purchase_order', 100, 18.2, { total: 1820 }), one('receipt', 60), BILLED(60, 18.2)], [], 0],
  ['a line not delivered and not billed', [PO, D('receipt', [L('Widget', 10)]), D('invoice', [BILL[0]], { total: 50 })], [], 0],
  ['less billed than ordered, no receipt', [one('purchase_order', 100, 18.2), BILLED(60, 18.2)], ['lamp:quantity'], 728],
  ['euros ordered, dollars billed', [one('purchase_order', 25, 64, { currency: 'EUR' }), BILLED(25, 64, { currency: 'USD' })], ['currency:currency'], null],
  ['the same currency', [one('purchase_order', 25, 64, { currency: 'EUR' }), BILLED(25, 64, { currency: 'eur' })], [], 0],
  ['other payment terms', [one('purchase_order', 60, 150, { net_days: 60 }), BILLED(60, 150, { net_days: 30 })], ['payment terms:payment_terms'], null],
  ['terms on one side only', [one('purchase_order', 60, 150), BILLED(60, 150, { net_days: 30 })], [], 0],
  ['boxes ordered, pieces billed', [packs('purchase_order', 10, 25, 50), packs('receipt', 500, null), packs('invoice', 500, 0.5)], [], 0],
  ['boxes ordered, too many pieces billed', [packs('purchase_order', 10, 25, 50), packs('invoice', 520, 0.5)], ['washers:quantity'], 10],
  ['pack size on the order only', [packs('purchase_order', 10, 25, 50), packs('invoice', 10, 25)], [], 0],
  ['smaller boxes billed', [packs('purchase_order', 10, 25, 50), packs('invoice', 10, 25, 40)], ['washers:quantity', 'washers:unit_price'], 0],
  ['invoice and credit note', [D('invoice', [L('lamp', 50, 100, 5000)], { number: '9004', total: 5000 }), D('invoice', [], { number: 'CN-12', total: -450 }), D('ledger', [L('Lumen Ltd', null, null, 4550)])], [], 0],
  ['invoice with tax and credit note', [D('invoice', [L('lamp', 50, 100, 5000)], { tax: 500, total: 5500 }), D('invoice', [L('damaged lamps', null, null, -450)], { total: -450 }), D('ledger', [L('Lumen Ltd', null, null, 5050)])], [], 0],
  ['posted twice', [ONE, BOOK(['INV-9', 800], ['INV-9', 800])], ['INV-9:total'], 800],
  ['one of several invoices posted twice', [D('invoice', [L('INV-1', null, null, 500), L('INV-2', null, null, 750)]), BOOK(['INV-1', 500], ['INV-1', 500], ['INV-2', 750])], ['INV-1:total'], 500],
  ['one of several invoices posted in parts', [D('invoice', [L('INV-1', null, null, 500), L('INV-2', null, null, 750)]), BOOK(['INV-1', 200], ['INV-1', 300], ['INV-2', 750])], [], 0]
]) test(`invoice: ${name}`, () => { const r = inv(...docs); assert.deepEqual([found(r), r.discrepancy], [want, money], r.answer) })
test('invoice: a stated tolerance', () => {
  const run = more => invoice.run({ ...ASK, documents: [ONE, BOOK(['INV-9', 799.98])], ...more }), price = more => invoice.run({ ...ASK, documents: [one('purchase_order', 10, 100), BILLED(10, 101)], ...more })
  assert.deepEqual([run({}).reconciled, run({ tolerance: 0.02 }).reconciled, run({ tolerance: 0.01 }).reconciled], [false, true, false])
  assert.match(run({ tolerance: 0.02 }).explanation, /Accepted as within tolerance: INV-9 is 800 on the invoice and 799.98/)
  assert.deepEqual([price({ tolerance_percent: 2 }).reconciled, price({ tolerance_percent: 0.5 }).reconciled], [true, false])
  assert.equal(invoice.run({ ...ASK, documents: [one('purchase_order', 10, 1), BILLED(11, 1)], tolerance: 5, tolerance_percent: 20 }).reconciled, false)
})
test('invoice: contradictory versions of the order', () => {
  const r = invoice.run({ ...ASK, documents: [one('purchase_order', 200, 14), one('receipt', 250), BILLED(250, 14)], unresolved: ['purchase_order'] })
  assert.equal(r.status, 'cannot_determine'); assert.deepEqual(r.missing, ['which version of the purchase order is right'])
})
test('invoice: an invented currency, term, pack size or tolerance is refused', () => {
  const f = (head, more, l = {}) => ({ ...ASK, documents: [D('invoice', [{ ...L('Widget', 10, 5, 50), ...l }], head)], ...more }), q = '10 Widget at 5.00 = 50.00'
  assert.match(invoice.check(f({ currency: 'EUR' }), q), /currency EUR/); assert.equal(invoice.check(f({ currency: 'EUR' }), q + ' €'), null); assert.equal(invoice.check(f({ currency: 'EUR' }), q + ' eur'), null)
  assert.match(invoice.check(f({ net_days: 30 }), q), /30 days/); assert.match(invoice.check(f({}, { tolerance: 2 }), q), /tolerance 2/); assert.match(invoice.check(f({}, {}, { pack_size: 12 }), q), /12 is not/)
})

for (const [names, more, want, uid] of [
  [['Roman Abramovich'], {}, 'match', 'EU.7792.75'], [['Roman Abramovich'], { birth_date: '1966-10-24', lists: ['EU'] }, 'match', 'EU.7792.75'], [['Roman Abramovich'], { lists: ['OFAC', 'UN'] }, 'no_match'],
  [['Golden Star Trading Pte Ltd'], {}, 'possible_match', '29865'], [['Golden Star Trading LLC'], {}, 'match', '29865'],
  [['Wiktor But'], { birth_date: '1967-01-13' }, 'match', '8279'], [['Bank Melli Iran'], {}, 'match', '25578'], [['Vladimir Putin'], { lists: ['EU'] }, 'match'], [['Igor Sechin'], { lists: ['EU'] }, 'match'],
  [['Golden Bank GmbH'], {}, 'possible_match'], [['Alpha Trading GmbH'], {}, 'possible_match'], [['Wanda Butler'], {}, 'no_match'], [['Maria Fernandez Lopez'], { lists: ['EU'] }, 'no_match'], [['Siemens AG'], {}, 'no_match'], [['Nordic Timber Holding GmbH'], {}, 'no_match']
]) test(`sanctions, all lists: ${names} ${JSON.stringify(more)}`, () => { const r = screen(names, more); assert.equal(r.verdict, want, r.answer); if (uid) assert.equal(r.matches[0].uid, uid, r.answer); for (const m of r.matches) assert.ok(m.match_score <= 1) })
test('sanctions: one party on several lists is shown on each', () => {
  const r = screen(['KOMID'], { lists: ['OFAC', 'UN'] })
  assert.deepEqual([r.verdict, r.matches.map(m => m.uid).sort()], ['match', ['9345', 'KPe.001']])
})
test('sanctions: listed by OFAC, but not on the SDN list', () => assert.match(screen(['Huawei Technologies Co., Ltd.'], { lists: ['OFAC'] }).answer, /^Match: .*It is not on the OFAC SDN list\. This rests on the name alone/))
test('sanctions: several parties are all answered', () => {
  const r = screen(['SKF GmbH'], { other_parties: ['European Bearing Corporation', 'Schaeffler Technologies AG & Co. KG'], lists: ['OFAC', 'UN'] })
  assert.deepEqual([r.matched, r.name, r.parties.map(p => p.verdict)], [true, 'European Bearing Corporation', ['no_match', 'match', 'no_match']])
  assert.match(r.answer, /No match for "SKF GmbH".*Match: "European.*No match for "Schaeffler/)
})
test('sanctions: two dates of birth', () => {
  const r = screen(['Ramzan Akhmatovich Kadyrov'], { birth_date: '1996-10-05', other_birth_date: '1976-10-05' })
  assert.equal(r.verdict, 'match'); assert.match(r.answer, /the listed one fits 1976-10-05/)
})
test('sanctions: listed without a date', () => assert.equal(screen(['Alamgir Khanani'], {}).status, 'answered'))
test('a remembered lookup is repeated once it is too old', async () => {
  let n = 0
  const kept = memo(async () => ++n), short = memo(async () => ++n, 10, 20)
  assert.deepEqual([await kept('a'), await kept('a')], [1, 1])
  assert.deepEqual([await short('a'), await short('a')], [2, 2])
  await new Promise(r => setTimeout(r, 40))
  assert.equal(await short('a'), 3)
})

const N = (item, name, qty, unit_price, line_total, pack_size) => ({ ...L(name, qty, unit_price, line_total, null, pack_size), item }), three = (o, g, i, head = {}) => inv(D('purchase_order', o, head.po), D('receipt', g), D('invoice', i, head.inv))
for (const [name, r, want, money] of [
  ['goods worded differently, boxes and pieces', three([N(1, 'nitrile gloves size M', 1200, 0.35), N(2, 'hand sanitiser 1 L', 3, 8.8)], [N(1, 'gloves M', 12, null, null, 100), N(2, 'sanitiser 1 L', 3)], [N(1, 'Gloves nitrile M, box/100', 12, 35, 420, 100), N(2, 'Sanitiser 1000 ml', 3, 8.8, 26.4)]), [], 0],
  ['lines shown by position only', three([N(1, 'citric acid', 400, 12, 4800), N(2, 'potassium sorbate', 100, 25, 2500)], [N(1, '', 400), N(2, '', 100)], [N(1, '', 400, 12.18, 4872), N(2, '', 100, 25, 2500)]), ['citric acid:unit_price'], 72],
  ['like names the reader tells apart', three([N(1, 'Consulting', 5, 100)], [N(1, 'Consulting', 5)], [N(1, 'Consulting', 5, 100, 500), N(2, 'Consulting senior', 2, 150, 300)]), ['Consulting senior:missing_on_po', 'Consulting senior:missing_on_receipt'], 300],
  ['a smaller discount and freight that was included', three([N(1, 'labels', 900, 6.4)], [N(1, 'labels', 900)], [N(1, 'labels', 900, 6.4, 5760)], { po: { discount_percent: 8, shipping: 0 }, inv: { discount: 288, discount_percent: 5, shipping: 145, subtotal: 5617, tax_rate_percent: 21, tax: 1179.57, total: 6796.57 } }), ['discount:discount', 'shipping:shipping'], 317.8],
  ['prices already net of the agreed discount', three([N(1, 'labels', 100, 10, 1000)], [N(1, 'labels', 100)], [N(1, 'labels', 100, 9, 900)], { po: { discount_percent: 10 }, inv: { total: 900 } }), [], 0],
  ['the agreed discount left out', three([N(1, 'labels', 100, 10, 1000)], [N(1, 'labels', 100)], [N(1, 'labels', 100, 10, 1000)], { po: { discount_percent: 10 }, inv: { total: 1000 } }), ['labels:unit_price'], 100],
  ['tax rounded line by line', three([N(1, 'a', 38, 11.25), N(2, 'b', 25, 15.34), N(3, 'c', 40, 16.47), N(4, 'd', 12, 19.65)], [], [N(1, 'a', null, null, 427.5), N(2, 'b', null, null, 383.5), N(3, 'c', null, null, 658.8), N(4, 'd', null, null, 235.8)], { po: { tax_rate_percent: 7, tax: 119.39, total: 1824.99 }, inv: { subtotal: 1705.6, tax: 119.41, total: 1825.01 } }), [], 0],
  ['errors that cancel out', inv(D('purchase_order', [L('brass', 100, 20), L('steel', 50, 20)]), D('invoice', [L('brass', 110, 20, 2200), L('steel', 40, 20, 800)], { total: 3000 })), ['brass:quantity', 'steel:quantity'], 0],
  ['posted twice under two spellings of its number', inv(D('invoice', [L('doors', 4, 870, 3480)], { number: 'FA-2291', total: 3480 }), BOOK(['Corvaisier FA-2291', 3480], ['Corvaisier fact. 2291 portes', 3480])), ['FA-2291:total'], 3480]
]) test(`invoice: ${name}`, () => assert.deepEqual([found(r), r.discrepancy], [want, money], r.answer))
test('invoice: two limits of tolerance', () => {
  const run = tolerance_rule => invoice.run({ ...ASK, documents: [one('purchase_order', 400, 12), BILLED(400, 12.18)], tolerance: 50, tolerance_percent: 2, tolerance_rule })
  assert.deepEqual([run('both').reconciled, run('both').discrepancy, run('either').reconciled], [false, 72, true])
})
test('invoice: a name with the quantity taken out of its middle is still copied', () => {
  const f = name => ({ ...ASK, documents: [D('invoice', [L(name, 4, 870)])] }), q = 'Pose de 4 portes intérieures : 4 x 870,00'
  assert.equal(invoice.check(f('Pose de portes intérieures'), q), null); assert.match(invoice.check(f('Pose de fenêtres'), q), /not in the question/)
})
test('sanctions: a ship is told apart by its IMO number', () => {
  const ship = value => screen(['AMBAL'], { identifiers: value ? [{ kind: 'imo', value }] : [] })
  assert.deepEqual([ship('9533127').verdict, ship('8807416').verdict, ship().verdict], ['no_match', 'match', 'possible_match'])
  assert.match(ship('9533127').answer, /8807416/); assert.match(ship().answer, /IMO number is needed/)
})
test('sanctions: a name several listed people have', () => {
  const r = screen(['Kim Chol Nam']); assert.equal(r.verdict, 'possible_match'); assert.match(r.answer, /date of birth/)
})
test('sanctions: a company with its city', () => assert.equal(screen(['Huawei Technologies Co., Ltd. (Shenzhen)']).verdict, 'match'))
test('sanctions: listed today, and was it on a past date', () => {
  const r = screen(['PAO Sovcomflot'], { as_of: '2019-05-14' }); assert.equal(r.verdict, 'match'); assert.match(r.answer, /On 2019-05-14: .*not yet on the OFAC SDN list \(listed 2024-02-23\)/)
  assert.match(screen(['PAO Sovcomflot'], { as_of: '2024-03-01' }).answer, /not yet on the EU Consolidated list.*already on the OFAC SDN list/)
})
test('invoice: terms that need a review', () => {
  const run = r => invoice.run({ ...ASK, documents: [D('invoice', [], { number: 'F-1' })], review: { billed: 1300, due: 1172, explanation: 'Tiered price.', missing: [], ...r } })
  assert.deepEqual([run({}).reconciled, run({}).discrepancy, found(run({}))], [false, 128, ['F-1:terms']]); assert.match(run({}).source, /language model/)
  assert.deepEqual([run({ due: 1300 }).reconciled, run({ due: 1300 }).discrepancy], [true, 0]); assert.equal(run({ due: null }).status, 'cannot_determine')
})
test('sanctions: entries on other lists under another spelling', () => {
  const r = screen(['الجماعة الإسلامية المقاتلة الليبية']); assert.deepEqual([...new Set(r.matches.map(m => m.list.split(' ')[0]))].sort(), ['EU', 'OFAC', 'UN']); assert.doesNotMatch(r.answer, /not on the OFAC SDN/)
})
test('sanctions: a shortened wallet address', () => {
  const f = value => screen([], { identifiers: [{ kind: 'wallet', value }] })
  assert.equal(f('TW5NEa...oiZ2F5').verdict, 'possible_match'); assert.equal(f('TW5NEa...aaaaaa').status, 'cannot_determine')
})

const TORNADO = '0x8589427373D6D84E98730D7795D8f6f8731FDA16', number = (kind, value) => ({ identifiers: [{ kind, value }] }), wallet = value => number('wallet', value)
for (const [names, more, want, says] of [
  [[], wallet(TORNADO), 'no_match', /was on the OFAC SDN list as TORNADO CASH .*listed 2022-11-08\) and was removed on 2025-03-21\.$/],
  [[], { ...wallet(TORNADO), as_of: '2023-06-01', today: false }, 'match', /^Match on 2023-06-01: .*listed 2022-11-08\)\. OFAC removed it on 2025-03-21\. It is not on the lists checked now\./],
  [[], { ...wallet(TORNADO), as_of: '2022-09-01', today: false }, 'match', /listed 2022-08-08\)/],
  [[], { ...wallet(TORNADO), as_of: '2022-08-01', today: false }, 'no_match', /removed on 2025-03-21/],
  [[], { ...wallet(TORNADO), as_of: '2025-03-21', today: false }, 'no_match', /removed on 2025-03-21/],
  [[], { ...wallet(TORNADO), as_of: '2022-01', today: false }, 'no_match', /removed on 2025-03-21/],
  [[], { ...wallet(TORNADO), as_of: '2022', today: false }, 'match', /That listing began within the time asked about, on 2022-11-08\./],
  [[], { ...wallet(TORNADO), as_of: '2025', today: false }, 'match', /^Match in 2025: .*OFAC removed it on 2025-03-21\./],
  [[], { ...wallet(TORNADO), as_of: '2023-06-01' }, 'no_match', /It was listed on 2023-06-01\.$/],
  [['Tornado Cash'], {}, 'no_match', /An entry of this name, TORNADO CASH, was on the OFAC SDN list/],
  [['Tornado Cash'], { lists: ['EU'] }, 'no_match', /^No match for "Tornado Cash" on the lists checked\.$/],
  [['Diego Fernando Duque Martinez'], { birth_date: '1972-01-31' }, 'no_match', /It was on the OFAC SDN list as DUQUE MARTINEZ, Diego Fernando .* removed on 2013-04-30\./],
  [['Diego Fernando Duque Martinez'], {}, 'no_match', /The name alone does not show that it is the same person\./],
  [['Diego Fernando Duque Martinez'], { birth_date: '1990-05-05' }, 'no_match', /^No match for "Diego Fernando Duque Martinez" on the lists checked\.$/],
  [['Margaret Ellen Whitcombe'], { as_of: '2019', today: false }, 'no_match', /an entry removed since 2019 may be missing\.$/],
  [[], { ...number('other', 'IMO 1009376') }, 'no_match', /as ALFA NERO .*listed 2022-08-02\) and was removed on 2023-06-01\./],
  [[], { ...number('other', '1009376'), as_of: '2023-01-15', today: false }, 'match', /was ALFA NERO on the OFAC SDN list/],
  [['Karafarin Bank'], { as_of: '2014', today: false }, 'match', /listed 2012-07-12/],
  [['Karafarin Bank'], { as_of: '2017-06-01', today: false }, 'no_match', /not on 2017-06-01: OFAC removed it on 2016-01-16 and added it again on 2018-11-05\./],
  [['Karafarin Bank'], { as_of: '2020', today: false }, 'match', /listed 2012-07-12/],
  [[], { ...wallet('0x098B716B8Aaf21512996dC57EB0615e2383E2f96'), as_of: '2015', today: false }, 'no_match', /only since 2019-09-13, after 2015\./],
  [['Vladimir Putin'], { as_of: '2022-01', today: false }, 'no_match', /only since 2022-02-25, after 2022-01\./],
  [['Vladimir Putin'], { as_of: '2022', today: false }, 'match', /The listing began within the time asked about, on 2022-02-25\./],
  // The removal is found whatever name or number of the listed party the question uses.
  [['NIOC'], { as_of: '2017-06-01', today: false }, 'no_match', /not on 2017-06-01: OFAC removed it on 2016-01-16 and added it again on 2018-11-05\./],
  [['NIOC'], { as_of: '2017-06-01' }, 'match', /not on the OFAC SDN list \(removed 2016-01-16, added again 2018-11-05\)/],
  [[], { ...wallet('TNiq9AXBp9EjUqhDhrwrfvAA8U3GUQZH81'), as_of: '2017-06-01', today: false }, 'no_match', /not on 2017-06-01: OFAC removed it on 2016-01-16/],
  [['Karafarin Bank'], { as_of: '2016', today: false }, 'match', /not on the OFAC SDN list all that time: removed 2016-01-16, added again 2018-11-05\./],
  [['Ramzan Akhmatovich Kadyrov'], { lists: ['OFAC'], as_of: '2023-06-01', today: false }, 'match', /listed 2017-12-20/],
  // Listed and removed within the time asked about.
  [['Antal Rogan'], { as_of: '2025', today: false }, 'match', /began within the time asked about, on 2025-01-07\. OFAC removed it on 2025-04-15\./],
  [['Antal Rogan'], { as_of: '2025-05', today: false }, 'no_match', /removed on 2025-04-15/],
  [['Bodegas Banyolas'], { as_of: '2019', today: false }, 'match', /OFAC removed it on 2019-08-01\./],
  // A ship's number is not a person's document number, and one first name does not confirm one.
  [[], { ...number('imo', '8534760'), as_of: '2007-03-28', today: false }, 'no_match', /may be missing\.$/],
  [[], number('imo', '8071366'), 'no_match', /^No match/],
  [['Carlos Smith'], { ...number('other', '8745045'), as_of: '2010', today: false }, 'no_match', /may be missing\.$/],
  [['MARIA Whitcombe'], { ...number('other', '21243624'), as_of: '2021', today: false }, 'no_match', /may be missing\.$/],
  [['Prominvestbank'], { as_of: '2023-06-01', today: false }, 'no_match', /not checked for a name of one word/],
  [['Margaret Ellen Whitcombe'], { as_of: '2019' }, 'no_match', /an entry removed since 2019 may be missing\.$/],
  // The yearly files give no listing date of OFAC's own: at most a possible match, and never "not listed now" for a party that is.
  [['Bodegas Banyolas'], { as_of: '2015', today: false }, 'possible_match', /added on 2012-08-15 and removed on 2019-08-01\..*not on the lists checked now/],
  [['Bank Melli Iran'], { as_of: '2012-06-01', today: false }, 'possible_match', /removed on 2016-01-16\..*listed now, but only since 2018-11-05/],
  [['Bank Melli'], { as_of: '2012-06-01' }, 'match', /On 2012-06-01: not certain for the OFAC SDN list \(an entry of this name was removed on 2016-01-16/],
  [['Islamic Resistance Movement'], { as_of: '2021-06-01', today: false }, 'match', /is HAMAS on the OFAC SDN/],
  // Another party of the same name: another birth date, IMO number, kind or legal form.
  [['Aleksey Krivoruchko'], { birth_date: '1975-07-17', as_of: '2015-01-01', today: false }, 'no_match', /only since 2021-03-02/],
  [[], { ...number('imo', '9110626'), as_of: '2009', today: false }, 'no_match', /added 2014-08-29/],
  [['SUNRISE LPG'], { ...number('imo', '9999993'), as_of: '2015-12-31', today: false }, 'no_match', /may be missing\.$/],
  [['MIRASOL INTERNATIONAL LLC'], { as_of: '2009-06-12', today: false }, 'no_match', /may be missing\.$/],
  [['Margaret Whitcombe'], { ...number('other', '1018185'), birth_date: '1990' }, 'no_match', /^No match for "Margaret Whitcombe" on the lists checked\.$/],
  [[], { ...number('other', '228'), as_of: '2021-01-01', today: false }, 'no_match', /may be missing\.$/],
  [['Margaret Ellen Whitcombe'], {}, 'no_match', /^No match for "Margaret Ellen Whitcombe" on the lists checked\.$/]
]) test(`sanctions, removed entries: ${names} ${JSON.stringify(more)}`, () => { const r = screen(names, more); assert.equal(r.verdict, want, r.answer); assert.match(r.answer, says); assert.equal(r.matched, want === 'match') })
test('sanctions: a removed entry without a listing date leaves a past date open', () => {
  const r = screen(['ARTA SHIPPING ENTERPRISES LIMITED'], { as_of: '2012-06-01', today: false }); assert.equal(r.status, 'cannot_determine', r.answer); assert.match(r.answer, /The name is listed now, but only since 2012-07-12/)
})
test('sanctions: a listed name is found without the initials behind it', () => {
  for (const n of ['Korea Kwangson Banking Corporation', 'Korea Kwangson Banking Corporation (KKBC)']) assert.equal(screen([n], { lists: ['UN'] }).verdict, 'match', n)
  assert.doesNotMatch(screen(['NIOC'], { as_of: '2017-06-01', today: false }).answer, /not checked/)
})
test('sanctions: a listed document number under another name needs review', () => {
  const r = screen(['Margaret Whitcombe'], number('other', '1084010')); assert.equal(r.verdict, 'possible_match', r.answer); assert.equal(r.matched, false)
  assert.match(r.answer, /the number 1084010 belongs to AL ZAWAHIRI Dr\. Ayman on the .* but the question gives it for "Margaret Whitcombe"/)
  for (const n of [['Ayman al-Zawahiri'], []]) assert.equal(screen(n, number('other', '1084010')).verdict, 'match')
  assert.equal(screen(['Vladimir Putin'], number('other', '1084010')).verdict, 'match')
})
test('sanctions: a list that is not covered is named once', () => {
  assert.match(screen(['Vladimir Putin'], { other_lists: ['UK sanctions list'] }).answer, /^The UK list is not covered\./)
  assert.match(screen(['Vladimir Putin'], { lists: ['OFAC', 'UN', 'EU'], other_lists: ['UK list', 'Canada'] }).answer, /^Match: .* The UK and Canada lists are not covered\.$/)
})
test('sanctions: a month is a date of its own', () => {
  const f = { names: ['Acme'], other_parties: [], identifiers: [], other_lists: [], birth_date: null, other_birth_date: null, as_of: '2022-01' }
  assert.equal(sanctions.check(f, 'Was Acme listed in January 2022?'), null); assert.equal(sanctions.check({ ...f, as_of: null, birth_date: '1970-10' }, 'Acme, born October 1970'), null)
  assert.match(screen(['Vladimir Putin'], { birth_date: '1952-10' }).answer, /^Match: /); assert.equal(screen(['Vladimir Putin'], { birth_date: '1970-10' }).verdict, 'no_match')
})
test('sanctions: the current lists are checked even if the removals cannot be read', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'removals-')); fs.copyFileSync(new URL('./data/sanctions.json', import.meta.url), path.join(dir, 'sanctions.json')); fs.writeFileSync(path.join(dir, 'removals.json'), 'null')
  const code = `import { sanctions } from ${JSON.stringify(new URL('../src/sanctions.mjs', import.meta.url).href)}; const f = { topic: 'screening', identifiers: [], birth_date: null, other_birth_date: null, other_parties: [], as_of: null, today: true, lists: [], other_lists: [] }; console.log(JSON.stringify([sanctions.run({ ...f, names: ['Vladimir Putin'] }), sanctions.run({ ...f, names: ['Tornado Cash'], as_of: '2023', today: false })]))`
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' }); fs.rmSync(dir, { recursive: true })
  const [putin, tornado] = JSON.parse(out.stdout); assert.equal(putin.verdict, 'match'); assert.match(tornado.answer, /OFAC's removals could not be checked/); assert.match(out.stderr, /removals\.json/)
})
test('OFAC text files: entries added and removed', () => {
  const old = `02/05/08:\n\nThe following [SDNT] entries have been added to OFAC's SDN list:\n\nDOE PEREZ, John (a.k.a. "EL JOTA"), Cali,\nColombia; DOB 31 Jan 1972; Cedula No. 8191760 (Colombia)\n(individual) [SDNT]\n\nBIG SHIP; DOB 1960 (individual) [SDNT]\n\nOTHER CO. LTDA., Cali, Colombia [SDNT]\n`
  const later = `04/30/13:\n\nThe following [SDNT] entries have been removed: \n\nDOE PEREZ, John (a.k.a. "EL JOTA"), Cali, Colombia; DOB 31 Jan 1972; Cedula\nNo. 8191760 (Colombia) (individual) [SDNT].\n\nBIG SHIP (ABCD) Crude Oil Tanker 34,900DWT Iran flag; Vessel\nRegistration Identification IMO 9107655 (vessel) [IRAN]\n(Linked To: SOME COMPANY).\n\nThe following [SDNT] entries have been changed: \n\nTHIRD NAME, Jane (individual) [SDNT]. -to- THIRD NAME, Janet (individual) [SDNT].\n\nresulting in the removal of the following [SDNT] entries:\n\nFOURTH NAME, Jane (individual) [SDNT].\n\nThe following [SDNT] entries have been added to OFAC's SDN list:\n\nDOE PEREZ, John; DOB 31 Jan 1972 (individual) [SDNT].\n`
  const [john, ship, ...rest] = fromArchives([old, later])
  assert.deepEqual([john.names, john.dob, john.ids, john.date, john.removed, john.again, john.type], [[{ n: 'DOE PEREZ, John', p: 1, w: 0 }, { n: 'EL JOTA', p: 0, w: 1 }], [['1972-01-31', '1972-01-31']], ['8191760'], '2008-02-05', '2013-04-30', '2013-04-30', 'individual'])
  assert.deepEqual([ship.names[0].n, ship.ids, ship.type, ship.date, rest], ['BIG SHIP', ['9107655'], 'vessel', null, []])
})
test('OFAC change records: only entries taken off the SDN list, on the day of the record', () => {
  const list = (id, attr, inner = '') => `<entity id="${id}"${attr}>${inner}<sanctionsLists><sanctionsList id="1" datePublished="2022-08-08"`
  const e = (id, attr, end) => `${list(id, attr, '<generalInfo><entityType refId="601">Entity</entityType></generalInfo>')}${end}>SDN List</sanctionsList></sanctionsLists><names><name id="1"><isPrimary>true</isPrimary><isLowQuality>false</isLowQuality><translations><translation id="1"><formattedFullName>A &amp; B</formattedFullName></translation></translations></name></names><features><feature id="1"><type featureTypeId="345">Digital Currency Address - ETH</type><value>0xabc</value></feature></features></entity>`
  const got = fromChanges(`<sanctionsData><publicationInfo><datePublished>2025-03-21T00:00:00-04:00</datePublished></publicationInfo>${e(1, ' action="remove"', '')}${e(2, ' action="add"', '')}${e(3, '', ' action="remove"')}${e(4, '', '')}${list(5, '')} action="remove">SDN List</sanctionsList></sanctionsLists></entity>${list(6, '')} action="remove">SDN List</sanctionsList></sanctionsLists></entity></sanctionsData>`, new Map([['5', { uid: '5', date: '2018-08-15', names: [{ n: 'KNOWN BANK' }], ids: [] }]]))
  assert.deepEqual(got.map(p => [p.uid, p.date, p.removed, p.names?.[0].n]), [['1', '2022-08-08', '2025-03-21', 'A & B'], ['3', '2022-08-08', '2025-03-21', 'A & B'], ['5', '2022-08-08', '2025-03-21', 'KNOWN BANK'], ['6', '2022-08-08', '2025-03-21', undefined]])
})
