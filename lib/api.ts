import type {
  Category,
  ChartColor,
  Comment,
  DirectCharge,
  Expense,
  Person,
  Settlement,
} from '@/lib/expense-data'
import type { Trip, TripStatus, TripSummary } from '@/lib/trips-data'
import type { EditingState } from '@/lib/realtime-events'
import { getClientId } from '@/lib/client-id'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

/** The SSE stream carrying realtime events for all the user's trips. */
export function eventsUrl(): string {
  return `${API_URL}/api/events?clientId=${encodeURIComponent(getClientId())}`
}

/** Absolute URL for a server asset path (e.g. an uploaded receipt), for <img>. */
export function assetUrl(path: string): string {
  return path.startsWith('http') ? path : `${API_URL}${path}`
}

/** A non-2xx response, carrying the backend's `{ error, fields }` payload. */
export class ApiError extends Error {
  status: number
  /** Per-field validation messages, keyed like `email` or `2.amount`. */
  fields?: Record<string, string>

  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Something went wrong'
}

export type AuthUser = { id: string; email: string; displayName: string }
/** Another account this user has befriended; `id` is the friend's user id. */
export type Friend = { id: string; email: string; displayName: string }

async function request<T>(
  path: string,
  init: { method?: string; json?: unknown; form?: FormData; keepalive?: boolean } = {},
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers: {
        // Tags the mutation so the realtime stream can mark this client as
        // the origin; it then drops the echo of its own change.
        'X-Client-Id': getClientId(),
        // FormData sets its own multipart Content-Type (with boundary), so it
        // is left unset here.
        ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body:
        init.form !== undefined
          ? init.form
          : init.json !== undefined
            ? JSON.stringify(init.json)
            : undefined,
      keepalive: init.keepalive,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running?')
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    let fields: Record<string, string> | undefined
    try {
      const body: unknown = await res.json()
      if (body && typeof body === 'object') {
        const { error, fields: f } = body as { error?: string; fields?: Record<string, string> }
        if (typeof error === 'string') message = error
        fields = f
      }
    } catch {
      // Non-JSON error body; keep the generic message.
    }
    if (res.status === 401 && typeof window !== 'undefined') {
      // Lets the auth provider sign the UI out when a session expires mid-use.
      // A rejected sign-in is a 401 too and fires this; auth-store only acts on
      // it while already signed in, so the failed login surfaces as a field
      // error rather than a spurious sign-out.
      window.dispatchEvent(new Event('api:unauthorized'))
    }
    throw new ApiError(res.status, message, fields)
  }

  if (res.status === 204) return undefined as T
  try {
    return (await res.json()) as T
  } catch {
    // A 2xx with an empty or malformed body. Raised as an ApiError like every
    // other failure here, so callers still get a status and a readable message
    // instead of a bare SyntaxError about JSON input.
    throw new ApiError(res.status, 'The server sent a malformed response.')
  }
}

export type NewExpense = Omit<Expense, 'id'>
export type NewCharge = Omit<DirectCharge, 'id'>
export type NewSettlement = Omit<Settlement, 'id'>
export type NewTrip = {
  name: string
  location?: string
  startDate?: string
  endDate?: string
  status?: TripStatus
  cover?: string
  currencyCode?: string
  /** Overall spending target in the trip currency. */
  budget?: number | null
  /** Optional per-category caps. */
  categoryBudgets?: Partial<Record<Category, number>>
  ghostMembers?: { name: string; color?: number }[]
  /** Friends of the creator, added as account-linked members. */
  memberUserIds?: string[]
}
/** Either a ghost by name or a linked member by (friend) user id. */
export type NewMember = { name: string; color?: number } | { userId: string; color?: number }
export type InviteCode = { code: string; expiresAt: string | null }
/**
 * Public invite-link preview: enough to show the invitee what they're joining.
 * The server withholds the trip id, every amount, and all emails and account
 * ids, and reduces names to a given name (or a masked address).
 */
export type InvitePreview = {
  tripName: string
  location: string
  startDate: string
  endDate: string
  status: TripStatus
  /** Tailwind gradient classes, same as `Trip['cover']`. */
  cover: string
  memberCount: number
  /** At most five, for the avatar row. */
  members: { name: string; color: ChartColor }[]
  invitedBy: string
  /** Placeholder member this link claims, if any. */
  claimName: string | null
  expiresAt: string | null
}
export type TripPatch = Partial<
  Pick<
    Trip,
    | 'name'
    | 'location'
    | 'startDate'
    | 'endDate'
    | 'status'
    | 'cover'
    | 'currencyCode'
    | 'budget'
    | 'categoryBudgets'
  >
>
export type ExpensePatch = Partial<NewExpense>
export type ChargePatch = Partial<NewCharge>
export type SettlementPatch = Partial<NewSettlement>

/** Poll response when the trip hasn't changed since the given timestamp. */
export type UnchangedTrip = { unchanged: true; updatedAt: string }

/** One entry from the server-side activity log. */
export type ActivityItem = {
  id: string
  tripId: string
  tripName: string
  type: string
  actorName: string
  actorColor: number | null
  description?: string
  /** Charge/settlement payer — may differ from the actor who recorded it. */
  fromName?: string
  /** The other person involved (payee, member added/removed). */
  targetName?: string
  amount?: number
  /** Bulk import: how many expenses landed. */
  count?: number
  createdAt: string
}

/** Ephemeral "I'm looking at / typing in this trip" report. */
export type PresenceReport = {
  clientId: string
  viewing: boolean
  editing: EditingState
}

export const api = {
  me: () => request<AuthUser>('/api/auth/me'),
  register: (body: { email: string; password: string; displayName: string }) =>
    request<AuthUser>('/api/auth/register', { method: 'POST', json: body }),
  login: (body: { email: string; password: string }) =>
    request<AuthUser>('/api/auth/login', { method: 'POST', json: body }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),

  listTrips: () => request<Trip[]>('/api/trips'),
  listTripSummaries: () => request<TripSummary[]>('/api/trips?view=summary'),
  getTrip: (tripId: string, since?: string) =>
    request<Trip | UnchangedTrip>(
      `/api/trips/${tripId}${since ? `?since=${encodeURIComponent(since)}` : ''}`,
    ),
  listActivity: (limit = 6) =>
    request<{ items: ActivityItem[] }>(`/api/activity?limit=${limit}`),
  createTrip: (body: NewTrip) => request<Trip>('/api/trips', { method: 'POST', json: body }),
  updateTrip: (tripId: string, body: TripPatch) =>
    request<Trip>(`/api/trips/${tripId}`, { method: 'PATCH', json: body }),
  deleteTrip: (tripId: string) => request<void>(`/api/trips/${tripId}`, { method: 'DELETE' }),

  addMember: (tripId: string, body: NewMember) =>
    request<Person>(`/api/trips/${tripId}/members`, { method: 'POST', json: body }),
  removeMember: (tripId: string, memberId: string) =>
    request<void>(`/api/trips/${tripId}/members/${memberId}`, { method: 'DELETE' }),

  listFriends: () => request<Friend[]>('/api/friends'),
  addFriend: (email: string) =>
    request<Friend>('/api/friends', { method: 'POST', json: { email } }),
  lookupFriend: (email: string) =>
    request<{ registered: boolean; user?: Friend }>('/api/friends/lookup', {
      method: 'POST',
      json: { email },
    }),
  removeFriend: (userId: string) =>
    request<void>(`/api/friends/${userId}`, { method: 'DELETE' }),

  createInvite: (
    tripId: string,
    body: { expiresInDays?: number; claimMemberId?: string } = {},
  ) => request<InviteCode>(`/api/trips/${tripId}/invites`, { method: 'POST', json: body }),
  previewInvite: (code: string) =>
    request<InvitePreview>(`/api/invites/${encodeURIComponent(code)}`),
  acceptInvite: (code: string) =>
    request<Trip>(`/api/invites/${encodeURIComponent(code)}/accept`, { method: 'POST' }),

  /** Uploads a receipt image; returns its path to store on an expense. */
  uploadReceipt: (tripId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<{ url: string }>(`/api/trips/${tripId}/receipts`, {
      method: 'POST',
      form,
    })
  },

  addExpense: (tripId: string, body: NewExpense) =>
    request<Expense>(`/api/trips/${tripId}/expenses`, { method: 'POST', json: body }),
  addExpenses: (tripId: string, body: NewExpense[]) =>
    request<Expense[]>(`/api/trips/${tripId}/expenses/bulk`, { method: 'POST', json: body }),
  updateExpense: (tripId: string, expenseId: string, body: ExpensePatch) =>
    request<Expense>(`/api/trips/${tripId}/expenses/${expenseId}`, {
      method: 'PATCH',
      json: body,
    }),
  deleteExpense: (tripId: string, expenseId: string) =>
    request<void>(`/api/trips/${tripId}/expenses/${expenseId}`, { method: 'DELETE' }),

  addCharge: (tripId: string, body: NewCharge) =>
    request<DirectCharge>(`/api/trips/${tripId}/charges`, { method: 'POST', json: body }),
  updateCharge: (tripId: string, chargeId: string, body: ChargePatch) =>
    request<DirectCharge>(`/api/trips/${tripId}/charges/${chargeId}`, {
      method: 'PATCH',
      json: body,
    }),
  deleteCharge: (tripId: string, chargeId: string) =>
    request<void>(`/api/trips/${tripId}/charges/${chargeId}`, { method: 'DELETE' }),

  /** Per-expense comment counts for a trip, to seed the ledger badges. */
  listCommentCounts: (tripId: string) =>
    request<{ counts: Record<string, number> }>(`/api/trips/${tripId}/comments/counts`),
  listComments: (tripId: string, expenseId: string) =>
    request<Comment[]>(`/api/trips/${tripId}/expenses/${expenseId}/comments`),
  addComment: (tripId: string, expenseId: string, body: string) =>
    request<Comment>(`/api/trips/${tripId}/expenses/${expenseId}/comments`, {
      method: 'POST',
      json: { body },
    }),
  deleteComment: (tripId: string, commentId: string) =>
    request<void>(`/api/trips/${tripId}/comments/${commentId}`, { method: 'DELETE' }),

  reportPresence: (tripId: string, body: PresenceReport, opts: { keepalive?: boolean } = {}) =>
    request<void>(`/api/trips/${tripId}/presence`, {
      method: 'POST',
      json: body,
      keepalive: opts.keepalive,
    }),

  addSettlement: (tripId: string, body: NewSettlement) =>
    request<Settlement>(`/api/trips/${tripId}/settlements`, { method: 'POST', json: body }),
  updateSettlement: (tripId: string, settlementId: string, body: SettlementPatch) =>
    request<Settlement>(`/api/trips/${tripId}/settlements/${settlementId}`, {
      method: 'PATCH',
      json: body,
    }),
  deleteSettlement: (tripId: string, settlementId: string) =>
    request<void>(`/api/trips/${tripId}/settlements/${settlementId}`, {
      method: 'DELETE',
    }),
}
