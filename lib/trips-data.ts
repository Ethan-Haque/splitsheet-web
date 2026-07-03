import {
  computeBalances,
  round2,
  tripTotal,
  uid,
  type Person,
  type TripData,
} from '@/lib/expense-data'

/** The signed-in user. */
export const CURRENT_USER_ID = 'p1'
export const CURRENT_USER_NAME = 'Maya'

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
}

/** Card covers for trips; static class strings so Tailwind picks them up. */
export const COVER_GRADIENTS = [
  'bg-linear-to-br from-sky-400 via-cyan-500 to-blue-600',
  'bg-linear-to-br from-pink-300 via-rose-400 to-fuchsia-500',
  'bg-linear-to-br from-slate-300 via-sky-300 to-indigo-400',
  'bg-linear-to-br from-teal-300 via-emerald-400 to-amber-300',
  'bg-linear-to-br from-violet-400 via-purple-400 to-indigo-500',
  'bg-linear-to-br from-amber-300 via-orange-400 to-rose-400',
] as const

/** Shared roster so the same people appear across trips. */
const ROSTER: Record<string, Person> = {
  p1: { id: 'p1', name: 'Maya', color: 1 },
  p2: { id: 'p2', name: 'Leo', color: 2 },
  p3: { id: 'p3', name: 'Priya', color: 3 },
  p4: { id: 'p4', name: 'Sam', color: 4 },
  p5: { id: 'p5', name: 'Noah', color: 5 },
}

function people(...ids: string[]): Person[] {
  return ids.map((id) => ROSTER[id])
}

/** Demo trips used to seed the store on first load. */
export const DEMO_TRIPS: Trip[] = [
  {
    id: 't1',
    name: 'Amalfi Coast',
    location: 'Positano, Italy',
    startDate: '2026-06-12',
    endDate: '2026-06-16',
    cover: COVER_GRADIENTS[0],
    status: 'active',
    currency: '$',
    people: people('p1', 'p2', 'p3', 'p4'),
    expenses: [
      {
        id: 'e1',
        date: '2026-06-12',
        description: 'Cliffside villa — 4 nights',
        category: 'Lodging',
        paidBy: 'p1',
        amount: 1840,
        participants: ['p1', 'p2', 'p3', 'p4'],
      },
      {
        id: 'e2',
        date: '2026-06-12',
        description: 'Airport transfer van',
        category: 'Transport',
        paidBy: 'p2',
        amount: 160,
        participants: ['p1', 'p2', 'p3', 'p4'],
      },
      {
        id: 'e3',
        date: '2026-06-13',
        description: 'Welcome dinner in Positano',
        category: 'Food',
        paidBy: 'p3',
        amount: 312.5,
        participants: ['p1', 'p2', 'p3', 'p4'],
      },
      {
        id: 'e4',
        date: '2026-06-13',
        description: 'Market groceries',
        category: 'Groceries',
        paidBy: 'p4',
        amount: 96.4,
        participants: ['p1', 'p2', 'p3', 'p4'],
      },
      {
        id: 'e5',
        date: '2026-06-14',
        description: 'Private boat to Capri',
        category: 'Activities',
        paidBy: 'p1',
        amount: 540,
        participants: ['p1', 'p2', 'p3'],
      },
      {
        id: 'e6',
        date: '2026-06-14',
        description: 'Limoncello tasting',
        category: 'Drinks',
        paidBy: 'p2',
        amount: 84,
        participants: ['p2', 'p3', 'p4'],
      },
      {
        id: 'e7',
        date: '2026-06-15',
        description: 'Lunch at Da Adolfo',
        category: 'Food',
        paidBy: 'p4',
        amount: 208.75,
        participants: ['p1', 'p2', 'p3', 'p4'],
      },
      {
        id: 'e8',
        date: '2026-06-15',
        description: 'Scooter rental',
        category: 'Transport',
        paidBy: 'p3',
        amount: 120,
        participants: ['p3', 'p4'],
      },
    ],
    charges: [
      {
        id: 'c1',
        from: 'p4',
        to: 'p1',
        description: 'Covered your spa treatment',
        amount: 65,
      },
      {
        id: 'c2',
        from: 'p2',
        to: 'p3',
        description: 'Concert ticket resale',
        amount: 45,
      },
    ],
  },
  {
    id: 't2',
    name: 'Tokyo Cherry Blossoms',
    location: 'Tokyo, Japan',
    startDate: '2026-03-28',
    endDate: '2026-04-04',
    cover: COVER_GRADIENTS[1],
    status: 'upcoming',
    currency: '$',
    people: people('p1', 'p2', 'p5'),
    expenses: [
      {
        id: 'e1',
        date: '2026-03-28',
        description: 'Shinjuku hotel — 6 nights',
        category: 'Lodging',
        paidBy: 'p1',
        amount: 1620,
        participants: ['p1', 'p2', 'p5'],
      },
      {
        id: 'e2',
        date: '2026-03-28',
        description: 'JR Rail passes',
        category: 'Transport',
        paidBy: 'p5',
        amount: 630,
        participants: ['p1', 'p2', 'p5'],
      },
      {
        id: 'e3',
        date: '2026-03-29',
        description: 'Tsukiji sushi breakfast',
        category: 'Food',
        paidBy: 'p2',
        amount: 142,
        participants: ['p1', 'p2', 'p5'],
      },
    ],
    charges: [],
  },
  {
    id: 't3',
    name: 'Banff Ski Week',
    location: 'Banff, Canada',
    startDate: '2026-01-18',
    endDate: '2026-01-24',
    cover: COVER_GRADIENTS[2],
    status: 'settled',
    currency: '$',
    people: people('p1', 'p2', 'p3', 'p4', 'p5'),
    expenses: [
      {
        id: 'e1',
        date: '2026-01-18',
        description: 'Mountain chalet — 6 nights',
        category: 'Lodging',
        paidBy: 'p3',
        amount: 2450,
        participants: ['p1', 'p2', 'p3', 'p4', 'p5'],
      },
      {
        id: 'e2',
        date: '2026-01-19',
        description: 'Lift tickets (5-day)',
        category: 'Activities',
        paidBy: 'p1',
        amount: 1375,
        participants: ['p1', 'p2', 'p3', 'p4', 'p5'],
      },
      {
        id: 'e3',
        date: '2026-01-19',
        description: 'Ski & boot rentals',
        category: 'Activities',
        paidBy: 'p5',
        amount: 640,
        participants: ['p1', 'p2', 'p4', 'p5'],
      },
      {
        id: 'e4',
        date: '2026-01-20',
        description: 'Grocery haul',
        category: 'Groceries',
        paidBy: 'p2',
        amount: 288.3,
        participants: ['p1', 'p2', 'p3', 'p4', 'p5'],
      },
      {
        id: 'e5',
        date: '2026-01-22',
        description: 'Après-ski dinner',
        category: 'Food',
        paidBy: 'p4',
        amount: 410.6,
        participants: ['p1', 'p2', 'p3', 'p4', 'p5'],
      },
    ],
    charges: [
      {
        id: 'c1',
        from: 'p1',
        to: 'p5',
        description: 'Split the goggles I borrowed',
        amount: 38,
      },
    ],
  },
  {
    id: 't4',
    name: 'Tulum Getaway',
    location: 'Tulum, Mexico',
    startDate: '2025-11-06',
    endDate: '2025-11-11',
    cover: COVER_GRADIENTS[3],
    status: 'settled',
    currency: '$',
    people: people('p1', 'p3', 'p4'),
    expenses: [
      {
        id: 'e1',
        date: '2025-11-06',
        description: 'Beach cabana — 5 nights',
        category: 'Lodging',
        paidBy: 'p4',
        amount: 1290,
        participants: ['p1', 'p3', 'p4'],
      },
      {
        id: 'e2',
        date: '2025-11-07',
        description: 'Cenote diving tour',
        category: 'Activities',
        paidBy: 'p1',
        amount: 345,
        participants: ['p1', 'p3', 'p4'],
      },
      {
        id: 'e3',
        date: '2025-11-08',
        description: 'Seafood dinner on the beach',
        category: 'Food',
        paidBy: 'p3',
        amount: 226.4,
        participants: ['p1', 'p3', 'p4'],
      },
    ],
    charges: [],
  },
]

export function tripById(trips: Trip[], id: string): Trip | undefined {
  return trips.find((t) => t.id === id)
}

/** A fresh trip ready to edit in place, with the whole crew on board. */
export function createEmptyTrip(existingCount: number): Trip {
  const today = new Date().toISOString().slice(0, 10)
  return {
    id: uid('t'),
    name: 'Untitled trip',
    location: 'Somewhere new',
    startDate: today,
    endDate: today,
    cover: COVER_GRADIENTS[existingCount % COVER_GRADIENTS.length],
    status: 'upcoming',
    currency: '$',
    people: Object.values(ROSTER),
    expenses: [],
    charges: [],
  }
}

/** The signed-in user's net position on a trip (positive = they are owed). */
export function userBalance(trip: TripData, userId = CURRENT_USER_ID): number {
  return round2(computeBalances(trip)[userId] ?? 0)
}

export type TripSummary = {
  total: number
  balance: number
  members: number
  entries: number
}

export function summarize(trip: Trip): TripSummary {
  return {
    total: tripTotal(trip),
    balance: userBalance(trip),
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
