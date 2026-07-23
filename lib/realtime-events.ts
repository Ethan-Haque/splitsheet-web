import type { Comment, DirectCharge, Expense, Person, Settlement } from '@/lib/expense-data'
import type { Trip } from '@/lib/trips-data'

/**
 * Events arriving over the /api/events SSE stream. Payloads are the same
 * canonical shapes the REST endpoints return, so applying one twice is a
 * no-op. Kept in sync with the backend's `src/realtime/events.ts`.
 */

/** What a viewer is editing: an expense row, or nothing. */
export type EditingState = {
  /** Expense id, or 'new' while composing a not-yet-created expense. */
  expenseId: string
  /** The field the editor's cursor is currently in. */
  field: string
  /** Every field touched so far, so remote rows can render the whole draft. */
  drafts: Record<string, string>
} | null

export type Viewer = {
  clientId: string
  userId: string
  name: string
  editing: EditingState
}

/**
 * `origin` is the X-Client-Id of the client whose request caused the event;
 * that client already applied the change locally and drops the echo.
 */
export type ServerEvent =
  | { type: 'hello'; clientId: string }
  | { type: 'expense:upsert'; tripId: string; origin: string | null; expenses: Expense[] }
  | { type: 'expense:delete'; tripId: string; origin: string | null; expenseId: string }
  | { type: 'charge:upsert'; tripId: string; origin: string | null; charge: DirectCharge }
  | { type: 'charge:delete'; tripId: string; origin: string | null; chargeId: string }
  | { type: 'settlement:upsert'; tripId: string; origin: string | null; settlement: Settlement }
  | { type: 'settlement:delete'; tripId: string; origin: string | null; settlementId: string }
  | { type: 'comment:upsert'; tripId: string; origin: string | null; comment: Comment }
  | {
      type: 'comment:delete'
      tripId: string
      origin: string | null
      expenseId: string
      commentId: string
    }
  | { type: 'member:upsert'; tripId: string; origin: string | null; person: Person }
  | {
      type: 'member:delete'
      tripId: string
      origin: string | null
      memberId: string
      /** Account id of the removed member, so that user can drop the trip. */
      userId: string | null
    }
  /** Full trip replacement: trip PATCH, invite accept, new-membership delivery. */
  | { type: 'trip:snapshot'; tripId: string; origin: string | null; trip: Trip }
  | { type: 'trip:delete'; tripId: string; origin: string | null }
  /** Full snapshot of a trip's viewers (self included), sent to all members. */
  | { type: 'presence'; tripId: string; viewers: Viewer[] }
