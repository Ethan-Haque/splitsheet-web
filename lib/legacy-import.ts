import { CATEGORIES, type Category } from '@/lib/expense-data'
import { COVER_GRADIENTS, type Trip, type TripStatus } from '@/lib/trips-data'
import { api, type NewExpense } from '@/lib/api'

/** Where the pre-accounts localStorage build persisted its trips. */
const LEGACY_KEY = 'splitsheet.trips.v1'

/** The localStorage build hardcoded roster member p1 as the signed-in user. */
const LEGACY_CURRENT_USER_ID = 'p1'

const TRIP_STATUSES: TripStatus[] = ['active', 'upcoming', 'settled']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Trips saved by the old localStorage build, or null if none/corrupt. */
export function loadLegacyTrips(): Trip[] | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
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

export function clearLegacyTrips(): void {
  localStorage.removeItem(LEGACY_KEY)
}

/**
 * Recreates the legacy trips on the server: one trip each (companions become
 * ghost members, legacy `p1` becomes the signed-in user's member row), then
 * the expenses via the bulk endpoint and the charges one by one.
 */
export async function importLegacyTrips(
  legacy: Trip[],
  userId: string,
): Promise<void> {
  // Legacy trips are stored newest-first and the server lists newest-created
  // first, so create oldest-first to preserve the visible order.
  for (const trip of [...legacy].reverse()) {
    const companions = trip.people.filter((p) => p.id !== LEGACY_CURRENT_USER_ID)
    const created = await api.createTrip({
      name: trip.name.trim() || 'Untitled trip',
      location: trip.location || undefined,
      startDate: DATE_RE.test(trip.startDate) ? trip.startDate : undefined,
      endDate: DATE_RE.test(trip.endDate) ? trip.endDate : undefined,
      status: TRIP_STATUSES.includes(trip.status) ? trip.status : undefined,
      cover: (COVER_GRADIENTS as readonly string[]).includes(trip.cover)
        ? trip.cover
        : undefined,
      ghostMembers: companions.map((p) => ({ name: p.name, color: p.color })),
    })

    // Remap legacy member ids to the server-assigned ones: the signed-in user
    // by account link, ghosts by name (unique within the legacy roster).
    const idMap = new Map<string, string>()
    const taken = new Set<string>()
    const mine = created.people.find((p) => p.userId === userId)
    if (mine) {
      idMap.set(LEGACY_CURRENT_USER_ID, mine.id)
      taken.add(mine.id)
    }
    for (const old of companions) {
      const match = created.people.find(
        (p) => !taken.has(p.id) && p.name === old.name,
      )
      if (match) {
        idMap.set(old.id, match.id)
        taken.add(match.id)
      }
    }

    const expenses: NewExpense[] = []
    for (const e of trip.expenses) {
      const paidBy = idMap.get(e.paidBy)
      const participants = e.participants
        .map((id) => idMap.get(id))
        .filter((id): id is string => id !== undefined)
      if (!paidBy || participants.length === 0 || !(e.amount > 0)) continue
      if (!DATE_RE.test(e.date) || !e.description.trim()) continue
      expenses.push({
        date: e.date,
        description: e.description,
        category: (CATEGORIES as readonly string[]).includes(e.category)
          ? e.category
          : ('Other' as Category),
        paidBy,
        amount: e.amount,
        participants,
        splitMode: 'equal',
      })
    }
    if (expenses.length > 0) await api.addExpenses(created.id, expenses)

    for (const c of trip.charges) {
      const from = idMap.get(c.from)
      const to = idMap.get(c.to)
      if (!from || !to || from === to || !(c.amount > 0)) continue
      await api.addCharge(created.id, {
        from,
        to,
        description: c.description,
        amount: c.amount,
      })
    }
  }
}
