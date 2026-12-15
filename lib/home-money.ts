import {
  BALANCE_EPSILON,
  computeSettlements,
  round2,
  type ChartColor,
} from '@/lib/expense-data'
import type { TripSummary } from '@/lib/trips-data'

/** The caller's position in one currency, summed over their trips in it. */
export type CurrencyTotals = {
  currencyCode: string
  /** What others owe the caller, ≥ 0. */
  owed: number
  /** What the caller owes others, ≥ 0. */
  owe: number
  /** owed − owe. */
  net: number
}

/**
 * The caller's balances grouped by currency, largest position first. Amounts
 * in different currencies are never added together. Trips where the caller is
 * square still contribute a row for their currency, so an all-settled account
 * reads as "$0.00" instead of showing nothing.
 */
export function totalsByCurrency(summaries: TripSummary[]): CurrencyTotals[] {
  const byCode = new Map<string, CurrencyTotals>()
  for (const trip of summaries) {
    const row = byCode.get(trip.currencyCode) ?? {
      currencyCode: trip.currencyCode,
      owed: 0,
      owe: 0,
      net: 0,
    }
    if (trip.myBalance > 0) row.owed += trip.myBalance
    else row.owe -= trip.myBalance
    byCode.set(trip.currencyCode, row)
  }
  return [...byCode.values()]
    .map((r) => ({
      ...r,
      owed: round2(r.owed),
      owe: round2(r.owe),
      net: round2(r.owed - r.owe),
    }))
    .sort(
      (a, b) =>
        Math.abs(b.net) - Math.abs(a.net) ||
        b.owed + b.owe - (a.owed + a.owe) ||
        a.currencyCode.localeCompare(b.currencyCode),
    )
}

/** One trip's part of a settle-up line. */
export type SettleUpTrip = {
  id: string
  name: string
  /** The caller's member id in this trip: their sheet lists these transfers
      with "Mark paid" and the payee's pay details. */
  myMemberId: string
  amount: number
}

/** A person the caller should pay, or collect from, in one currency. */
export type SettleUp = {
  /** Stable React key: the counterparty, currency and direction. */
  key: string
  /** 'pay': the caller owes them. 'collect': they owe the caller. */
  direction: 'pay' | 'collect'
  name: string
  color: ChartColor
  currencyCode: string
  amount: number
  /** Trips that make up the amount, largest first. */
  trips: SettleUpTrip[]
}

/**
 * The transfers involving the caller from each trip's settle-up plan, gathered
 * per person across trips.
 *
 * Each trip's plan is the same `computeSettlements` run the trip page shows, fed
 * the per-member balances that the summary carries. A linked member is the same
 * person in every trip (matched by account id); a ghost member only exists in
 * its own trip, so two ghosts named "Sam" are never merged. Owing and being owed
 * are kept as separate lines rather than netted, because each payment is still
 * recorded in one trip.
 *
 * Trips without `balances` (an older API or a cached offline summary) are
 * skipped.
 */
export function mySettleUps(summaries: TripSummary[]): SettleUp[] {
  const lines = new Map<string, SettleUp>()

  for (const trip of summaries) {
    const me = trip.myMemberId
    if (!me || !trip.balances) continue

    const plan = computeSettlements(
      {
        name: trip.name,
        currency: trip.currency,
        currencyCode: trip.currencyCode,
        people: trip.people,
        expenses: [],
        charges: [],
        settlements: [],
      },
      trip.balances,
    )

    for (const t of plan) {
      if (t.from !== me && t.to !== me) continue
      if (t.amount < BALANCE_EPSILON) continue
      const direction = t.from === me ? 'pay' : 'collect'
      const otherId = direction === 'pay' ? t.to : t.from
      const other = trip.people.find((p) => p.id === otherId)
      if (!other) continue

      const who = other.userId ? `u:${other.userId}` : `m:${trip.id}:${other.id}`
      const key = `${who}|${trip.currencyCode}|${direction}`
      const line = lines.get(key) ?? {
        key,
        direction,
        name: other.name,
        color: other.color,
        currencyCode: trip.currencyCode,
        amount: 0,
        trips: [],
      }
      line.amount = round2(line.amount + t.amount)
      line.trips.push({ id: trip.id, name: trip.name, myMemberId: me, amount: t.amount })
      lines.set(key, line)
    }
  }

  return [...lines.values()]
    .map((l) => ({ ...l, trips: [...l.trips].sort((a, b) => b.amount - a.amount) }))
    .sort(
      (a, b) =>
        (a.direction === b.direction ? 0 : a.direction === 'pay' ? -1 : 1) ||
        b.amount - a.amount ||
        a.name.localeCompare(b.name),
    )
}

/** True when at least one trip carries the per-member balances settle-ups need. */
export function canPlanSettleUps(summaries: TripSummary[]): boolean {
  return summaries.some((t) => t.balances !== undefined && t.myMemberId !== null)
}
