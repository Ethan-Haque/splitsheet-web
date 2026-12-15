'use client'

import { useSyncExternalStore } from 'react'
import { isApiReachable, type AuthUser } from '@/lib/api'
import { kvClear, kvGet, kvSet } from '@/lib/idb'
import type { QueuedAdd } from '@/lib/offline-queue'
import type { Trip, TripSummary } from '@/lib/trips-data'

/**
 * What the app keeps so it still opens without a connection: the signed-in
 * user, the dashboard, the last copy of each opened trip, and expenses added
 * offline that haven't been sent yet.
 */

const QUEUE_KEY = 'queue'
const SUMMARIES_KEY = 'summaries'
const tripKey = (id: string) => `trip:${id}`
/** The user is in localStorage, not IndexedDB, so auth can read it synchronously-ish and early. */
const USER_KEY = 'splitsheet:user'

// ---- connection state -------------------------------------------------------

const CONNECTION_EVENTS = ['online', 'offline', 'api:reachable', 'api:unreachable'] as const

const onlineListeners = new Set<() => void>()
function subscribeOnline(listener: () => void) {
  onlineListeners.add(listener)
  if (onlineListeners.size === 1) {
    for (const e of CONNECTION_EVENTS) window.addEventListener(e, emitOnline)
  }
  return () => {
    onlineListeners.delete(listener)
    if (onlineListeners.size === 0) {
      for (const e of CONNECTION_EVENTS) window.removeEventListener(e, emitOnline)
    }
  }
}
function emitOnline() {
  for (const l of onlineListeners) l()
}

/**
 * Online as far as the app can tell: the browser says so and the API last
 * answered. Reachability lives in the api client, so failures from before
 * anything subscribed still count.
 */
export function isOnline(): boolean {
  return navigator.onLine && isApiReachable()
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, isOnline, () => true)
}

// ---- queue -----------------------------------------------------------------

let queue: QueuedAdd[] = []
let queueLoaded: Promise<void> | null = null
const queueListeners = new Set<() => void>()

function emitQueue() {
  for (const l of queueListeners) l()
}

/** Reads the persisted queue once; later calls share the first read. */
export function loadQueue(): Promise<QueuedAdd[]> {
  queueLoaded ??= kvGet<QueuedAdd[]>(QUEUE_KEY).then((stored) => {
    // Anything queued in this tab before the read finished goes after what was stored.
    queue = [...(stored ?? []), ...queue]
    emitQueue()
  })
  return queueLoaded.then(() => queue)
}

export function getQueue(): QueuedAdd[] {
  return queue
}

export function setQueue(next: QueuedAdd[]): void {
  queue = next
  emitQueue()
  void kvSet(QUEUE_KEY, next)
}

export function enqueue(item: QueuedAdd): void {
  setQueue([...queue, item])
}

export function usePendingAdds(): QueuedAdd[] {
  return useSyncExternalStore(
    (l) => {
      queueListeners.add(l)
      return () => queueListeners.delete(l)
    },
    () => queue,
    () => EMPTY,
  )
}
const EMPTY: QueuedAdd[] = []

// ---- caches ----------------------------------------------------------------

export function cacheTrip(trip: Trip): void {
  void kvSet(tripKey(trip.id), trip)
}

export function cachedTrip(tripId: string): Promise<Trip | undefined> {
  return kvGet<Trip>(tripKey(tripId))
}

export function cacheSummaries(summaries: TripSummary[]): void {
  void kvSet(SUMMARIES_KEY, summaries)
}

export function cachedSummaries(): Promise<TripSummary[] | undefined> {
  return kvGet<TripSummary[]>(SUMMARIES_KEY)
}

export function cacheUser(user: AuthUser): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    // Storage blocked: offline launches just show sign-in.
  }
}

export function cachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

/** Forgets who was signed in (an expired session), keeping unsent adds for after sign-in. */
export function forgetUser(): void {
  try {
    localStorage.removeItem(USER_KEY)
  } catch {
    // nothing to clear
  }
}

/** Forgets everything kept for offline use, including unsent adds. */
export async function clearOfflineData(): Promise<void> {
  try {
    localStorage.removeItem(USER_KEY)
  } catch {
    // nothing to clear
  }
  queue = []
  emitQueue()
  await kvClear()
}
