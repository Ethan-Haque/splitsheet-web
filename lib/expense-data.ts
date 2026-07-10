/** Index into the chart color palette. */
export type ChartColor = 1 | 2 | 3 | 4 | 5

export type Person = {
  id: string
  name: string
  color: ChartColor
  /** Account id of the linked user; null/absent for ghost members. */
  userId?: string | null
  role?: 'owner' | 'member'
}

export type Expense = {
  id: string
  date: string // ISO yyyy-mm-dd
  description: string
  category: Category
  /** person id who paid */
  paidBy: string
  amount: number
  /** person ids splitting this expense equally */
  participants: string[]
}

/** A direct, person-to-person charge: `from` owes `to` the amount. */
export type DirectCharge = {
  id: string
  from: string
  to: string
  description: string
  amount: number
}

/** A recorded payment: `from` paid `to` to settle up. */
export type Settlement = {
  id: string
  from: string
  to: string
  date: string // ISO yyyy-mm-dd
  note: string
  amount: number
}

export type TripData = {
  name: string
  currency: string
  people: Person[]
  expenses: Expense[]
  charges: DirectCharge[]
  settlements: Settlement[]
}

export const CATEGORIES = [
  'Lodging',
  'Food',
  'Transport',
  'Activities',
  'Groceries',
  'Drinks',
  'Other',
] as const

export type Category = (typeof CATEGORIES)[number]

/** Balances within this of zero count as settled (cent-rounding noise). */
export const BALANCE_EPSILON = 0.005

export type BalanceDirection = 'up' | 'down' | 'even'

/** Whether a net balance means the person gets money back, owes, or is settled. */
export function balanceDirection(net: number): BalanceDirection {
  if (net > BALANCE_EPSILON) return 'up'
  if (net < -BALANCE_EPSILON) return 'down'
  return 'even'
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

/** Each person's equal share of a single expense (0 if not a participant). */
export function shareOf(expense: Expense, personId: string): number {
  if (!expense.participants.includes(personId)) return 0
  if (expense.participants.length === 0) return 0
  return expense.amount / expense.participants.length
}

/**
 * Net balance per person across all shared expenses AND direct charges.
 * Positive => the group owes this person (they are up).
 * Negative => this person owes the group.
 */
export function computeBalances(data: TripData): Record<string, number> {
  const bal: Record<string, number> = {}
  for (const p of data.people) bal[p.id] = 0

  for (const e of data.expenses) {
    if (bal[e.paidBy] !== undefined) bal[e.paidBy] += e.amount
    for (const pid of e.participants) {
      if (bal[pid] !== undefined) bal[pid] -= shareOf(e, pid)
    }
  }

  for (const c of data.charges) {
    if (bal[c.from] !== undefined) bal[c.from] -= c.amount
    if (bal[c.to] !== undefined) bal[c.to] += c.amount
  }

  // A recorded payment moves the payer's balance up and the payee's down.
  for (const s of data.settlements) {
    if (bal[s.from] !== undefined) bal[s.from] += s.amount
    if (bal[s.to] !== undefined) bal[s.to] -= s.amount
  }

  return bal
}

export function totalPaidBy(data: TripData, personId: string): number {
  return data.expenses
    .filter((e) => e.paidBy === personId)
    .reduce((s, e) => s + e.amount, 0)
}

export function totalShareOf(data: TripData, personId: string): number {
  return data.expenses.reduce((s, e) => s + shareOf(e, personId), 0)
}

export function tripTotal(data: TripData): number {
  return data.expenses.reduce((s, e) => s + e.amount, 0)
}

/** A suggested settle-up payment (not yet recorded). */
export type Transfer = { from: string; to: string; amount: number }

/** Greedy minimal settlement plan from net balances. */
export function computeSettlements(
  data: TripData,
  balances: Record<string, number> = computeBalances(data),
): Transfer[] {
  const debtors: { id: string; amt: number }[] = []
  const creditors: { id: string; amt: number }[] = []

  for (const p of data.people) {
    const v = round2(balances[p.id] ?? 0)
    if (v < -BALANCE_EPSILON) debtors.push({ id: p.id, amt: -v })
    else if (v > BALANCE_EPSILON) creditors.push({ id: p.id, amt: v })
  }

  debtors.sort((a, b) => b.amt - a.amt)
  creditors.sort((a, b) => b.amt - a.amt)

  const settlements: Transfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt)
    if (pay > BALANCE_EPSILON) {
      settlements.push({
        from: debtors[i].id,
        to: creditors[j].id,
        amount: round2(pay),
      })
    }
    debtors[i].amt -= pay
    creditors[j].amt -= pay
    if (debtors[i].amt < BALANCE_EPSILON) i++
    if (creditors[j].amt < BALANCE_EPSILON) j++
  }
  return settlements
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatMoney(n: number, currency = '$'): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}${currency}${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function personById(data: TripData, id: string): Person | undefined {
  return data.people.find((p) => p.id === id)
}
