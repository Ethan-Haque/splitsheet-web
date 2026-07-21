'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, HandCoins, Pencil, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  balanceDirection,
  formatDate,
  formatMoney,
  personById,
  round2,
  tripTotal,
  type Expense,
  type Person,
  type Settlement,
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import { categoryBreakdown } from '@/lib/insights'
import { useEditingByExpense, useRealtime } from '@/lib/realtime-store'
import type { Viewer } from '@/lib/realtime-events'
import { Button } from '@/components/ui/button'
import { BalanceAmount } from '@/components/balance-amount'
import { CHART_BG, CHART_RING, PersonAvatar } from '@/components/person-avatar'
import { viewerPerson } from '@/components/presence-avatars'
import { ExpenseFormRow } from '@/components/add-expense-row'
import { TripInsights } from '@/components/trip-insights'
import {
  COL,
  LEDGER_ROW,
  LEDGER_ROW_STACKED,
  LedgerCard,
  LedgerFooterRow,
  LedgerHeaderRow,
  RowDeleteButton,
  RowEditButton,
  SheetHeader,
  Stat,
} from '@/components/ledger'

const DIRECTION_CAPTION = {
  up: 'gets back',
  down: 'owes',
  even: 'settled up',
} as const

export function OverviewSheet({
  tripId,
  data,
  balances,
  transfers,
  adding,
  onAdd,
  onCancelAdd,
  onUpdate,
  onDelete,
  onRecordSettlement,
  onRecordCustomPayment,
  onEditSettlement,
  onDeleteSettlement,
}: {
  tripId: string
  data: TripData
  balances: Record<string, number>
  transfers: Transfer[]
  adding: boolean
  onAdd: (e: Expense) => void
  onCancelAdd: () => void
  onUpdate: (e: Expense) => void
  onDelete: (id: string) => void
  onRecordSettlement: (t: Transfer) => void
  onRecordCustomPayment: () => void
  onEditSettlement: (s: Settlement) => void
  onDeleteSettlement: (id: string) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const { reportEditing } = useRealtime()
  const editingByExpense = useEditingByExpense(tripId)
  const total = tripTotal(data)
  // The toolbar already carries the trip total, the entry count and the head
  // count, so the header answers what it cannot: how much of this is still
  // outstanding, and where the money went. Creditors only — summing every
  // balance is always zero, and summing debtors is the same figure negated.
  const unsettled = round2(
    Object.values(balances).reduce((sum, b) => sum + Math.max(b, 0), 0),
  )
  const topCategory = categoryBreakdown(data)[0]?.category

  // Announce which row this user has open; cleared on close or unmount.
  // Keystrokes then stream through onDraftChange below.
  const openRow = adding ? 'new' : editingId
  useEffect(() => {
    if (!openRow) return
    reportEditing(tripId, { expenseId: openRow, field: 'description', drafts: {} })
    return () => reportEditing(tripId, null)
  }, [openRow, tripId, reportEditing])

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="Overview"
        subtitle="Every shared expense for the trip, split between the tagged travelers."
      >
        <Stat label="Unsettled" value={formatMoney(unsettled, data.currencyCode)} />
        <Stat label="Transfers" value={String(transfers.length)} />
        <Stat label="Top category" value={topCategory ?? '—'} />
      </SheetHeader>

      {/* Ledger */}
      <LedgerCard>
        <LedgerHeaderRow>
          <span className={COL.date}>Date</span>
          <span className="flex-1">Description</span>
          <span className={COL.payer}>Paid by</span>
          <span className={COL.mid}>Category</span>
          <span className={COL.wide}>Split</span>
          <span className={COL.money}>Amount</span>
          <span className={COL.actions} />
        </LedgerHeaderRow>

        {adding && (
          <ExpenseFormRow
            data={data}
            onSave={onAdd}
            onCancel={onCancelAdd}
            onDraftChange={(drafts, field) =>
              reportEditing(tripId, { expenseId: 'new', field, drafts })
            }
          />
        )}

        {/* Someone else is composing a new expense: their draft, live. */}
        {(editingByExpense.get('new') ?? []).map((viewer) => (
          <RemoteDraftRow key={viewer.clientId} data={data} viewer={viewer} />
        ))}

        {data.expenses.length === 0 && !adding && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No expenses yet. Add your first one to start splitting.
          </p>
        )}

        {data.expenses.map((e) =>
          e.id === editingId ? (
            <ExpenseFormRow
              key={e.id}
              data={data}
              initial={e}
              onSave={(updated) => {
                onUpdate(updated)
                setEditingId(null)
              }}
              onCancel={() => setEditingId(null)}
              onDraftChange={(drafts, field) =>
                reportEditing(tripId, { expenseId: e.id, field, drafts })
              }
            />
          ) : (
            <ExpenseRow
              key={e.id}
              data={data}
              expense={e}
              editor={editingByExpense.get(e.id)?.[0]}
              onEdit={() => setEditingId(e.id)}
              onDelete={onDelete}
            />
          ),
        )}

        <LedgerFooterRow>
          <span className="flex-1 font-semibold text-foreground">
            Total spent
          </span>
          <span
            className={cn(
              COL.money,
              'font-mono text-base font-semibold tabular-nums text-foreground',
            )}
          >
            {formatMoney(total, data.currencyCode)}
          </span>
          <span className={COL.actions} />
        </LedgerFooterRow>
      </LedgerCard>

      {/* Balances */}
      <SheetHeading title="Balances" className="mt-8" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data.people.map((p) => {
          const net = round2(balances[p.id] ?? 0)
          return (
            <div
              key={p.id}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="flex items-center gap-2">
                <PersonAvatar person={p} size="sm" />
                <span className="truncate text-sm font-medium text-foreground">
                  {p.name}
                </span>
              </div>
              <BalanceAmount
                amount={net}
                currency={data.currencyCode}
                className="mt-2 block text-lg font-semibold"
              />
              <div className="text-[11px] text-muted-foreground">
                {DIRECTION_CAPTION[balanceDirection(net)]}
              </div>
            </div>
          )
        })}
      </div>

      {/* Insights */}
      {data.expenses.length > 0 && (
        <>
          <SheetHeading title="Insights" className="mt-8" />
          <TripInsights data={data} />
        </>
      )}

      {/* Settlement plan */}
      <div className="mt-8 flex items-start justify-between gap-2">
        <SheetHeading title="Settle up" />
        <Button
          variant="outline"
          size="sm"
          onClick={onRecordCustomPayment}
          className="gap-1"
          title="Record a payment between any two people"
        >
          <Plus className="size-3.5" aria-hidden />
          Record a payment
        </Button>
      </div>
      <LedgerCard>
        {transfers.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Everyone is squared up. Nothing to settle.
          </p>
        ) : (
          transfers.map((t) => {
            const from = personById(data, t.from)
            const to = personById(data, t.to)
            if (!from || !to) return null
            return (
              <div
                key={`${t.from}-${t.to}`}
                className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
              >
                <div className="flex items-center gap-2">
                  <PersonAvatar person={from} size="sm" />
                  <span className="font-medium text-foreground">
                    {from.name}
                  </span>
                </div>
                <ArrowRight
                  className="size-4 text-muted-foreground"
                  aria-hidden
                />
                <div className="flex items-center gap-2">
                  <PersonAvatar person={to} size="sm" />
                  <span className="font-medium text-foreground">{to.name}</span>
                </div>
                <span className="ml-auto font-mono font-semibold tabular-nums text-primary">
                  {formatMoney(t.amount, data.currencyCode)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onRecordSettlement(t)}
                  className="gap-1"
                  title={`Record that ${from.name} paid ${to.name}`}
                >
                  <HandCoins className="size-3.5" aria-hidden />
                  Mark paid
                </Button>
              </div>
            )
          })
        )}
      </LedgerCard>

      {/* Recorded payments */}
      {data.settlements.length > 0 && (
        <>
          <SheetHeading
            title="Payments"
            subtitle="Settle-up payments already recorded. Balances above account for these."
            className="mt-8"
          />
          <LedgerCard>
            {data.settlements.map((s) => {
              const from = personById(data, s.from)
              const to = personById(data, s.to)
              if (!from || !to) return null
              return (
                <div
                  key={s.id}
                  className="group flex items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
                >
                  <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
                    {formatDate(s.date)}
                  </span>
                  <div className="flex items-center gap-2">
                    <PersonAvatar person={from} size="sm" />
                    <span className="font-medium text-foreground">
                      {from.name}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">paid</span>
                  <div className="flex items-center gap-2">
                    <PersonAvatar person={to} size="sm" />
                    <span className="font-medium text-foreground">{to.name}</span>
                  </div>
                  {s.note && (
                    <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                      {s.note}
                    </span>
                  )}
                  <span className="ml-auto font-mono tabular-nums text-foreground">
                    {formatMoney(s.amount, data.currencyCode)}
                  </span>
                  <RowEditButton
                    label={`Edit payment from ${from.name} to ${to.name}`}
                    onClick={() => onEditSettlement(s)}
                  />
                  <RowDeleteButton
                    label={`Delete payment from ${from.name} to ${to.name}`}
                    onClick={() => onDeleteSettlement(s.id)}
                  />
                </div>
              )
            })}
          </LedgerCard>
        </>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        Balances include equal splits from this sheet, person-to-person charges
        from the individual tabs, and recorded settle-up payments.
      </p>
    </div>
  )
}

/** Formats a live amount draft, falling back to the raw text mid-keystroke. */
function draftMoney(draft: string, currency: string): string {
  const n = Number.parseFloat(draft)
  return Number.isNaN(n) ? draft || '…' : formatMoney(n, currency)
}

/** "✎ Alice" pill in the editor's member color. */
function EditingChip({ person }: { person: Person }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-white',
        CHART_BG[person.color],
      )}
    >
      <Pencil className="size-2.5" aria-hidden />
      {person.name}
    </span>
  )
}

/**
 * Another member's not-yet-saved expense, rendered live from their presence
 * drafts. Read-only; it becomes a real row when they hit Add.
 */
function RemoteDraftRow({ data, viewer }: { data: TripData; viewer: Viewer }) {
  const person = viewerPerson(data, viewer)
  const drafts = viewer.editing?.drafts ?? {}
  return (
    <div
      className={cn(
        'flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm ring-1 ring-inset last:border-b-0 sm:px-4',
        CHART_RING[person.color],
      )}
    >
      <span className={cn(COL.date, 'hidden font-mono text-xs text-muted-foreground sm:block')}>
        {drafts.date ? formatDate(drafts.date) : ''}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className={cn('truncate', drafts.description ? 'text-foreground' : 'italic text-muted-foreground')}>
          {drafts.description || 'New expense…'}
        </span>
        <EditingChip person={person} />
      </span>
      {drafts.paidBy && (
        <span className="hidden truncate text-xs text-muted-foreground md:inline">
          Paid {drafts.paidBy}
        </span>
      )}
      <span className={cn(COL.money, 'font-mono tabular-nums text-muted-foreground')}>
        {drafts.amount !== undefined ? draftMoney(drafts.amount, data.currencyCode) : ''}
      </span>
      <span className={COL.actions} />
    </div>
  )
}

function ExpenseRow({
  data,
  expense: e,
  editor,
  onEdit,
  onDelete,
}: {
  data: TripData
  expense: Expense
  /** Someone else editing this row right now; their drafts render live. */
  editor?: Viewer
  onEdit: () => void
  onDelete: (id: string) => void
}) {
  const payer = personById(data, e.paidBy)
  const editorPerson = editor ? viewerPerson(data, editor) : null
  const drafts = editor?.editing?.drafts ?? {}
  const description = drafts.description?.trim() ? drafts.description : e.description
  const date = drafts.date || e.date
  const category = drafts.category ?? e.category
  const payerName = drafts.paidBy ?? payer?.name
  const amountText =
    drafts.amount !== undefined
      ? draftMoney(drafts.amount, data.currencyCode)
      : formatMoney(e.amount, data.currencyCode)
  const participantNames = e.participants
    .map((id) => personById(data, id)?.name)
    .filter(Boolean)
    .join(', ')

  return (
    <div
      data-expense-id={e.id}
      className={cn(
        'group border-b border-border text-sm transition-colors last:border-b-0 hover:bg-muted/40',
        editorPerson && cn('ring-1 ring-inset', CHART_RING[editorPerson.color]),
      )}
    >
      {/* Stacked two-line row on phones */}
      <div className={LEDGER_ROW_STACKED}>
        <div className="flex items-center gap-3">
          <span className="flex-1 truncate font-medium text-foreground">
            {description}
          </span>
          {editorPerson && <EditingChip person={editorPerson} />}
          <span className="font-mono tabular-nums text-foreground">
            {amountText}
          </span>
          <RowEditButton label={`Edit ${e.description}`} onClick={onEdit} />
          <RowDeleteButton
            label={`Delete ${e.description}`}
            onClick={() => onDelete(e.id)}
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{formatDate(date)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{payerName}</span>
          <span aria-hidden>·</span>
          <span>{category}</span>
        </div>
      </div>

      {/* Single-line column row on sm+ */}
      <div className={LEDGER_ROW}>
        <span className={cn(COL.date, 'font-mono text-xs text-muted-foreground')}>
          {formatDate(date)}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate font-medium text-foreground">
            {description}
          </span>
          {editorPerson && <EditingChip person={editorPerson} />}
        </span>
        <span className={cn(COL.payer, 'flex items-center gap-1.5')}>
          {payer && !drafts.paidBy && <PersonAvatar person={payer} size="sm" />}
          <span className="hidden truncate text-xs text-muted-foreground lg:inline">
            {payerName}
          </span>
        </span>
        <span className={COL.mid}>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
            {category}
          </span>
        </span>
        <span className={cn(COL.wide, 'lg:flex lg:-space-x-1')}>
          <span className="sr-only">Split between {participantNames}</span>
          {data.people.map((p) => (
            <PersonAvatar
              key={p.id}
              person={p}
              size="sm"
              faded={!e.participants.includes(p.id)}
              className="ring-2 ring-card"
            />
          ))}
        </span>
        <span className={cn(COL.money, 'font-mono tabular-nums text-foreground')}>
          {amountText}
        </span>
        <span className={cn(COL.actions, 'flex items-center justify-end gap-1')}>
          <RowEditButton label={`Edit ${e.description}`} onClick={onEdit} />
          <RowDeleteButton
            label={`Delete ${e.description}`}
            onClick={() => onDelete(e.id)}
          />
        </span>
      </div>
    </div>
  )
}

function SheetHeading({
  title,
  subtitle,
  className,
}: {
  title: string
  subtitle?: string
  className?: string
}) {
  return (
    <div className={cn('mb-3', className)}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
      )}
    </div>
  )
}
