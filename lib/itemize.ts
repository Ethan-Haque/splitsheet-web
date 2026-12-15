import { allocateCents, toCents } from '@/lib/allocate'
import type { ExpenseItems } from '@/lib/expense-data'

export type ItemizeResult =
  | {
      ok: true
      /** Bill total: every line plus tax and tip. */
      amount: number
      /** Everyone with at least one line, in the order they were passed. */
      participants: string[]
      /** Each participant's dollars, summing exactly to `amount`. */
      splits: Record<string, number>
    }
  | { ok: false; error: string }

/**
 * Turns an itemized bill into an exact split. Each line divides equally among
 * its people, and tax and tip spread in proportion to what each person
 * ordered. Rounding happens once, in whole cents over the whole bill, so the
 * splits add up to the total and equal orders get shares within a cent.
 *
 * `order` fixes the order of the returned participants (the trip's people).
 */
export function itemizeToExact(items: ExpenseItems, order: string[]): ItemizeResult {
  if (items.lines.length === 0) return { ok: false, error: 'Add at least one item' }
  const subtotals: Record<string, number> = {}
  let linesCents = 0
  for (const line of items.lines) {
    const cents = toCents(line.amount)
    if (!Number.isFinite(line.amount) || cents <= 0) {
      return { ok: false, error: 'Every item needs an amount above zero' }
    }
    if (line.people.length === 0) {
      return { ok: false, error: `Pick who had ${line.name.trim() || 'every item'}` }
    }
    const people = [...new Set(line.people)]
    for (const id of people) subtotals[id] = (subtotals[id] ?? 0) + cents / people.length
    linesCents += cents
  }

  const taxCents = toCents(items.tax)
  const tipCents = toCents(items.tip)
  if (taxCents < 0 || tipCents < 0 || Number.isNaN(taxCents) || Number.isNaN(tipCents)) {
    return { ok: false, error: 'Tax and tip can’t be negative' }
  }
  // Tax and tip scale everyone's unrounded subtotal by the same factor, so
  // each share is proportional to it: round once, over the whole bill.
  const totalCents = linesCents + taxCents + tipCents
  const shares = allocateCents(totalCents, subtotals)

  const participants = order.filter((id) => subtotals[id] !== undefined)
  // Anyone on a line but not in `order` still pays; keep them at the end.
  for (const id of Object.keys(subtotals)) if (!participants.includes(id)) participants.push(id)

  const splits: Record<string, number> = {}
  for (const id of participants) splits[id] = shares[id] / 100
  return {
    ok: true,
    amount: totalCents / 100,
    participants,
    splits,
  }
}
