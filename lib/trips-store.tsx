'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Category, DirectCharge, Expense, Person } from '@/lib/expense-data'
import { nextCover, type Trip, type TripSummary } from '@/lib/trips-data'
import type { ServerEvent } from '@/lib/realtime-events'
import {
  api,
  ApiError,
  errorMessage,
  type ChargePatch,
  type ExpensePatch,
  type NewCharge,
  type NewExpense,
  type GrantableRole,
  type NewMember,
  type NewSettlement,
  type SettlementPatch,
  type TripPatch,
} from '@/lib/api'
import {
  PENDING_PREFIX,
  flushQueue,
  isOfflineError,
  pendingExpense,
  withPending,
  withoutError,
  type QueuedAdd,
} from '@/lib/offline-queue'
import {
  cacheSummaries,
  cacheTrip,
  cachedSummaries,
  cachedTrip,
  enqueue,
  getQueue,
  loadQueue,
  setQueue,
} from '@/lib/offline-store'

/** Trailing delay before a rename is PATCHed (the input fires per keystroke). */
const RENAME_DEBOUNCE_MS = 500

/** How often a visible tab re-fetches to pick up other members' edits. */
const REFRESH_INTERVAL_MS = 30_000
/** How often expenses added offline are retried. */
const SYNC_INTERVAL_MS = 5_000
/** Focus/visibility refreshes are skipped this soon after the previous one. */
const MIN_REFRESH_GAP_MS = 5_000

export type NewTripInput = {
  name: string
  location?: string
  startDate?: string
  endDate?: string
  currencyCode?: string
  /** Overall spending target in the trip currency. */
  budget?: number | null
  /** Optional per-category caps. */
  categoryBudgets?: Partial<Record<Category, number>>
  /** Friends to add as account-linked members. */
  memberUserIds?: string[]
  /** Companions without accounts, added by name. */
  ghostMembers?: { name: string }[]
  /** One of COVER_GRADIENTS; defaults to the next in rotation. */
  cover?: string
}

/** Request bodies for creates: the client-generated id stays behind. */
function expenseBody(e: Expense): NewExpense {
  const { date, description, category, paidBy, amount, participants, splitMode, splits, receiptUrl } =
    e
  return {
    date,
    description,
    category,
    paidBy,
    amount,
    participants,
    splitMode,
    splits,
    receiptUrl,
    items: e.items ?? null,
    original: e.original ?? null,
  }
}

function chargeBody(c: DirectCharge): NewCharge {
  const { from, to, description, amount } = c
  return { from, to, description, amount }
}

export type OpenTripStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'

/** Replace-by-id preserving position; unseen items append. Idempotent. */
function upsertById<T extends { id: string }>(list: T[], incoming: T[]): T[] {
  const existing = new Set(list.map((item) => item.id))
  const byId = new Map(incoming.map((item) => [item.id, item]))
  return [
    ...list.map((item) => byId.get(item.id) ?? item),
    ...incoming.filter((item) => !existing.has(item.id)),
  ]
}

type TripsContextValue = {
  /** Slim dashboard rows; full data lives only on the open trip. */
  summaries: TripSummary[]
  /** False until the first summaries fetch has resolved. */
  summariesLoaded: boolean
  /** Message from a failed initial load; retry with reloadTrips. */
  loadError: string | null
  /** Re-fetches the summaries (used after the legacy-localStorage import). */
  reloadTrips: () => Promise<void>

  /** Full data for the trip route currently mounted, when status is 'ready'. */
  openTrip: Trip | null
  openTripStatus: OpenTripStatus
  /** Message when openTripStatus is 'error'. */
  openTripError: string | null
  /** Called by the trip route: mount with its id, unmount with null. */
  setOpenTripId: (tripId: string | null) => void
  /** Retries loading the open trip after an error. */
  reloadOpenTrip: () => void

  /** Creates a trip (with any initial members) and returns it, members included. */
  createTrip: (input: NewTripInput) => Promise<Trip>
  renameTrip: (tripId: string, name: string) => void
  /** PATCHes trip metadata (location, dates, status, cover, …). */
  updateTrip: (tripId: string, patch: TripPatch) => Promise<void>
  /** Owner-only on the server; removes the trip locally on success. */
  deleteTrip: (tripId: string) => Promise<void>
  updateExpense: (tripId: string, expenseId: string, patch: ExpensePatch) => Promise<void>
  addMember: (tripId: string, member: NewMember) => Promise<Person>
  removeMember: (tripId: string, memberId: string) => Promise<void>
  setMemberRole: (tripId: string, memberId: string, role: GrantableRole) => Promise<void>
  /** Undoes one history entry; owner only. */
  revertChange: (tripId: string, activityId: string) => Promise<void>
  /** Puts the sheet back as it was right after (or just before) a history entry. */
  restoreTo: (tripId: string, activityId: string, position?: 'after' | 'before') => Promise<void>
  /** Redeems an invite code and returns the joined trip's id. */
  joinTripByCode: (code: string) => Promise<string>
  addExpense: (tripId: string, expense: Expense) => Promise<void>
  addExpenses: (tripId: string, expenses: Expense[]) => Promise<void>
  deleteExpense: (tripId: string, expenseId: string) => Promise<void>
  addCharge: (tripId: string, charge: DirectCharge) => Promise<void>
  updateCharge: (tripId: string, chargeId: string, patch: ChargePatch) => Promise<void>
  deleteCharge: (tripId: string, chargeId: string) => Promise<void>
  addSettlement: (tripId: string, settlement: NewSettlement) => Promise<void>
  updateSettlement: (
    tripId: string,
    settlementId: string,
    patch: SettlementPatch,
  ) => Promise<void>
  deleteSettlement: (tripId: string, settlementId: string) => Promise<void>
  confirmSettlement: (tripId: string, settlementId: string) => Promise<void>
  disputeSettlement: (tripId: string, settlementId: string) => Promise<void>
  /**
   * Applies a realtime event from another client. All applications are
   * idempotent (upsert/filter by id), so replays and races with this
   * client's own REST responses are harmless. `currentUserId` lets a
   * member-removal event evict the current user from the trip.
   */
  applyServerEvent: (event: ServerEvent, currentUserId: string) => void
  /** Sends an expense the server refused once more (after a role change, say). */
  retryPending: (tempId: string) => void
  /** Drops an expense added offline that hasn't been saved. */
  discardPending: (tempId: string) => void
}

const TripsContext = createContext<TripsContextValue | null>(null)

export function TripsProvider({ children }: { children: React.ReactNode }) {
  const [summaries, setSummariesState] = useState<TripSummary[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [openTrip, setOpenTripRaw] = useState<Trip | null>(null)
  const [openTripStatus, setOpenTripStatus] = useState<OpenTripStatus>('idle')
  const [openTripError, setOpenTripError] = useState<string | null>(null)

  const renameTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  // Bumped on every local mutation so an in-flight background fetch that
  // started before the mutation can't overwrite it with stale data. One
  // shared epoch guards both scopes: a trip mutation also staleness-poisons
  // an in-flight summaries fetch (its totals changed too).
  const mutationEpoch = useRef(0)
  const refreshing = useRef(false)
  const lastRefreshAt = useRef(0)
  // Set by mutations; the summaries re-fetch on the next dashboard visit.
  const summariesStale = useRef(false)
  const openTripId = useRef<string | null>(null)
  // Mirror of openTrip for polling without re-subscribing the interval.
  const openTripRef = useRef<Trip | null>(null)
  useEffect(() => {
    openTripRef.current = openTrip
  }, [openTrip])

  /** Local mutation write: bumps the epoch and marks summaries stale. */
  const patchTrip = useCallback((tripId: string, update: (trip: Trip) => Trip) => {
    mutationEpoch.current++
    summariesStale.current = true
    setOpenTripRaw((prev) => (prev && prev.id === tripId ? update(prev) : prev))
  }, [])

  const loadSummaries = useCallback(async (opts: { silent?: boolean } = {}) => {
    const epoch = mutationEpoch.current
    try {
      const data = await api.listTripSummaries()
      lastRefreshAt.current = Date.now()
      cacheSummaries(data)
      if (mutationEpoch.current === epoch) {
        setSummariesState(data)
        summariesStale.current = false
        setLoadError(null)
      }
    } catch (err) {
      // Background failures keep showing what we have.
      if (!opts.silent) {
        setLoadError(errorMessage(err))
        throw err
      }
    }
  }, [])

  /**
   * Stable across renders on purpose. The realtime store hangs its EventSource
   * effect off this, so an inline `() => loadSummaries()` in the context value
   * below would give it a new identity on every trip mutation — reconnecting
   * the stream on every keystroke of a rename, and dropping events in each gap.
   */
  const reloadTrips = useCallback(() => loadSummaries(), [loadSummaries])

  /**
   * Fetches (or with `since`, polls) the open trip. Ignores the response if
   * the user navigated away or mutated locally while it was in flight.
   */
  const loadOpenTrip = useCallback(async (tripId: string, since?: string) => {
    const epoch = mutationEpoch.current
    try {
      const data = await api.getTrip(tripId, since)
      lastRefreshAt.current = Date.now()
      if (openTripId.current !== tripId) return
      if ('unchanged' in data && data.unchanged) return
      cacheTrip(data as Trip)
      // Expenses added offline stay on screen until they're sent.
      const queue = await loadQueue()
      if (openTripId.current !== tripId) return
      if (mutationEpoch.current === epoch) {
        setOpenTripRaw(withPending(data as Trip, queue))
        setOpenTripStatus('ready')
        setOpenTripError(null)
      }
    } catch (err) {
      if (openTripId.current !== tripId) return
      if (since) return // background poll: stale data beats a blank screen
      if (isOfflineError(err)) {
        // No connection: show the copy from the last visit, if there is one.
        const [cached, queue] = await Promise.all([cachedTrip(tripId), loadQueue()])
        if (openTripId.current !== tripId) return
        if (cached) {
          setOpenTripRaw(withPending(cached, queue))
          setOpenTripStatus('ready')
          setOpenTripError(null)
          return
        }
      }
      if (err instanceof ApiError && err.status === 404) {
        setOpenTripStatus('notFound')
      } else {
        setOpenTripError(errorMessage(err))
        setOpenTripStatus('error')
      }
    }
  }, [])

  const setOpenTripId = useCallback(
    (tripId: string | null) => {
      if (openTripId.current === tripId) return
      openTripId.current = tripId
      if (tripId === null) {
        setOpenTripRaw(null)
        setOpenTripStatus('idle')
        // Back on the dashboard: fold in whatever the mutations changed.
        if (summariesStale.current) void loadSummaries({ silent: true })
        return
      }
      const current = openTripRef.current
      if (current && current.id === tripId) {
        // Seeded by createTrip/joinTripByCode — render immediately. Set the
        // state too: the ref only catches up after a render, so a remount
        // straight after an unmount (StrictMode's mount-unmount-mount, in dev)
        // finds the seed here while the state has already been cleared.
        setOpenTripRaw(current)
        setOpenTripStatus('ready')
        return
      }
      setOpenTripRaw(null)
      setOpenTripStatus('loading')
      void loadOpenTrip(tripId)
    },
    [loadOpenTrip, loadSummaries],
  )

  const reloadOpenTrip = useCallback(() => {
    const tripId = openTripId.current
    if (!tripId) return
    setOpenTripStatus('loading')
    void loadOpenTrip(tripId)
  }, [loadOpenTrip])

  /** Background re-fetch of whichever scope is active. */
  const silentRefresh = useCallback(async () => {
    if (document.hidden || refreshing.current) return
    if (Date.now() - lastRefreshAt.current < MIN_REFRESH_GAP_MS) return
    if (renameTimers.current.size > 0) return // a rename PATCH is still pending
    refreshing.current = true
    try {
      const tripId = openTripId.current
      if (tripId) {
        const current = openTripRef.current
        await loadOpenTrip(
          tripId,
          current && current.id === tripId ? current.updatedAt : undefined,
        )
      } else {
        await loadSummaries({ silent: true })
      }
    } finally {
      refreshing.current = false
    }
  }, [loadOpenTrip, loadSummaries])

  useEffect(() => {
    const refresh = () => void silentRefresh()
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [silentRefresh])

  // Initial load: a failure sets loadError so the gate UI can offer a retry.
  useEffect(() => {
    let cancelled = false
    api
      .listTripSummaries()
      .then((data) => {
        if (cancelled) return
        lastRefreshAt.current = Date.now()
        cacheSummaries(data)
        setSummariesState(data)
        summariesStale.current = false
        setLoadError(null)
      })
      .catch(async (err) => {
        // Offline: the dashboard from last time beats an error screen.
        const cached = isOfflineError(err) ? await cachedSummaries() : undefined
        if (cancelled) return
        if (cached) {
          setSummariesState(cached)
          summariesStale.current = true
          return
        }
        setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Realtime events mutate the open trip in place; the dashboard summaries
  // are server-derived, so they are refetched rather than patched.
  const dropTrip = useCallback((tripId: string) => {
    mutationEpoch.current++
    setSummariesState((prev) => (prev ? prev.filter((t) => t.id !== tripId) : prev))
    if (openTripId.current !== tripId) return
    // Clearing the trip alone would leave the route rendering its loading
    // state forever; notFound is what the trip screen shows a stranded
    // viewer ("deleted, or you were removed"), with a way back.
    setOpenTripStatus('notFound')
    setOpenTripRaw(null)
  }, [])

  const applyServerEvent = useCallback(
    (event: ServerEvent, currentUserId: string) => {
      switch (event.type) {
        case 'expense:upsert':
          patchTrip(event.tripId, (t) => ({
            ...t,
            expenses: upsertById(t.expenses, event.expenses),
          }))
          break
        case 'expense:delete':
          patchTrip(event.tripId, (t) => ({
            ...t,
            expenses: t.expenses.filter((e) => e.id !== event.expenseId),
          }))
          break
        case 'charge:upsert':
          patchTrip(event.tripId, (t) => ({
            ...t,
            charges: upsertById(t.charges, [event.charge]),
          }))
          break
        case 'charge:delete':
          patchTrip(event.tripId, (t) => ({
            ...t,
            charges: t.charges.filter((c) => c.id !== event.chargeId),
          }))
          break
        case 'settlement:upsert':
          patchTrip(event.tripId, (t) => ({
            ...t,
            settlements: upsertById(t.settlements, [event.settlement]),
          }))
          break
        case 'settlement:delete':
          patchTrip(event.tripId, (t) => ({
            ...t,
            settlements: t.settlements.filter((s) => s.id !== event.settlementId),
          }))
          break
        case 'member:upsert':
          patchTrip(event.tripId, (t) => ({
            ...t,
            people: upsertById(t.people, [event.person]),
          }))
          break
        case 'member:delete':
          if (event.userId === currentUserId) {
            // We were removed; the trip disappears for us entirely.
            dropTrip(event.tripId)
          } else {
            patchTrip(event.tripId, (t) => ({
              ...t,
              people: t.people.filter((p) => p.id !== event.memberId),
            }))
          }
          break
        case 'trip:snapshot':
          // Refresh the open trip if it is this one. New membership arrives
          // this way too, so the summaries list is reloaded regardless.
          mutationEpoch.current++
          setOpenTripRaw((prev) =>
            prev && prev.id === event.tripId ? event.trip : prev,
          )
          summariesStale.current = true
          void loadSummaries({ silent: true })
          break
        case 'trip:delete':
          dropTrip(event.tripId)
          break
        case 'hello':
        case 'presence':
          break // handled by the realtime store, not trip data
      }
    },
    [patchTrip, dropTrip, loadSummaries],
  )

  /**
   * Sends expenses added offline, oldest first, swapping each pending row for
   * the saved one. Refused ones stay, marked, until retried or discarded.
   */
  const syncing = useRef(false)
  const syncQueue = useCallback(async () => {
    if (syncing.current || !navigator.onLine) return
    // Claimed before the first await, so overlapping triggers can't both send.
    syncing.current = true
    try {
      const toSend = (await loadQueue()).filter((q) => !q.error)
      if (toSend.length === 0) return
      const result = await flushQueue(toSend, (q) => api.addExpense(q.tripId, q.body))
      const syncedIds = new Set(result.synced.map((s) => s.item.tempId))
      const updated = new Map(result.remaining.map((q) => [q.tempId, q]))
      // Re-read: more may have been queued while this flush was sending.
      setQueue(
        getQueue()
          .filter((q) => !syncedIds.has(q.tempId))
          .map((q) => updated.get(q.tempId) ?? q),
      )
      for (const { item, created } of result.synced) {
        // A refetch may already have brought the saved row in beside the
        // pending one; keep exactly one.
        patchTrip(item.tripId, (t) => ({
          ...t,
          expenses: t.expenses
            .filter((e) => e.id !== created.id)
            .map((e) => (e.id === item.tempId ? created : e)),
        }))
      }
      // Pick up the server's view (totals, others' edits) now that ours landed.
      const open = openTripId.current
      if (open && result.synced.some((s) => s.item.tripId === open)) void loadOpenTrip(open)
    } finally {
      syncing.current = false
    }
  }, [patchTrip, loadOpenTrip])

  useEffect(() => {
    const sync = () => void syncQueue()
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('api:reachable', sync)
    // Cheap when nothing is queued; with something queued it doubles as the
    // reconnect check when the browser never reports going offline.
    const timer = setInterval(sync, SYNC_INTERVAL_MS)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('api:reachable', sync)
      clearInterval(timer)
    }
  }, [syncQueue])

  const retryPending = useCallback(
    (tempId: string) => {
      setQueue(
        getQueue().map((q) => (q.tempId === tempId ? withoutError(q) : q)),
      )
      void syncQueue()
    },
    [syncQueue],
  )

  const discardPending = useCallback(
    (tempId: string) => {
      const item = getQueue().find((q) => q.tempId === tempId)
      setQueue(getQueue().filter((q) => q.tempId !== tempId))
      if (item) {
        patchTrip(item.tripId, (t) => ({
          ...t,
          expenses: t.expenses.filter((e) => e.id !== tempId),
        }))
      }
    },
    [patchTrip],
  )

  const value = useMemo<TripsContextValue>(
    () => ({
      summaries: summaries ?? [],
      summariesLoaded: summaries !== null,
      loadError,
      reloadTrips,
      openTrip,
      openTripStatus,
      openTripError,
      setOpenTripId,
      reloadOpenTrip,
      applyServerEvent,
      retryPending,
      discardPending,
      createTrip: async (input) => {
        const today = new Date().toISOString().slice(0, 10)
        const trip = await api.createTrip({
          startDate: today,
          endDate: today,
          ...input,
          // Trips starting today or earlier are already underway; "settled"
          // stays a manual choice in trip settings.
          status: (input.startDate ?? today) > today ? 'upcoming' : 'active',
          cover: input.cover ?? nextCover(summaries?.length ?? 0),
        })
        mutationEpoch.current++
        summariesStale.current = true
        // Seed the open-trip slot so navigating to the new trip is instant.
        setOpenTripRaw(trip)
        return trip
      },
      joinTripByCode: async (code) => {
        const trip = await api.acceptInvite(code.trim())
        mutationEpoch.current++
        summariesStale.current = true
        setOpenTripRaw(trip)
        return trip.id
      },
      addMember: async (tripId, member) => {
        const created = await api.addMember(tripId, member)
        patchTrip(tripId, (t) => ({ ...t, people: [...t.people, created] }))
        return created
      },
      removeMember: async (tripId, memberId) => {
        await api.removeMember(tripId, memberId)
        patchTrip(tripId, (t) => ({
          ...t,
          people: t.people.filter((p) => p.id !== memberId),
        }))
      },
      setMemberRole: async (tripId, memberId, role) => {
        const updated = await api.setMemberRole(tripId, memberId, role)
        patchTrip(tripId, (t) => ({
          ...t,
          people: t.people.map((p) => (p.id === memberId ? updated : p)),
        }))
      },
      // Both answer with the whole trip, since a restore can touch any row.
      // Other members get the same trip as a realtime snapshot.
      revertChange: async (tripId, activityId) => {
        const trip = await api.revertChange(tripId, activityId)
        summariesStale.current = true
        patchTrip(tripId, () => trip)
      },
      restoreTo: async (tripId, activityId, position) => {
        const trip = await api.restoreTo(tripId, activityId, position)
        summariesStale.current = true
        patchTrip(tripId, () => trip)
      },
      renameTrip: (tripId, name) => {
        // The name updates locally per keystroke; the PATCH trails behind.
        patchTrip(tripId, (t) => ({ ...t, name }))
        const timers = renameTimers.current
        clearTimeout(timers.get(tripId))
        timers.set(
          tripId,
          setTimeout(() => {
            timers.delete(tripId)
            const trimmed = name.trim()
            if (!trimmed) return // the server rejects empty names
            api.updateTrip(tripId, { name: trimmed }).catch((err) => {
              console.error('Failed to save trip name', err)
            })
          }, RENAME_DEBOUNCE_MS),
        )
      },
      updateTrip: async (tripId, patch) => {
        const updated = await api.updateTrip(tripId, patch)
        patchTrip(tripId, () => updated)
      },
      deleteTrip: async (tripId) => {
        await api.deleteTrip(tripId)
        mutationEpoch.current++
        setSummariesState((prev) =>
          prev ? prev.filter((t) => t.id !== tripId) : prev,
        )
        setOpenTripRaw((prev) => (prev && prev.id === tripId ? null : prev))
      },
      addExpense: async (tripId, expense) => {
        const body = expenseBody(expense)
        const queueIt = () => {
          const item: QueuedAdd = {
            tempId: `${PENDING_PREFIX}${crypto.randomUUID()}`,
            tripId,
            body,
            queuedAt: new Date().toISOString(),
          }
          enqueue(item)
          patchTrip(tripId, (t) => ({ ...t, expenses: [...t.expenses, pendingExpense(item)] }))
        }
        if (!navigator.onLine) return queueIt()
        let created: Expense
        try {
          created = await api.addExpense(tripId, body)
        } catch (err) {
          // The browser thought it was online but the request never landed.
          if (isOfflineError(err)) return queueIt()
          throw err
        }
        patchTrip(tripId, (t) => ({ ...t, expenses: [...t.expenses, created] }))
      },
      updateExpense: async (tripId, expenseId, patch) => {
        const updated = await api.updateExpense(tripId, expenseId, patch)
        patchTrip(tripId, (t) => ({
          ...t,
          expenses: t.expenses.map((e) => (e.id === expenseId ? updated : e)),
        }))
      },
      addExpenses: async (tripId, expenses) => {
        if (expenses.length === 0) return
        const created = await api.addExpenses(tripId, expenses.map(expenseBody))
        patchTrip(tripId, (t) => ({ ...t, expenses: [...t.expenses, ...created] }))
      },
      deleteExpense: async (tripId, expenseId) => {
        await api.deleteExpense(tripId, expenseId)
        patchTrip(tripId, (t) => ({
          ...t,
          expenses: t.expenses.filter((e) => e.id !== expenseId),
        }))
      },
      addCharge: async (tripId, charge) => {
        const created = await api.addCharge(tripId, chargeBody(charge))
        patchTrip(tripId, (t) => ({ ...t, charges: [...t.charges, created] }))
      },
      updateCharge: async (tripId, chargeId, patch) => {
        const updated = await api.updateCharge(tripId, chargeId, patch)
        patchTrip(tripId, (t) => ({
          ...t,
          charges: t.charges.map((c) => (c.id === chargeId ? updated : c)),
        }))
      },
      deleteCharge: async (tripId, chargeId) => {
        await api.deleteCharge(tripId, chargeId)
        patchTrip(tripId, (t) => ({
          ...t,
          charges: t.charges.filter((c) => c.id !== chargeId),
        }))
      },
      addSettlement: async (tripId, settlement) => {
        const created = await api.addSettlement(tripId, settlement)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: [...t.settlements, created],
        }))
      },
      updateSettlement: async (tripId, settlementId, patch) => {
        const updated = await api.updateSettlement(tripId, settlementId, patch)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: t.settlements.map((s) => (s.id === settlementId ? updated : s)),
        }))
      },
      deleteSettlement: async (tripId, settlementId) => {
        await api.deleteSettlement(tripId, settlementId)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: t.settlements.filter((s) => s.id !== settlementId),
        }))
      },
      confirmSettlement: async (tripId, settlementId) => {
        const updated = await api.confirmSettlement(tripId, settlementId)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: t.settlements.map((s) => (s.id === settlementId ? updated : s)),
        }))
      },
      disputeSettlement: async (tripId, settlementId) => {
        const updated = await api.disputeSettlement(tripId, settlementId)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: t.settlements.map((s) => (s.id === settlementId ? updated : s)),
        }))
      },
    }),
    [
      summaries,
      loadError,
      openTrip,
      openTripStatus,
      openTripError,
      setOpenTripId,
      reloadOpenTrip,
      reloadTrips,
      patchTrip,
      applyServerEvent,
      retryPending,
      discardPending,
    ],
  )

  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
}

export function useTrips(): TripsContextValue {
  const ctx = useContext(TripsContext)
  if (!ctx) throw new Error('useTrips must be used within a TripsProvider')
  return ctx
}

/** The trips-store actions scoped to a single trip. */
export function useTrip(tripId: string) {
  const {
    renameTrip,
    updateTrip,
    deleteTrip,
    addMember,
    removeMember,
    setMemberRole,
    revertChange,
    restoreTo,
    addExpense,
    addExpenses,
    updateExpense,
    deleteExpense,
    addCharge,
    updateCharge,
    deleteCharge,
    addSettlement,
    updateSettlement,
    deleteSettlement,
    confirmSettlement,
    disputeSettlement,
  } = useTrips()
  return useMemo(
    () => ({
      rename: (name: string) => renameTrip(tripId, name),
      update: (patch: TripPatch) => updateTrip(tripId, patch),
      deleteTrip: () => deleteTrip(tripId),
      addMember: (member: NewMember) => addMember(tripId, member),
      removeMember: (memberId: string) => removeMember(tripId, memberId),
      setMemberRole: (memberId: string, role: GrantableRole) =>
        setMemberRole(tripId, memberId, role),
      revertChange: (activityId: string) => revertChange(tripId, activityId),
      restoreTo: (activityId: string, position?: 'after' | 'before') =>
        restoreTo(tripId, activityId, position),
      addExpense: (expense: Expense) => addExpense(tripId, expense),
      addExpenses: (expenses: Expense[]) => addExpenses(tripId, expenses),
      updateExpense: (expenseId: string, patch: ExpensePatch) =>
        updateExpense(tripId, expenseId, patch),
      deleteExpense: (expenseId: string) => deleteExpense(tripId, expenseId),
      addCharge: (charge: DirectCharge) => addCharge(tripId, charge),
      updateCharge: (chargeId: string, patch: ChargePatch) =>
        updateCharge(tripId, chargeId, patch),
      deleteCharge: (chargeId: string) => deleteCharge(tripId, chargeId),
      addSettlement: (settlement: NewSettlement) => addSettlement(tripId, settlement),
      updateSettlement: (settlementId: string, patch: SettlementPatch) =>
        updateSettlement(tripId, settlementId, patch),
      deleteSettlement: (settlementId: string) =>
        deleteSettlement(tripId, settlementId),
      confirmSettlement: (settlementId: string) =>
        confirmSettlement(tripId, settlementId),
      disputeSettlement: (settlementId: string) =>
        disputeSettlement(tripId, settlementId),
    }),
    [
      tripId,
      renameTrip,
      updateTrip,
      deleteTrip,
      addMember,
      removeMember,
      setMemberRole,
      revertChange,
      restoreTo,
      addExpense,
      addExpenses,
      updateExpense,
      deleteExpense,
      addCharge,
      updateCharge,
      deleteCharge,
      addSettlement,
      updateSettlement,
      deleteSettlement,
      confirmSettlement,
      disputeSettlement,
    ],
  )
}
