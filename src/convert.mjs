import { specOf, text, item, amounts, currencyOf, withQuestion, tooLong } from './fx.mjs'

export const convert = specOf('convert', 'conversions')
export function direct(b) {
  const long = tooLong(b.from_currency, b.to_currency, b.amount); if (long) return long
  const from = text(b.from_currency), to = text(b.to_currency), amount = b.amount == null || b.amount === '' ? null : text(b.amount) ?? 'the value sent'
  if (!from && !to) return null
  const codes = [from, to].filter(Boolean).map(c => currencyOf(c).code).filter(Boolean)
  return withQuestion(b, { topic: 'currency', items: [item({ from, to, amount, value: Number.isFinite(b.amount) ? b.amount : null })] }, codes, amount === null ? 1 : amounts(amount).values[0] ?? null)
}
export const fields = ['converted_amount', 'amount', 'from_currency', 'to_currency', 'rate', 'rate_date', 'rate_type']
