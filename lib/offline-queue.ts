import { ApiError, type NewExpense } from '@/lib/api'
import type { Expense } from '@/lib/expense-data'

/** Ids of expenses added offline start with this until the server assigns one. */
export const PENDING_PREFIX = 'pending-'

export function isPendingId(id: string): boolean {
  return id.startsWith(PENDING_PREFIX)
}

/** An expense added while offline, waiting to be sent. */
export type QueuedAdd = {
  /** The id the local row carries until it syncs. */
  tempId: string
  tripId: string
  body: NewExpense
  queuedAt: string
  /** Set when the server refused it; it stays queued until retried or discarded. */
  error?: string
}

export type FlushResult = {
  /** Still queued: refused ones (with `error`) and anything after going offline. */
  remaining: QueuedAdd[]
  synced: { item: QueuedAdd; created: Expense }[]
  /** True if the connection dropped part-way; the rest wait for the next flush. */
  wentOffline: boolean
}

/** A network failure, as opposed to the server answering with an error. */
export function isOfflineError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 0
}

/**
 * Sends queued adds in the order they were made. A refusal (validation,
 * permissions) marks that one and moves on; a network failure stops, keeping
 * it and everything after it for later.
 */
export async function flushQueue(
  queue: QueuedAdd[],
  send: (item: QueuedAdd) => Promise<Expense>,
): Promise<FlushResult> {
  const remaining: QueuedAdd[] = []
  const synced: FlushResult['synced'] = []
  for (const [i, item] of queue.entries()) {
    try {
      const created = await send(item)
      synced.push({ item, created })
    } catch (err) {
      if (isOfflineError(err)) {
        // Unsent, not refused: drop any stale error from an earlier try.
        remaining.push(withoutError(item), ...queue.slice(i + 1))
        return { remaining, synced, wentOffline: true }
      }
      remaining.push({ ...item, error: err instanceof Error ? err.message : 'Not saved' })
    }
  }
  return { remaining, synced, wentOffline: false }
}

/** The item with any earlier refusal cleared, ready to send again. */
export function withoutError(item: QueuedAdd): QueuedAdd {
  if (item.error === undefined) return item
  const copy = { ...item }
  delete copy.error
  return copy
}

/** The local row shown for a queued add. */
export function pendingExpense(item: QueuedAdd): Expense {
  return { ...item.body, id: item.tempId }
}

/** A trip's expenses with its queued adds appended (ones already present are left alone). */
export function withPending<T extends { id: string; expenses: Expense[] }>(
  trip: T,
  queue: QueuedAdd[],
): T {
  const mine = queue.filter((q) => q.tripId === trip.id)
  if (mine.length === 0) return trip
  const have = new Set(trip.expenses.map((e) => e.id))
  const extra = mine.filter((q) => !have.has(q.tempId)).map(pendingExpense)
  return extra.length === 0 ? trip : { ...trip, expenses: [...trip.expenses, ...extra] }
}
