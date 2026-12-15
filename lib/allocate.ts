/**
 * Divides `totalCents` across ids in proportion to their weights, so the
 * parts are whole cents that add up to the total exactly. Leftover cents go
 * by largest remainder, ties broken by id, the same order the balance math's
 * shares split uses (lib/expense-data.ts).
 *
 * Ids with zero weight get nothing. If every weight is zero, so does everyone.
 */
export function allocateCents(
  totalCents: number,
  weights: Record<string, number>,
): Record<string, number> {
  const ids = Object.keys(weights).sort()
  const totalWeight = ids.reduce((s, id) => s + weights[id], 0)
  const out: Record<string, number> = {}
  if (totalWeight <= 0) {
    for (const id of ids) out[id] = 0
    return out
  }
  const raw = ids.map((id) => (totalCents * weights[id]) / totalWeight)
  let remainder = totalCents
  for (const [i, id] of ids.entries()) {
    out[id] = Math.floor(raw[i])
    remainder -= out[id]
  }
  const byRemainder = ids
    .map((id, i) => ({ id, frac: raw[i] - Math.floor(raw[i]) }))
    .filter(({ id }) => weights[id] > 0)
    .sort((a, b) => b.frac - a.frac || (a.id < b.id ? -1 : 1))
  for (const { id } of byRemainder) {
    if (remainder <= 0) break
    out[id] += 1
    remainder -= 1
  }
  return out
}

export function toCents(dollars: number): number {
  return Math.round((dollars + Number.EPSILON) * 100)
}
