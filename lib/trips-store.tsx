'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from 'react'
import type { DirectCharge, Expense } from '@/lib/expense-data'
import { createEmptyTrip, DEMO_TRIPS, type Trip } from '@/lib/trips-data'

/** Bump the version on schema changes; old data is abandoned and reseeded. */
const STORAGE_KEY = 'splitsheet.trips.v1'

type TripsState = {
  trips: Trip[]
  /** False until localStorage has been read; persisting before that would
      let the demo seed clobber stored trips. */
  hydrated: boolean
}

type TripsAction =
  | { type: 'hydrate'; trips: Trip[] | null }
  | { type: 'createTrip'; trip: Trip }
  | { type: 'renameTrip'; tripId: string; name: string }
  | { type: 'addExpense'; tripId: string; expense: Expense }
  | { type: 'addExpenses'; tripId: string; expenses: Expense[] }
  | { type: 'deleteExpense'; tripId: string; expenseId: string }
  | { type: 'addCharge'; tripId: string; charge: DirectCharge }
  | { type: 'deleteCharge'; tripId: string; chargeId: string }

function updateTrip(
  state: TripsState,
  tripId: string,
  update: (trip: Trip) => Trip,
): TripsState {
  return {
    ...state,
    trips: state.trips.map((t) => (t.id === tripId ? update(t) : t)),
  }
}

function tripsReducer(state: TripsState, action: TripsAction): TripsState {
  switch (action.type) {
    case 'hydrate':
      return { trips: action.trips ?? state.trips, hydrated: true }
    case 'createTrip':
      return { ...state, trips: [action.trip, ...state.trips] }
    case 'renameTrip':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        name: action.name,
      }))
    case 'addExpense':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        expenses: [...t.expenses, action.expense],
      }))
    case 'addExpenses':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        expenses: [...t.expenses, ...action.expenses],
      }))
    case 'deleteExpense':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        expenses: t.expenses.filter((e) => e.id !== action.expenseId),
      }))
    case 'addCharge':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        charges: [...t.charges, action.charge],
      }))
    case 'deleteCharge':
      return updateTrip(state, action.tripId, (t) => ({
        ...t,
        charges: t.charges.filter((c) => c.id !== action.chargeId),
      }))
  }
}

function loadStoredTrips(): Trip[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const isTrip = (t: unknown): t is Trip =>
      typeof t === 'object' &&
      t !== null &&
      typeof (t as Trip).id === 'string' &&
      Array.isArray((t as Trip).people) &&
      Array.isArray((t as Trip).expenses) &&
      Array.isArray((t as Trip).charges)
    return parsed.every(isTrip) ? parsed : null
  } catch {
    return null
  }
}

type TripsContextValue = {
  trips: Trip[]
  /** Creates an empty trip and returns its id. */
  createTrip: () => string
  renameTrip: (tripId: string, name: string) => void
  addExpense: (tripId: string, expense: Expense) => void
  addExpenses: (tripId: string, expenses: Expense[]) => void
  deleteExpense: (tripId: string, expenseId: string) => void
  addCharge: (tripId: string, charge: DirectCharge) => void
  deleteCharge: (tripId: string, chargeId: string) => void
}

const TripsContext = createContext<TripsContextValue | null>(null)

export function TripsProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(tripsReducer, {
    trips: DEMO_TRIPS,
    hydrated: false,
  })

  // Server render and first client render both show the demo seed (no
  // hydration mismatch); stored trips swap in right after mount.
  useEffect(() => {
    dispatch({ type: 'hydrate', trips: loadStoredTrips() })
  }, [])

  useEffect(() => {
    if (state.hydrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.trips))
    }
  }, [state])

  const value = useMemo<TripsContextValue>(
    () => ({
      trips: state.trips,
      createTrip: () => {
        const trip = createEmptyTrip(state.trips.length)
        dispatch({ type: 'createTrip', trip })
        return trip.id
      },
      renameTrip: (tripId, name) =>
        dispatch({ type: 'renameTrip', tripId, name }),
      addExpense: (tripId, expense) =>
        dispatch({ type: 'addExpense', tripId, expense }),
      addExpenses: (tripId, expenses) =>
        dispatch({ type: 'addExpenses', tripId, expenses }),
      deleteExpense: (tripId, expenseId) =>
        dispatch({ type: 'deleteExpense', tripId, expenseId }),
      addCharge: (tripId, charge) =>
        dispatch({ type: 'addCharge', tripId, charge }),
      deleteCharge: (tripId, chargeId) =>
        dispatch({ type: 'deleteCharge', tripId, chargeId }),
    }),
    [state.trips],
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
    addExpense,
    addExpenses,
    deleteExpense,
    addCharge,
    deleteCharge,
  } = useTrips()
  return useMemo(
    () => ({
      rename: (name: string) => renameTrip(tripId, name),
      addExpense: (expense: Expense) => addExpense(tripId, expense),
      addExpenses: (expenses: Expense[]) => addExpenses(tripId, expenses),
      deleteExpense: (expenseId: string) => deleteExpense(tripId, expenseId),
      addCharge: (charge: DirectCharge) => addCharge(tripId, charge),
      deleteCharge: (chargeId: string) => deleteCharge(tripId, chargeId),
    }),
    [
      tripId,
      renameTrip,
      addExpense,
      addExpenses,
      deleteExpense,
      addCharge,
      deleteCharge,
    ],
  )
}
