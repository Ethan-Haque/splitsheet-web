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
import type { DirectCharge, Expense, Person, Settlement } from '@/lib/expense-data'
import { COVER_GRADIENTS, type Trip } from '@/lib/trips-data'
import type { ServerEvent } from '@/lib/realtime-events'
import {
  api,
  errorMessage,
  type ExpensePatch,
  type NewCharge,
  type NewExpense,
  type NewMember,
  type NewSettlement,
  type TripPatch,
} from '@/lib/api'

/** Trailing delay before a rename is PATCHed (the input fires per keystroke). */
const RENAME_DEBOUNCE_MS = 500

export type NewTripInput = {
  name: string
  location?: string
  startDate?: string
  endDate?: string
  currencyCode?: string
  /** Friends to add as account-linked members. */
  memberUserIds?: string[]
  /** Companions without accounts, added by name. */
  ghostMembers?: { name: string }[]
}

/** Request bodies for creates: the client-generated id stays behind. */
function expenseBody(e: Expense): NewExpense {
  const { date, description, category, paidBy, amount, participants, splitMode, splits } = e
  return { date, description, category, paidBy, amount, participants, splitMode, splits }
}

function chargeBody(c: DirectCharge): NewCharge {
  const { from, to, description, amount } = c
  return { from, to, description, amount }
}

function settlementBody(s: Settlement): NewSettlement {
  const { from, to, date, note, amount } = s
  return { from, to, date, note, amount }
}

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
  trips: Trip[]
  /** False until the first GET /api/trips has resolved. */
  loaded: boolean
  /** Message from a failed initial load; retry with reloadTrips. */
  loadError: string | null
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
  /** Redeems an invite code and returns the joined trip's id. */
  joinTripByCode: (code: string) => Promise<string>
  addExpense: (tripId: string, expense: Expense) => Promise<void>
  addExpenses: (tripId: string, expenses: Expense[]) => Promise<void>
  deleteExpense: (tripId: string, expenseId: string) => Promise<void>
  addCharge: (tripId: string, charge: DirectCharge) => Promise<void>
  deleteCharge: (tripId: string, chargeId: string) => Promise<void>
  addSettlement: (tripId: string, settlement: Settlement) => Promise<void>
  deleteSettlement: (tripId: string, settlementId: string) => Promise<void>
  /** Re-fetches all trips (used after the legacy-localStorage import). */
  reloadTrips: () => Promise<void>
  /**
   * Applies a realtime event from another client. All applications are
   * idempotent (upsert/filter by id), so replays and races with this
   * client's own REST responses are harmless. `currentUserId` lets a
   * member-removal event evict the current user from the trip.
   */
  applyServerEvent: (event: ServerEvent, currentUserId: string) => void
}

const TripsContext = createContext<TripsContextValue | null>(null)

export function TripsProvider({ children }: { children: React.ReactNode }) {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const renameTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const reloadTrips = useCallback(async () => {
    try {
      setTrips(await api.listTrips())
      setLoadError(null)
    } catch (err) {
      setLoadError(errorMessage(err))
      throw err
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .listTrips()
      .then((loaded) => {
        if (cancelled) return
        setTrips(loaded)
        setLoadError(null)
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const patchTrip = useCallback(
    (tripId: string, update: (trip: Trip) => Trip) => {
      setTrips((prev) =>
        prev ? prev.map((t) => (t.id === tripId ? update(t) : t)) : prev,
      )
    },
    [],
  )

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
            setTrips((prev) => (prev ? prev.filter((t) => t.id !== event.tripId) : prev))
          } else {
            patchTrip(event.tripId, (t) => ({
              ...t,
              people: t.people.filter((p) => p.id !== event.memberId),
            }))
          }
          break
        case 'trip:snapshot':
          // Replaces a known trip, or inserts one this client has never seen
          // (how new membership is delivered — there is no GET /api/trips/:id).
          setTrips((prev) => {
            if (!prev) return prev
            if (prev.some((t) => t.id === event.tripId)) {
              return prev.map((t) => (t.id === event.tripId ? event.trip : t))
            }
            return [event.trip, ...prev]
          })
          break
        case 'trip:delete':
          setTrips((prev) => (prev ? prev.filter((t) => t.id !== event.tripId) : prev))
          break
        case 'hello':
        case 'presence':
          break // handled by the realtime store, not trip data
      }
    },
    [patchTrip],
  )

  const value = useMemo<TripsContextValue>(
    () => ({
      trips: trips ?? [],
      loaded: trips !== null,
      loadError,
      reloadTrips,
      applyServerEvent,
      createTrip: async (input) => {
        const today = new Date().toISOString().slice(0, 10)
        const trip = await api.createTrip({
          startDate: today,
          endDate: today,
          ...input,
          // Trips starting today or earlier are already underway; "settled"
          // stays a manual choice in trip settings.
          status: (input.startDate ?? today) > today ? 'upcoming' : 'active',
          cover: COVER_GRADIENTS[(trips?.length ?? 0) % COVER_GRADIENTS.length],
        })
        setTrips((prev) => [trip, ...(prev ?? [])])
        return trip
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
      joinTripByCode: async (code) => {
        const trip = await api.acceptInvite(code.trim())
        setTrips((prev) => {
          if (!prev) return prev
          if (prev.some((t) => t.id === trip.id)) return prev
          return [trip, ...prev]
        })
        return trip.id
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
        setTrips((prev) =>
          prev ? prev.map((t) => (t.id === tripId ? updated : t)) : prev,
        )
      },
      deleteTrip: async (tripId) => {
        await api.deleteTrip(tripId)
        setTrips((prev) => (prev ? prev.filter((t) => t.id !== tripId) : prev))
      },
      addExpense: async (tripId, expense) => {
        const created = await api.addExpense(tripId, expenseBody(expense))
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
      deleteCharge: async (tripId, chargeId) => {
        await api.deleteCharge(tripId, chargeId)
        patchTrip(tripId, (t) => ({
          ...t,
          charges: t.charges.filter((c) => c.id !== chargeId),
        }))
      },
      addSettlement: async (tripId, settlement) => {
        const created = await api.addSettlement(tripId, settlementBody(settlement))
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: [...t.settlements, created],
        }))
      },
      deleteSettlement: async (tripId, settlementId) => {
        await api.deleteSettlement(tripId, settlementId)
        patchTrip(tripId, (t) => ({
          ...t,
          settlements: t.settlements.filter((s) => s.id !== settlementId),
        }))
      },
    }),
    [trips, loadError, reloadTrips, patchTrip, applyServerEvent],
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
    addExpense,
    addExpenses,
    updateExpense,
    deleteExpense,
    addCharge,
    deleteCharge,
    addSettlement,
    deleteSettlement,
  } = useTrips()
  return useMemo(
    () => ({
      rename: (name: string) => renameTrip(tripId, name),
      update: (patch: TripPatch) => updateTrip(tripId, patch),
      deleteTrip: () => deleteTrip(tripId),
      addMember: (member: NewMember) => addMember(tripId, member),
      removeMember: (memberId: string) => removeMember(tripId, memberId),
      addExpense: (expense: Expense) => addExpense(tripId, expense),
      addExpenses: (expenses: Expense[]) => addExpenses(tripId, expenses),
      updateExpense: (expenseId: string, patch: ExpensePatch) =>
        updateExpense(tripId, expenseId, patch),
      deleteExpense: (expenseId: string) => deleteExpense(tripId, expenseId),
      addCharge: (charge: DirectCharge) => addCharge(tripId, charge),
      deleteCharge: (chargeId: string) => deleteCharge(tripId, chargeId),
      addSettlement: (settlement: Settlement) => addSettlement(tripId, settlement),
      deleteSettlement: (settlementId: string) =>
        deleteSettlement(tripId, settlementId),
    }),
    [
      tripId,
      renameTrip,
      updateTrip,
      deleteTrip,
      addMember,
      removeMember,
      addExpense,
      addExpenses,
      updateExpense,
      deleteExpense,
      addCharge,
      deleteCharge,
      addSettlement,
      deleteSettlement,
    ],
  )
}
