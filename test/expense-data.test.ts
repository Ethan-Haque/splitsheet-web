import { describe, expect, it } from 'vitest'
import {
  balanceDirection,
  computeBalances,
  computeSettlements,
  formatMoney,
  round2,
  shareOf,
  type Expense,
  type TripData,
} from '@/lib/expense-data'

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'e1',
    date: '2026-07-01',
    description: 'Test expense',
    category: 'Other',
    paidBy: 'a',
    amount: 0,
    participants: [],
    splitMode: 'equal',
    ...overrides,
  }
}

function trip(overrides: Partial<TripData>): TripData {
  return {
    name: 'Test trip',
    currency: '$',
    currencyCode: 'USD',
    people: [
      { id: 'a', name: 'Ana', color: 1 },
      { id: 'b', name: 'Ben', color: 2 },
      { id: 'c', name: 'Cam', color: 3 },
    ],
    expenses: [],
    charges: [],
    settlements: [],
    ...overrides,
  }
}

describe('shareOf', () => {
  it('splits equally between participants', () => {
    const e = expense({ amount: 90, participants: ['a', 'b', 'c'] })
    expect(shareOf(e, 'a')).toBe(30)
    expect(shareOf(e, 'b')).toBe(30)
  })

  it('returns 0 for a non-participant', () => {
    const e = expense({ amount: 90, participants: ['a', 'b'] })
    expect(shareOf(e, 'c')).toBe(0)
  })

  it('allocates the odd cent when the amount does not divide evenly', () => {
    const e = expense({ amount: 100, participants: ['a', 'b', 'c'] })
    expect(shareOf(e, 'a')).toBe(33.34)
    expect(shareOf(e, 'b')).toBe(33.33)
    expect(shareOf(e, 'c')).toBe(33.33)
  })

  it('equal shares sum to the total, matching the same split by weight', () => {
    const equal = expense({ amount: 100, participants: ['a', 'b', 'c'] })
    const weighted = expense({
      amount: 100,
      participants: ['a', 'b', 'c'],
      splitMode: 'shares',
      splits: { a: 1, b: 1, c: 1 },
    })
    const sum = (e: Expense) =>
      round2(shareOf(e, 'a') + shareOf(e, 'b') + shareOf(e, 'c'))
    expect(sum(equal)).toBe(100)
    expect(['a', 'b', 'c'].map((id) => shareOf(equal, id))).toEqual(
      ['a', 'b', 'c'].map((id) => shareOf(weighted, id)),
    )
  })

  it('returns 0 with no participants', () => {
    const e = expense({ amount: 90 })
    expect(shareOf(e, 'a')).toBe(0)
  })

  it('reads exact splits directly, defaulting missing members to 0', () => {
    const e = expense({
      amount: 100,
      participants: ['a', 'b'],
      splitMode: 'exact',
      splits: { a: 30 },
    })
    expect(shareOf(e, 'a')).toBe(30)
    expect(shareOf(e, 'b')).toBe(0)
  })
})

describe('weighted (shares) splits', () => {
  const sharesExpense = (
    amount: number,
    participants: string[],
    splits: Record<string, number>,
  ) => expense({ amount, participants, splitMode: 'shares', splits })

  it('sums to the exact total, extra cent to the lowest member id on ties', () => {
    const e = sharesExpense(100, ['a', 'b', 'c'], { a: 1, b: 1, c: 1 })
    // 10000 cents / 3 leaves one remainder cent; equal fractions tie-break
    // by member id ascending, so 'a' absorbs it.
    expect(shareOf(e, 'a')).toBe(33.34)
    expect(shareOf(e, 'b')).toBe(33.33)
    expect(shareOf(e, 'c')).toBe(33.33)
    expect(round2(shareOf(e, 'a') + shareOf(e, 'b') + shareOf(e, 'c'))).toBe(100)
  })

  it('allocates by weight with largest-remainder rounding', () => {
    const e = sharesExpense(10, ['a', 'b', 'c'], { a: 1, b: 2, c: 3 })
    // Raw cents: a 166.67, b 333.33, c 500 — a has the largest fraction.
    expect(shareOf(e, 'a')).toBe(1.67)
    expect(shareOf(e, 'b')).toBe(3.33)
    expect(shareOf(e, 'c')).toBe(5)
  })

  it('gives the single cent of a tiny amount to one member', () => {
    const e = sharesExpense(0.01, ['a', 'b', 'c'], { a: 1, b: 1, c: 1 })
    expect(shareOf(e, 'a')).toBe(0.01)
    expect(shareOf(e, 'b')).toBe(0)
    expect(shareOf(e, 'c')).toBe(0)
  })

  it('returns all zeros when the total weight is 0', () => {
    const e = sharesExpense(50, ['a', 'b'], {})
    expect(shareOf(e, 'a')).toBe(0)
    expect(shareOf(e, 'b')).toBe(0)
  })

  it('gives nothing to participants with weight 0', () => {
    const e = sharesExpense(50, ['a', 'b', 'c'], { a: 1, b: 1 })
    expect(shareOf(e, 'a')).toBe(25)
    expect(shareOf(e, 'b')).toBe(25)
    expect(shareOf(e, 'c')).toBe(0)
  })
})

describe('computeBalances', () => {
  it('credits the payer and debits participants', () => {
    const data = trip({
      expenses: [expense({ amount: 90, paidBy: 'a', participants: ['a', 'b', 'c'] })],
    })
    expect(computeBalances(data)).toEqual({ a: 60, b: -30, c: -30 })
  })

  it('credits a payer who is not a participant with the full amount', () => {
    const data = trip({
      expenses: [expense({ amount: 50, paidBy: 'a', participants: ['b', 'c'] })],
    })
    expect(computeBalances(data)).toEqual({ a: 50, b: -25, c: -25 })
  })

  it('applies charges (from owes to) and recorded settlements (from paid to)', () => {
    const data = trip({
      expenses: [expense({ amount: 90, paidBy: 'a', participants: ['a', 'b', 'c'] })],
      charges: [{ id: 'c1', from: 'b', to: 'a', description: 'IOU', amount: 10 }],
      settlements: [
        { id: 's1', from: 'b', to: 'a', date: '2026-07-02', note: '', amount: 40, status: 'confirmed', recordedBy: null, confirmedAt: null },
      ],
    })
    expect(computeBalances(data)).toEqual({ a: 30, b: 0, c: -30 })
  })

  it('ignores ids that are not trip members', () => {
    const data = trip({
      expenses: [expense({ amount: 50, paidBy: 'ghost', participants: ['ghost', 'a'] })],
      charges: [{ id: 'c1', from: 'ghost', to: 'ghost2', description: '', amount: 5 }],
    })
    const bal = computeBalances(data)
    expect(Object.keys(bal).sort()).toEqual(['a', 'b', 'c'])
    expect(bal.a).toBe(-25)
  })

  it('balances sum to zero when the payer participates', () => {
    const data = trip({
      expenses: [
        expense({ id: 'e1', amount: 99.99, paidBy: 'a', participants: ['a', 'b', 'c'] }),
        expense({
          id: 'e2',
          amount: 45.5,
          paidBy: 'b',
          participants: ['a', 'b', 'c'],
          splitMode: 'shares',
          splits: { a: 2, b: 1, c: 1 },
        }),
      ],
    })
    const bal = computeBalances(data)
    const sum = Object.values(bal).reduce((s, v) => s + v, 0)
    expect(Math.abs(sum)).toBeLessThan(0.005)
  })
})

describe('computeSettlements', () => {
  const people = [
    { id: 'a', name: 'Ana', color: 1 as const },
    { id: 'b', name: 'Ben', color: 2 as const },
    { id: 'c', name: 'Cam', color: 3 as const },
    { id: 'd', name: 'Dee', color: 4 as const },
  ]

  it('settles a two-person trip with one transfer', () => {
    const data = trip({
      people: people.slice(0, 2),
      expenses: [expense({ amount: 50, paidBy: 'a', participants: ['a', 'b'] })],
    })
    expect(computeSettlements(data)).toEqual([{ from: 'b', to: 'a', amount: 25 }])
  })

  it('routes multiple debtors to creditors greedily, largest first', () => {
    const data = trip({ people })
    const transfers = computeSettlements(data, { a: 40, b: 10, c: -30, d: -20 })
    expect(transfers).toEqual([
      { from: 'c', to: 'a', amount: 30 },
      { from: 'd', to: 'a', amount: 10 },
      { from: 'd', to: 'b', amount: 10 },
    ])
  })

  it('suggests nothing when balances are within the epsilon', () => {
    const data = trip({ people })
    expect(computeSettlements(data, { a: 0.004, b: -0.004, c: 0, d: 0 })).toEqual([])
  })

  it('transfers exactly cover the positive balances', () => {
    const data = trip({ people })
    const balances = { a: 62.13, b: -20.71, c: -41.42, d: 0 }
    const transfers = computeSettlements(data, balances)
    const total = transfers.reduce((s, t) => s + t.amount, 0)
    expect(round2(total)).toBe(62.13)
    for (const t of transfers) expect(t.amount).toBe(round2(t.amount))
  })

  const five = [
    ...people,
    { id: 'e', name: 'Eve', color: 5 as const },
  ]

  it('uses fewer transfers than greedy when the group splits into zero-sum parts', () => {
    // Greedy pays e->a 3, d->a 1, d->b 2, c->b 1: four transfers.
    // {a, c, d} and {b, e} each net to zero, so three are enough.
    const data = trip({ people: five })
    const transfers = computeSettlements(data, { a: 4, b: 3, c: -1, d: -3, e: -3 })
    expect(transfers).toHaveLength(3)
    expect(applyTransfers({ a: 4, b: 3, c: -1, d: -3, e: -3 }, transfers)).toEqual({
      a: 0,
      b: 0,
      c: 0,
      d: 0,
      e: 0,
    })
  })

  it('is deterministic and sorted by amount, largest first', () => {
    const data = trip({ people: five })
    const balances = { a: 4, b: 3, c: -1, d: -3, e: -3 }
    const first = computeSettlements(data, balances)
    expect(computeSettlements(data, balances)).toEqual(first)
    const amounts = first.map((t) => t.amount)
    expect(amounts).toEqual([...amounts].sort((x, y) => y - x))
  })

  it('never needs more transfers than the zero-sum lower bound, on random trips', () => {
    let seed = 42
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    for (let round = 0; round < 200; round++) {
      const n = 2 + Math.floor(rand() * 9)
      const group = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        name: `P${i}`,
        color: 1 as const,
      }))
      // Small whole-dollar balances make coincidental zero-sum subsets likely.
      const cents = group.slice(1).map(() => (Math.floor(rand() * 9) - 4) * 100)
      cents.unshift(-cents.reduce((s, c) => s + c, 0))
      const balances = Object.fromEntries(group.map((p, i) => [p.id, cents[i] / 100]))
      const transfers = computeSettlements(trip({ people: group }), balances)

      const settled = applyTransfers(balances, transfers)
      for (const v of Object.values(settled)) expect(v).toBe(0)
      expect(transfers.length).toBe(optimalTransferCount(cents))
    }
  })

  it('falls back to greedy past the exact-plan limit and still settles everyone', () => {
    const group = Array.from({ length: 20 }, (_, i) => ({
      id: `p${String(i).padStart(2, '0')}`,
      name: `P${i}`,
      color: 1 as const,
    }))
    const balances = Object.fromEntries(
      group.map((p, i) => [p.id, i < 10 ? i + 1 : -(i - 9)]),
    )
    const transfers = computeSettlements(trip({ people: group }), balances)
    expect(transfers.length).toBeLessThanOrEqual(19)
    for (const v of Object.values(applyTransfers(balances, transfers))) expect(v).toBe(0)
  })
})

/** Balances after the transfers are paid, in whole cents. */
function applyTransfers(
  balances: Record<string, number>,
  transfers: { from: string; to: string; amount: number }[],
): Record<string, number> {
  const cents: Record<string, number> = {}
  // `+ 0` turns -0 into 0, so toBe(0) holds for an already-even member.
  for (const [id, v] of Object.entries(balances)) cents[id] = Math.round(v * 100) + 0
  for (const t of transfers) {
    const c = Math.round(t.amount * 100)
    cents[t.from] += c
    cents[t.to] -= c
  }
  return cents
}

/** Brute force: non-zero people minus the most disjoint zero-sum groups. */
function optimalTransferCount(cents: number[]): number {
  const vals = cents.filter((c) => c !== 0)
  const n = vals.length
  const memo = new Map<number, number>()
  const best = (mask: number): number => {
    if (mask === 0) return 0
    const hit = memo.get(mask)
    if (hit !== undefined) return hit
    // Groups containing the lowest member of `mask`, so each split counts once.
    const low = mask & -mask
    const rest = mask ^ low
    let out = -Infinity
    for (let sub = rest; ; sub = (sub - 1) & rest) {
      const g = sub | low
      let s = 0
      for (let i = 0; i < n; i++) if (g & (1 << i)) s += vals[i]
      if (s === 0) out = Math.max(out, 1 + best(mask ^ g))
      if (sub === 0) break
    }
    memo.set(mask, out)
    return out
  }
  return n - best((1 << n) - 1)
}

describe('round2 and balanceDirection', () => {
  it('rounds half-cents up despite float representation', () => {
    expect(round2(1.005)).toBe(1.01)
    expect(round2(10.994999)).toBe(10.99)
    expect(round2(-2.5)).toBe(-2.5)
  })

  it('rounds half-cents away from zero on both signs', () => {
    expect(round2(-1.005)).toBe(-1.01)
    expect(round2(2.675)).toBe(2.68)
    expect(round2(-2.675)).toBe(-2.68)
  })

  it('does not produce a negative zero', () => {
    // -0 formats as "-$0.00", which reads as a debt that isn't there.
    expect(Object.is(round2(-0.001), 0)).toBe(true)
  })

  it('treats balances within ±0.005 as even', () => {
    expect(balanceDirection(0.005)).toBe('even')
    expect(balanceDirection(-0.005)).toBe('even')
    expect(balanceDirection(0.0051)).toBe('up')
    expect(balanceDirection(-0.0051)).toBe('down')
  })
})

describe('formatMoney', () => {
  it('formats USD with two decimals and grouping', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50')
    expect(formatMoney(0, 'USD')).toBe('$0.00')
  })

  it('defaults to USD when no code is given', () => {
    expect(formatMoney(12)).toBe('$12.00')
  })

  it('signs negative amounts', () => {
    expect(formatMoney(-42.1, 'USD')).toBe('-$42.10')
  })

  it('renders zero-decimal currencies without fraction digits', () => {
    expect(formatMoney(1500, 'JPY')).toBe('¥1,500')
    expect(formatMoney(9800.4, 'KRW')).toBe('₩9,800')
  })

  it('disambiguates shared symbols by code', () => {
    expect(formatMoney(10, 'CAD')).toBe('CA$10.00')
    expect(formatMoney(10, 'MXN')).toBe('MX$10.00')
  })

  it('falls back to USD on an unknown currency code', () => {
    expect(formatMoney(5, 'NOPE')).toBe('$5.00')
  })
})
