import {
  computeBalances,
  round2,
  tripTotal,
  type Person,
  type TripData,
} from '@/lib/expense-data'

export type TripStatus = 'active' | 'upcoming' | 'settled'

/** A full trip: the spreadsheet data plus dashboard metadata. */
export type Trip = TripData & {
  id: string
  location: string
  startDate: string // ISO
  endDate: string // ISO
  /** Tailwind gradient classes for the dashboard card cover. */
  cover: string
  status: TripStatus
  /** ISO 4217 code; `currency` (from TripData) is its display symbol. */
  currencyCode: string
}

/** Currencies a trip can use. Kept in sync with the backend's CURRENCY_SYMBOLS. */
export const CURRENCIES = [
  { code: 'USD', symbol: '$' },
  { code: 'CAD', symbol: '$' },
  { code: 'AUD', symbol: '$' },
  { code: 'NZD', symbol: '$' },
  { code: 'MXN', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
  { code: 'INR', symbol: '₹' },
  { code: 'KRW', symbol: '₩' },
  { code: 'BRL', symbol: 'R$' },
] as const

/** Card covers for trips; static class strings so Tailwind picks them up.
    Kept in sync with the backend, which stores an index into this list. */
export const COVER_GRADIENTS = [
  'bg-linear-to-br from-sky-400 via-cyan-500 to-blue-600',
  'bg-linear-to-br from-pink-300 via-rose-400 to-fuchsia-500',
  'bg-linear-to-br from-slate-300 via-sky-300 to-indigo-400',
  'bg-linear-to-br from-teal-300 via-emerald-400 to-amber-300',
  'bg-linear-to-br from-violet-400 via-purple-400 to-indigo-500',
  'bg-linear-to-br from-amber-300 via-orange-400 to-rose-400',
] as const

export function tripById(trips: Trip[], id: string): Trip | undefined {
  return trips.find((t) => t.id === id)
}

/** The trip member linked to the given account, or null (not yet claimed). */
export function memberIdForUser(data: TripData, userId: string): string | null {
  return data.people.find((p) => p.userId === userId)?.id ?? null
}

/** A member's net position on a trip (positive = they are owed). */
export function userBalance(trip: TripData, memberId: string | null): number {
  if (!memberId) return 0
  return round2(computeBalances(trip)[memberId] ?? 0)
}

export type TripSummary = {
  total: number
  balance: number
  members: number
  entries: number
}

/** Summary stats for a trip card, from the viewing member's perspective. */
export function summarize(trip: Trip, memberId: string | null): TripSummary {
  return {
    total: tripTotal(trip),
    balance: userBalance(trip, memberId),
    members: trip.people.length,
    entries: trip.expenses.length,
  }
}

/** Format a trip's date range like "Jun 12 – 16, 2026". */
export function formatRange(startISO: string, endISO: string): string {
  const s = new Date(startISO + 'T00:00:00')
  const e = new Date(endISO + 'T00:00:00')
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' })
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  const year = e.getFullYear()
  if (sameMonth) {
    return `${month(s)} ${s.getDate()} – ${e.getDate()}, ${year}`
  }
  return `${month(s)} ${s.getDate()} – ${month(e)} ${e.getDate()}, ${year}`
}

export type ActivityItem = {
  id: string
  tripId: string
  tripName: string
  actor: Person
  action: string
  detail: string
  amount?: number
  when: string
}

/** A recent-activity feed derived from the most recent expenses across trips. */
export function recentActivity(trips: Trip[], limit = 6): ActivityItem[] {
  const items: ActivityItem[] = []
  for (const trip of trips) {
    for (const e of trip.expenses) {
      const actor = trip.people.find((p) => p.id === e.paidBy)
      if (!actor) continue
      items.push({
        id: `${trip.id}-${e.id}`,
        tripId: trip.id,
        tripName: trip.name,
        actor,
        action: 'added',
        detail: e.description,
        amount: e.amount,
        when: e.date,
      })
    }
    for (const c of trip.charges) {
      const actor = trip.people.find((p) => p.id === c.from)
      const to = trip.people.find((p) => p.id === c.to)
      if (!actor || !to) continue
      items.push({
        id: `${trip.id}-${c.id}`,
        tripId: trip.id,
        tripName: trip.name,
        actor,
        action: `charged ${to.name}`,
        detail: c.description,
        amount: c.amount,
        when: trip.startDate,
      })
    }
  }
  return items
    // Newest first, with a stable id tiebreaker so ties resolve identically
    // on server and client (a non-total comparator causes hydration mismatch).
    .sort((a, b) => (a.when !== b.when ? (a.when < b.when ? 1 : -1) : a.id < b.id ? -1 : 1))
    .slice(0, limit)
}
