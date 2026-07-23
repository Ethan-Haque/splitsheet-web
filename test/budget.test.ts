import { describe, expect, it } from 'vitest'
import {
  budgetPace,
  categoryBudgetStatus,
  elapsedFraction,
  tripBudgetStatus,
} from '@/lib/budget'
import type { Expense, TripData } from '@/lib/expense-data'

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'e1',
    date: '2026-07-01',
    description: 'Test',
    category: 'Other',
    paidBy: 'a',
    amount: 0,
    participants: ['a', 'b'],
    splitMode: 'equal',
    ...overrides,
  }
}

const base: TripData = {
  name: 'Trip',
  currency: '$',
  currencyCode: 'USD',
  people: [
    { id: 'a', name: 'Ana', color: 1 },
    { id: 'b', name: 'Ben', color: 2 },
  ],
  expenses: [],
  charges: [],
  settlements: [],
}

describe('tripBudgetStatus', () => {
  it('reports remaining and pct under budget', () => {
    const data: TripData = {
      ...base,
      expenses: [expense({ amount: 30 }), expense({ id: 'e2', amount: 45 })],
    }
    const status = tripBudgetStatus(data, 100)
    expect(status).toMatchObject({ spent: 75, budget: 100, remaining: 25, over: false })
    expect(status.pct).toBeCloseTo(0.75)
  })

  it('flags over budget and a negative remaining', () => {
    const data: TripData = { ...base, expenses: [expense({ amount: 120.5 })] }
    const status = tripBudgetStatus(data, 100)
    expect(status.over).toBe(true)
    expect(status.remaining).toBe(-20.5)
    expect(status.pct).toBeCloseTo(1.205)
  })

  it('treats cent-rounding noise as not over budget', () => {
    const data: TripData = { ...base, expenses: [expense({ amount: 100.004 })] }
    expect(tripBudgetStatus(data, 100).over).toBe(false)
  })

  it('yields pct 0 for a zero budget rather than dividing by zero', () => {
    const data: TripData = { ...base, expenses: [expense({ amount: 10 })] }
    expect(tripBudgetStatus(data, 0).pct).toBe(0)
  })
})

describe('categoryBudgetStatus', () => {
  it('returns only capped categories, largest cap first', () => {
    const data: TripData = {
      ...base,
      expenses: [
        expense({ id: 'e1', category: 'Food', amount: 40 }),
        expense({ id: 'e2', category: 'Lodging', amount: 200 }),
      ],
    }
    const rows = categoryBudgetStatus(data, { Food: 50, Lodging: 150, Drinks: 20 })
    expect(rows.map((r) => r.category)).toEqual(['Lodging', 'Food', 'Drinks'])
    expect(rows[0]).toMatchObject({ category: 'Lodging', spent: 200, over: true })
    expect(rows[1]).toMatchObject({ category: 'Food', spent: 40, over: false })
    // Capped but never spent on.
    expect(rows[2]).toMatchObject({ category: 'Drinks', spent: 0, pct: 0 })
  })

  it('ignores non-positive or absent caps', () => {
    const data: TripData = { ...base, expenses: [expense({ category: 'Food', amount: 40 })] }
    expect(categoryBudgetStatus(data, { Food: 0 })).toEqual([])
    expect(categoryBudgetStatus(data, {})).toEqual([])
  })
})

describe('elapsedFraction', () => {
  it('clamps before, during, and after the range', () => {
    expect(elapsedFraction('2026-07-10', '2026-07-20', '2026-07-05')).toBe(0)
    expect(elapsedFraction('2026-07-10', '2026-07-20', '2026-07-15')).toBeCloseTo(0.5)
    expect(elapsedFraction('2026-07-10', '2026-07-20', '2026-07-25')).toBe(1)
  })

  it('handles a single-day trip', () => {
    expect(elapsedFraction('2026-07-10', '2026-07-10', '2026-07-09')).toBe(0)
    expect(elapsedFraction('2026-07-10', '2026-07-10', '2026-07-10')).toBe(1)
  })

  it('returns 0 on an unparseable date', () => {
    expect(elapsedFraction('nope', '2026-07-20', '2026-07-15')).toBe(0)
  })
})

describe('budgetPace', () => {
  it('is over once spend passes the budget', () => {
    expect(budgetPace(1.2, 0.3)).toBe('over')
  })

  it('is fast when spend outruns elapsed time beyond tolerance', () => {
    expect(budgetPace(0.8, 0.4)).toBe('fast')
  })

  it('is on-track within tolerance', () => {
    expect(budgetPace(0.55, 0.5)).toBe('on-track')
    expect(budgetPace(0.3, 0.9)).toBe('on-track')
  })
})
