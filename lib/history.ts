import type { ActivityItem, ActivityRef, HistoryChange, HistoryEntity } from '@/lib/api'
import { formatDate, formatMoney } from '@/lib/expense-data'
import { ROLE_LABEL } from '@/lib/permissions'

/** One-line summary of an entry including its actor, e.g. "Vera deleted Hotel". */
export function refLine(ref: ActivityRef): string {
  const { action, detail } = activityLine(ref)
  return [ref.actorName, action, detail].filter(Boolean).join(' ')
}

/** Human phrasing for an activity entry: "{actor} {action} {detail}". */
export function activityLine(item: ActivityRef & Pick<ActivityItem, 'redo'>): {
  action: string
  detail: string
} {
  const pair = item.fromName && item.targetName ? `${item.fromName} → ${item.targetName}` : ''
  switch (item.type) {
    case 'expense.added':
      return { action: 'added', detail: item.description ?? '' }
    case 'expense.updated':
      return { action: 'updated', detail: item.description ?? '' }
    case 'expense.deleted':
      return { action: 'deleted', detail: item.description ?? '' }
    case 'expenses.imported':
      return { action: 'imported', detail: plural(item.count ?? 0, 'expense') }
    case 'charge.added':
      return { action: 'added a charge', detail: item.description ?? pair }
    case 'charge.updated':
      return { action: 'updated a charge', detail: item.description ?? pair }
    case 'charge.deleted':
      return { action: 'deleted a charge', detail: item.description ?? '' }
    case 'settlement.added':
      return { action: 'recorded a payment', detail: pair }
    case 'settlement.updated':
      return { action: 'updated a payment', detail: pair }
    case 'settlement.deleted':
      return { action: 'deleted a payment', detail: '' }
    case 'settlement.confirmed':
      return { action: 'confirmed a payment', detail: pair }
    case 'settlement.disputed':
      return { action: 'disputed a payment', detail: pair }
    case 'member.added':
      return { action: 'added', detail: item.targetName ?? '' }
    case 'member.removed':
      return { action: 'removed', detail: item.targetName ?? '' }
    case 'member.joined':
      return { action: 'joined the trip', detail: '' }
    case 'member.role_changed':
      return {
        action: 'changed access for',
        detail: [item.targetName, roleLabel(item.role)].filter(Boolean).join(' → '),
      }
    case 'trip.created':
      return { action: 'created the trip', detail: item.description ?? '' }
    case 'trip.updated':
      return { action: 'updated trip settings', detail: '' }
    // Entries written before the target was recorded fall back to a count.
    case 'history.reverted':
      return item.of
        ? { action: item.redo ? 'redid' : 'undid', detail: refLine(item.of) }
        : { action: 'undid a change', detail: plural(item.count ?? 0, 'row') }
    case 'history.restored':
      return item.of
        ? {
            action: 'restored the sheet to',
            detail: `just ${item.position ?? 'after'}: ${refLine(item.of)}`,
          }
        : {
            action: 'restored an earlier version',
            detail: plural(item.count ?? 0, 'row'),
          }
    default:
      return { action: item.type, detail: item.description ?? '' }
  }
}

function plural(n: number, noun: string): string {
  return `${n} ${n === 1 ? noun : `${noun}s`}`
}

function roleLabel(role: string | undefined): string {
  return role === 'owner' || role === 'editor' || role === 'viewer' ? ROLE_LABEL[role] : ''
}

export type FieldDiff = {
  label: string
  from: string | null
  to: string | null
}

export type ChangeSummary = {
  kind: 'added' | 'removed' | 'changed'
  /** "Expense “Dinner”", "Payment Ana → Ben", … */
  title: string
  /** Changed fields for an edit; the row's key fields for an add or remove. */
  fields: FieldDiff[]
}

type Ctx = {
  currencyCode: string
  /** Member id → name, including members who have since been removed. */
  names: Record<string, string>
}

type Row = Record<string, unknown>

/** One labelled field: how to read it from a row and how to print it. */
type FieldSpec = {
  key: string
  label: string
  format: (value: unknown, ctx: Ctx) => string
}

const text = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))
const money = (v: unknown, ctx: Ctx) =>
  typeof v === 'number' ? formatMoney(v, ctx.currencyCode) : '—'
const date = (v: unknown) => (typeof v === 'string' && v ? formatDate(v) : '—')
const person = (v: unknown, ctx: Ctx) =>
  typeof v === 'string' ? (ctx.names[v] ?? 'Removed person') : '—'
const people = (v: unknown, ctx: Ctx) =>
  Array.isArray(v) ? v.map((id) => person(id, ctx)).join(', ') : '—'
const receipt = (v: unknown) => (v ? 'Attached' : 'None')
const splits = (v: unknown, ctx: Ctx) =>
  v && typeof v === 'object'
    ? Object.entries(v as Record<string, number>)
        .map(([id, n]) => `${person(id, ctx)} ${n}`)
        .join(', ')
    : '—'
const caps = (v: unknown, ctx: Ctx) =>
  v && typeof v === 'object' && Object.keys(v).length > 0
    ? Object.entries(v as Record<string, number>)
        .map(([category, n]) => `${category} ${money(n, ctx)}`)
        .join(', ')
    : 'None'

const FIELDS: Record<HistoryEntity, FieldSpec[]> = {
  expense: [
    { key: 'description', label: 'Description', format: text },
    { key: 'amount', label: 'Amount', format: money },
    { key: 'date', label: 'Date', format: date },
    { key: 'category', label: 'Category', format: text },
    { key: 'paidBy', label: 'Paid by', format: person },
    { key: 'participants', label: 'Split between', format: people },
    { key: 'splitMode', label: 'Split', format: text },
    { key: 'splits', label: 'Shares', format: splits },
    { key: 'receiptUrl', label: 'Receipt', format: receipt },
  ],
  charge: [
    { key: 'description', label: 'Description', format: text },
    { key: 'amount', label: 'Amount', format: money },
    { key: 'from', label: 'From', format: person },
    { key: 'to', label: 'To', format: person },
  ],
  settlement: [
    { key: 'amount', label: 'Amount', format: money },
    { key: 'from', label: 'From', format: person },
    { key: 'to', label: 'To', format: person },
    { key: 'date', label: 'Date', format: date },
    { key: 'note', label: 'Note', format: text },
    { key: 'status', label: 'Status', format: text },
  ],
  member: [
    { key: 'name', label: 'Name', format: text },
    {
      key: 'role',
      label: 'Access',
      format: (v) => roleLabel(typeof v === 'string' ? v : undefined) || '—',
    },
  ],
  trip: [
    { key: 'name', label: 'Name', format: text },
    { key: 'location', label: 'Location', format: text },
    { key: 'startDate', label: 'Starts', format: date },
    { key: 'endDate', label: 'Ends', format: date },
    { key: 'currencyCode', label: 'Currency', format: text },
    { key: 'status', label: 'Status', format: text },
    { key: 'budget', label: 'Budget', format: money },
    { key: 'categoryBudgets', label: 'Category budgets', format: caps },
  ],
}

/** The fields shown for a whole added or removed row; the rest is noise there. */
const KEY_FIELDS: Record<HistoryEntity, string[]> = {
  expense: ['amount', 'paidBy', 'date'],
  charge: ['amount', 'from', 'to'],
  settlement: ['amount', 'from', 'to', 'date'],
  member: [],
  trip: [],
}

function title(entity: HistoryEntity, row: Row, ctx: Ctx): string {
  switch (entity) {
    case 'expense':
      return `Expense “${text(row.description)}”`
    case 'charge':
      return `Charge “${text(row.description)}”`
    case 'settlement':
      return `Payment ${person(row.from, ctx)} → ${person(row.to, ctx)}`
    case 'member':
      return text(row.name)
    case 'trip':
      return 'Trip settings'
  }
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** What one row's change looks like to a person reading the history. */
export function describeChange(change: HistoryChange, ctx: Ctx): ChangeSummary {
  const specs = FIELDS[change.entity]
  const { before, after } = change
  if (before && after) {
    return {
      kind: 'changed',
      title: title(change.entity, after, ctx),
      fields: specs
        .filter((f) => !same(before[f.key], after[f.key]))
        .map((f) => ({
          label: f.label,
          from: f.format(before[f.key], ctx),
          to: f.format(after[f.key], ctx),
        })),
    }
  }
  const row = (after ?? before)!
  const keys = KEY_FIELDS[change.entity]
  return {
    kind: after ? 'added' : 'removed',
    title: title(change.entity, row, ctx),
    fields: specs
      .filter((f) => keys.includes(f.key))
      .map((f) => {
        const value = f.format(row[f.key], ctx)
        return after
          ? { label: f.label, from: null, to: value }
          : { label: f.label, from: value, to: null }
      }),
  }
}
