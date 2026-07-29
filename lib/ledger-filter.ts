import type { Category, Expense } from '@/lib/expense-data'

/**
 * A view over the ledger: which expenses to show and in what order. Purely a
 * display concern — the money math (balances, budget, insights, settle-up)
 * always runs on the full expense list, never the filtered one.
 */
export type LedgerFilter = {
  /** Substring match against the description, case- and trim-insensitive. */
  text: string
  /** Person ids; an expense matches if any is its payer or a participant. */
  people: string[]
  categories: Category[]
  /** ISO yyyy-mm-dd lower bound, inclusive. */
  from?: string
  /** ISO yyyy-mm-dd upper bound, inclusive. */
  to?: string
}

export type LedgerSort = {
  key: 'date' | 'amount' | 'description'
  dir: 'asc' | 'desc'
}

/**
 * The cleared filter. Every field is spelled out, including the optional dates,
 * so this resets a filter when spread over one and not only when it replaces
 * one outright. Clearing is the operation that has to stay exhaustive: a field
 * missed here leaves the ledger narrowed with nothing on screen saying why.
 */
export const EMPTY_FILTER: LedgerFilter = {
  text: '',
  people: [],
  categories: [],
  from: undefined,
  to: undefined,
}

export const DEFAULT_SORT: LedgerSort = { key: 'date', dir: 'desc' }

/** Whether the filter would narrow the ledger (i.e. any field is set). */
export function isActiveFilter(f: LedgerFilter): boolean {
  return (
    f.text.trim() !== '' ||
    f.people.length > 0 ||
    f.categories.length > 0 ||
    f.from !== undefined ||
    f.to !== undefined
  )
}

/**
 * Narrow the ledger. Fields are ANDed together; within a field the match is an
 * OR (any selected person, any selected category). An empty filter is identity.
 */
export function filterExpenses(expenses: Expense[], f: LedgerFilter): Expense[] {
  const text = f.text.trim().toLowerCase()
  return expenses.filter((e) => {
    if (text && !e.description.toLowerCase().includes(text)) return false
    if (
      f.people.length > 0 &&
      !f.people.some((id) => e.paidBy === id || e.participants.includes(id))
    ) {
      return false
    }
    if (f.categories.length > 0 && !f.categories.includes(e.category)) return false
    if (f.from && e.date < f.from) return false
    if (f.to && e.date > f.to) return false
    return true
  })
}

/** Sort a copy of the list. Stable — equal keys keep their input order. */
export function sortExpenses(expenses: Expense[], s: LedgerSort): Expense[] {
  const factor = s.dir === 'asc' ? 1 : -1
  return expenses
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const cmp = compare(a.e, b.e, s.key)
      return cmp !== 0 ? cmp * factor : a.i - b.i
    })
    .map(({ e }) => e)
}

function compare(a: Expense, b: Expense, key: LedgerSort['key']): number {
  switch (key) {
    case 'amount':
      return a.amount - b.amount
    case 'description':
      return a.description.localeCompare(b.description)
    case 'date':
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  }
}
