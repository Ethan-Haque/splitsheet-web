import type {
  Category,
  ChartColor,
  Comment,
  DirectCharge,
  Expense,
  Person,
  Role,
  Settlement,
} from '@/lib/expense-data'
import type { Trip, TripStatus, TripSummary } from '@/lib/trips-data'
import type { EditingState } from '@/lib/realtime-events'
import { getClientId } from '@/lib/client-id'
import type { ScannedReceipt } from '@/lib/receipt-scan'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

/** The SSE stream carrying realtime events for all the user's trips. */
export function eventsUrl(): string {
  return `${API_URL}/api/events?clientId=${encodeURIComponent(getClientId())}`
}

let receiptScanFlag: Promise<boolean> | null = null

/**
 * Whether the server can scan receipts (it has a Vision key). Asked once per
 * page load; an unreachable server counts as no, and is asked again later.
 */
export function receiptScanEnabled(): Promise<boolean> {
  receiptScanFlag ??= fetch(`${API_URL}/api/health`)
    .then((res) => (res.ok ? res.json() : null))
    .then((body: { features?: { receiptScan?: unknown } } | null) => body?.features?.receiptScan === true)
    .catch(() => {
      receiptScanFlag = null
      return false
    })
  return receiptScanFlag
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
  /** Machine-readable reason the server gave, e.g. `email_unverified`. */
  code?: string

  constructor(
    status: number,
    message: string,
    fields?: Record<string, string>,
    code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
    this.code = code
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Something went wrong'
}

export type AuthUser = {
  id: string
  email: string
  displayName: string
  /** How trip-mates should pay this user; only `me` returns it. */
  payInfo?: string | null
}

/** Settle-up extras for a trip: members' pay info and the caller's recent reminders. */
export type SettleInfo = {
  /** By member id; only linked members who set some. */
  payInfo: Record<string, string>
  /** By member id: when the caller last reminded them, within the last day. */
  reminded: Record<string, string>
}
/** Another account this user has befriended; `id` is the friend's user id. */
export type Friend = { id: string; email: string; displayName: string }

/**
 * Whether the last request got an answer. `navigator.onLine` stays true on a
 * captive or dead Wi-Fi, so the app also watches its own requests: these
 * events fire when that changes (see lib/offline-store.ts).
 */
let lastReachable = true

/** False after a request failed to reach the API, until one gets through. */
export function isApiReachable(): boolean {
  return lastReachable
}

function reportReachable(reachable: boolean) {
  if (reachable === lastReachable || typeof window === 'undefined') return
  lastReachable = reachable
  window.dispatchEvent(new Event(reachable ? 'api:reachable' : 'api:unreachable'))
}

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
    reportReachable(false)
    throw new ApiError(0, "Can't reach Splitsheet right now. Check your connection and try again.")
  }
  reportReachable(true)

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    let fields: Record<string, string> | undefined
    let code: string | undefined
    try {
      const body: unknown = await res.json()
      if (body && typeof body === 'object') {
        const {
          error,
          fields: f,
          code: c,
        } = body as { error?: string; fields?: Record<string, string>; code?: unknown }
        if (typeof error === 'string') message = error
        if (f && typeof f === 'object') fields = f
        if (typeof c === 'string') code = c
      }
    } catch {
      // Non-JSON error body; keep the generic message.
    }
    // A 5xx body ("Internal server error", a proxy's HTML page) means nothing
    // to the person using the app.
    if (res.status >= 500) message = 'Something went wrong on our end. Please try again.'
    if (res.status === 401 && typeof window !== 'undefined') {
      // Lets the auth provider sign the UI out when a session expires mid-use.
      // A rejected sign-in is a 401 too and fires this; auth-store only acts on
      // it while already signed in, so the failed login surfaces as a field
      // error rather than a spurious sign-out.
      window.dispatchEvent(new Event('api:unauthorized'))
    }
    throw new ApiError(res.status, message, fields, code)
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
/** The server owns status, recorder and confirmation time. */
export type NewSettlement = Pick<Settlement, 'from' | 'to' | 'date' | 'note' | 'amount'>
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
export type NewMember =
  { name: string; color?: number } | { userId: string; color?: number; role?: GrantableRole }
/** What the owner can hand out; there is one owner and it never changes. */
export type GrantableRole = Exclude<Role, 'owner'>
export type InviteCode = {
  code: string
  expiresAt: string | null
  role: GrantableRole
  /** Where the server emailed the link, if it did. */
  email: string | null
  /** The placeholder member this link claims; null for a plain join link. */
  claimMemberId: string | null
}
/** A link that still works, as the owner sees it in the share card. */
export type ActiveInvite = {
  code: string
  role: GrantableRole
  expiresAt: string | null
  createdAt: string
  /**
   * The placeholder member this link claims. The server revokes a claim link
   * once its member is claimed, removed or re-invited, so this is always a
   * member still waiting; at most one live link has a given id.
   */
  claimMemberId: string | null
  claimName: string | null
  /** Where the link was emailed, if it was; resend goes back there. */
  email: string | null
}
/**
 * Public invite-link preview: enough to show the invitee what they're joining.
 * The server withholds the trip id, every amount, and all emails and account
 * ids, and reduces names to a given name (or a masked address); the address
 * an invite was emailed to only ever arrives masked.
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
  /** What joining grants. */
  role: GrantableRole
  expiresAt: string | null
  /** The address the link was emailed to, masked (`a•••@example.com`). */
  sentTo: string | null
  /** Whether that address is the viewer's; null if signed out or never emailed. */
  sentToYou: boolean | null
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
  /** Bulk import: how many expenses landed; history: how many rows changed. */
  count?: number
  /** member.role_changed: the role granted. */
  role?: string
  /** history.*: the entry that was undone or restored to. */
  of?: ActivityRef
  /** history.restored: the sheet as it was just after or just before `of`. */
  position?: 'after' | 'before'
  /** history.reverted: this undid an undo, so `of` is back in force. */
  redo?: true
  createdAt: string
}

/** The entry a history.* entry acted on, as it read when that happened. */
export type ActivityRef = Pick<
  ActivityItem,
  'type' | 'actorName' | 'description' | 'fromName' | 'targetName' | 'amount' | 'count' | 'role'
> & {
  /** An undone restore's own point, one level deep. */
  of?: ActivityRef
  position?: 'after' | 'before'
}

export type HistoryEntity = 'trip' | 'expense' | 'charge' | 'settlement' | 'member'

/** One row's before/after in API units (dollars); null before = added, null after = removed. */
export type HistoryChange = {
  entity: HistoryEntity
  id: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

/** An activity entry with the row changes that make it undoable. */
export type HistoryItem = ActivityItem & {
  /** For history.* entries: the entry that was undone or restored to. */
  refId: string | null
  /** The owner can undo this entry on its own. */
  revertible: boolean
  /** Set while a later undo or restore has taken this entry's effect back out. */
  superseded: {
    kind: 'undone' | 'rolled_back'
    byActivityId: string
    actorName: string
    createdAt: string
  } | null
  /** History reaches back far enough to restore the sheet to right after it. */
  restorable: boolean
  changes: HistoryChange[]
}

export type HistoryPage = {
  items: HistoryItem[]
  /** Names for every member id the page mentions, removed members included. */
  memberNames: Record<string, string>
  hasMore: boolean
}

/** Ephemeral "I'm looking at / typing in this trip" report. */
export type PresenceReport = {
  clientId: string
  viewing: boolean
  editing: EditingState
}

export const api = {
  me: () => request<AuthUser>('/api/auth/me'),
  updateMe: (body: { payInfo: string | null }) =>
    request<AuthUser>('/api/auth/me', { method: 'PATCH', json: body }),
  getSettleInfo: (tripId: string) => request<SettleInfo>(`/api/trips/${tripId}/settle-info`),
  remindMember: (tripId: string, body: { toMemberId: string; amount: number }) =>
    request<{ toMemberId: string; remindedAt: string }>(`/api/trips/${tripId}/reminders`, {
      method: 'POST',
      json: body,
    }),
  /** Creates the account unverified and emails a link; no session until it's followed. */
  register: (body: { email: string; password: string; displayName: string; next?: string }) =>
    request<{ email: string }>('/api/auth/register', { method: 'POST', json: body }),
  login: (body: { email: string; password: string }) =>
    request<AuthUser>('/api/auth/login', { method: 'POST', json: body }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  verifyEmail: (token: string) =>
    request<AuthUser>('/api/auth/verify-email', { method: 'POST', json: { token } }),
  resendVerification: (email: string) =>
    request<void>('/api/auth/resend-verification', { method: 'POST', json: { email } }),
  forgotPassword: (email: string) =>
    request<void>('/api/auth/forgot-password', { method: 'POST', json: { email } }),
  resetPassword: (token: string, password: string) =>
    request<AuthUser>('/api/auth/reset-password', { method: 'POST', json: { token, password } }),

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
  setMemberRole: (tripId: string, memberId: string, role: GrantableRole) =>
    request<Person>(`/api/trips/${tripId}/members/${memberId}`, {
      method: 'PATCH',
      json: { role },
    }),

  listHistory: (tripId: string, opts: { before?: string; limit?: number } = {}) => {
    const params = new URLSearchParams()
    if (opts.before) params.set('before', opts.before)
    if (opts.limit) params.set('limit', String(opts.limit))
    const query = params.toString()
    return request<HistoryPage>(`/api/trips/${tripId}/history${query ? `?${query}` : ''}`)
  },
  /** Undoes one entry; resolves to the whole trip as it now stands. */
  revertChange: (tripId: string, activityId: string) =>
    request<Trip>(`/api/trips/${tripId}/history/${activityId}/revert`, {
      method: 'POST',
    }),
  /** Puts the sheet back as it was right after (or just before) an entry. */
  restoreTo: (tripId: string, activityId: string, position: 'after' | 'before' = 'after') =>
    request<Trip>(`/api/trips/${tripId}/history/restore`, {
      method: 'POST',
      json: { activityId, position },
    }),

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
    body: {
      expiresInDays?: number
      claimMemberId?: string
      role?: GrantableRole
      /** Also email the link to this address. */
      email?: string
    } = {},
  ) => request<InviteCode>(`/api/trips/${tripId}/invites`, { method: 'POST', json: body }),
  resendInvite: (tripId: string, code: string) =>
    request<void>(`/api/trips/${tripId}/invites/${encodeURIComponent(code)}/resend`, {
      method: 'POST',
    }),
  listInvites: (tripId: string) =>
    request<{ items: ActiveInvite[] }>(`/api/trips/${tripId}/invites`),
  revokeInvite: (tripId: string, code: string) =>
    request<void>(`/api/trips/${tripId}/invites/${encodeURIComponent(code)}`, { method: 'DELETE' }),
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

  /** Reads an uploaded receipt into draft bill lines (Google Cloud Vision on the server). */
  scanReceipt: (tripId: string, url: string) =>
    request<ScannedReceipt>(`/api/trips/${tripId}/receipts/scan`, {
      method: 'POST',
      json: { url },
    }),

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
  /** Payee only, any role: the money arrived. */
  confirmSettlement: (tripId: string, settlementId: string) =>
    request<Settlement>(`/api/trips/${tripId}/settlements/${settlementId}/confirm`, {
      method: 'POST',
    }),
  /** Payee only, any role: the money never arrived. */
  disputeSettlement: (tripId: string, settlementId: string) =>
    request<Settlement>(`/api/trips/${tripId}/settlements/${settlementId}/dispute`, {
      method: 'POST',
    }),
}
