import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SORT,
  EMPTY_FILTER,
  filterExpenses,
  isActiveFilter,
  sortExpenses,
  type LedgerFilter,
} from '@/lib/ledger-filter'
import type { Expense } from '@/lib/expense-data'

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'e1',
    date: '2026-07-01',
    description: 'Test',
    category: 'Other',
    paidBy: 'a',
    amount: 0,
    participants: [],
    splitMode: 'equal',
    ...overrides,
  }
}

const filter = (overrides: Partial<LedgerFilter>): LedgerFilter => ({
  ...EMPTY_FILTER,
  ...overrides,
})

describe('isActiveFilter', () => {
  it('is false for the empty filter', () => {
    expect(isActiveFilter(EMPTY_FILTER)).toBe(false)
    expect(isActiveFilter(filter({ text: '   ' }))).toBe(false)
  })

  it('is true when any field is set', () => {
    expect(isActiveFilter(filter({ text: 'taxi' }))).toBe(true)
    expect(isActiveFilter(filter({ people: ['a'] }))).toBe(true)
    expect(isActiveFilter(filter({ categories: ['Food'] }))).toBe(true)
    expect(isActiveFilter(filter({ from: '2026-07-01' }))).toBe(true)
    expect(isActiveFilter(filter({ to: '2026-07-01' }))).toBe(true)
  })

  it('EMPTY_FILTER clears every field isActiveFilter inspects', () => {
    // Spread rather than replaced, so a field left off EMPTY_FILTER shows up
    // here instead of silently surviving a "Clear".
    const everything = filter({
      text: 'taxi',
      people: ['a'],
      categories: ['Food'],
      from: '2026-07-01',
      to: '2026-07-31',
    })
    expect(isActiveFilter(everything)).toBe(true)
    expect(isActiveFilter({ ...everything, ...EMPTY_FILTER })).toBe(false)
  })
})

describe('filterExpenses', () => {
  const expenses = [
    expense({ id: 'e1', description: 'Hotel Roma', category: 'Lodging', date: '2026-07-01', paidBy: 'a', participants: ['a', 'b'] }),
    expense({ id: 'e2', description: 'Dinner', category: 'Food', date: '2026-07-03', paidBy: 'b', participants: ['b', 'c'] }),
    expense({ id: 'e3', description: 'Taxi to airport', category: 'Transport', date: '2026-07-05', paidBy: 'c', participants: ['a', 'c'] }),
  ]

  it('is identity for the empty filter', () => {
    expect(filterExpenses(expenses, EMPTY_FILTER)).toEqual(expenses)
  })

  it('matches description case- and trim-insensitively', () => {
    expect(filterExpenses(expenses, filter({ text: '  HOTEL ' })).map((e) => e.id)).toEqual(['e1'])
  })

  it('matches a person as payer OR participant', () => {
    // 'a' pays e1, participates in e3 (but not e2).
    expect(filterExpenses(expenses, filter({ people: ['a'] })).map((e) => e.id)).toEqual(['e1', 'e3'])
  })

  it('ORs within the people field', () => {
    expect(filterExpenses(expenses, filter({ people: ['b', 'c'] })).map((e) => e.id)).toEqual(['e1', 'e2', 'e3'])
  })

  it('filters by category', () => {
    expect(filterExpenses(expenses, filter({ categories: ['Food', 'Transport'] })).map((e) => e.id)).toEqual(['e2', 'e3'])
  })

  it('intersects an inclusive date range', () => {
    expect(
      filterExpenses(expenses, filter({ from: '2026-07-03', to: '2026-07-05' })).map((e) => e.id),
    ).toEqual(['e2', 'e3'])
  })

  it('ANDs across fields', () => {
    expect(
      filterExpenses(expenses, filter({ people: ['a'], categories: ['Lodging'] })).map((e) => e.id),
    ).toEqual(['e1'])
  })
})

describe('sortExpenses', () => {
  const expenses = [
    expense({ id: 'e1', description: 'Bravo', date: '2026-07-03', amount: 20 }),
    expense({ id: 'e2', description: 'alpha', date: '2026-07-01', amount: 50 }),
    expense({ id: 'e3', description: 'Charlie', date: '2026-07-05', amount: 20 }),
  ]

  it('does not mutate the input', () => {
    const copy = [...expenses]
    sortExpenses(expenses, DEFAULT_SORT)
    expect(expenses).toEqual(copy)
  })

  it('sorts by date descending by default', () => {
    expect(sortExpenses(expenses, DEFAULT_SORT).map((e) => e.id)).toEqual(['e3', 'e1', 'e2'])
  })

  it('sorts by date ascending', () => {
    expect(sortExpenses(expenses, { key: 'date', dir: 'asc' }).map((e) => e.id)).toEqual(['e2', 'e1', 'e3'])
  })

  it('sorts by amount', () => {
    expect(sortExpenses(expenses, { key: 'amount', dir: 'desc' }).map((e) => e.id)).toEqual(['e2', 'e1', 'e3'])
  })

  it('sorts by description case-insensitively', () => {
    expect(sortExpenses(expenses, { key: 'description', dir: 'asc' }).map((e) => e.id)).toEqual(['e2', 'e1', 'e3'])
  })

  it('is stable for equal keys (amount ties keep input order)', () => {
    expect(sortExpenses(expenses, { key: 'amount', dir: 'asc' }).map((e) => e.id)).toEqual(['e1', 'e3', 'e2'])
  })
})
