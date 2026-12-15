import type {
  Category,
  Person,
  Transfer,
  TripData,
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
  /** Overall spending target in the trip currency; null/absent = no budget. */
  budget?: number | null
  /** Optional per-category caps; only present categories are capped. */
  categoryBudgets?: Partial<Record<Category, number>>
  /** Server timestamp, echoed back as ?since= when polling for changes. */
  updatedAt: string
}

/** Slim dashboard row from GET /api/trips?view=summary: trip metadata plus
    the caller's server-computed stats — no expense payload. */
export type TripSummary = {
  id: string
  name: string
  location: string
  startDate: string
  endDate: string
  cover: string
  status: TripStatus
  currency: string
  currencyCode: string
  /** Overall spending target, surfaced for the dashboard meter; null = none. */
  budget?: number | null
  updatedAt: string
  people: Person[]
  /** Sum of all expenses. */
  total: number
  /** Number of expenses. */
  entries: number
  /** The caller's member row id. */
  myMemberId: string | null
  /** The caller's net balance (positive = they are owed). */
  myBalance: number
  /** Every member's net balance by member id, for the dashboard's settle-up
      plan. Absent from older APIs and from summaries cached offline before it. */
  balances?: Record<string, number>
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

/** The cover a new trip gets by default: the next one in rotation. */
export function nextCover(tripCount: number): string {
  return COVER_GRADIENTS[tripCount % COVER_GRADIENTS.length]
}

/** The trip member linked to the given account, or null (not yet claimed). */
export function memberIdForUser(
  data: Pick<TripData, 'people'>,
  userId: string,
): string | null {
  return data.people.find((p) => p.userId === userId)?.id ?? null
}

/**
 * Sensible defaults for the custom-payment form: the payer is the signed-in
 * user's member (else the first person), the payee their suggested creditor
 * from the settle-up plan (else the first other person).
 */
export function defaultCustomPayment(
  data: TripData,
  userId: string,
  transfers: Transfer[],
): { from: string; to: string } {
  const from = memberIdForUser(data, userId) ?? data.people[0]?.id ?? ''
  const suggested = transfers.find((t) => t.from === from)
  const to = suggested?.to ?? data.people.find((p) => p.id !== from)?.id ?? ''
  return { from, to }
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


/** Nights between two ISO dates; 0 for a day trip or a range that runs backwards. */
export function tripLength(startISO: string, endISO: string): number {
  const s = Date.parse(startISO + 'T00:00:00Z')
  const e = Date.parse(endISO + 'T00:00:00Z')
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0
  return Math.round((e - s) / 86_400_000)
}

/** A trip's length for display: "Day trip", "1 night", "4 nights". */
export function formatTripLength(startISO: string, endISO: string): string {
  const n = tripLength(startISO, endISO)
  if (n === 0) return 'Day trip'
  return `${n} ${n === 1 ? 'night' : 'nights'}`
}
