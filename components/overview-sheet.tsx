'use client'

import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  balanceDirection,
  formatDate,
  formatMoney,
  personById,
  round2,
  tripTotal,
  type Expense,
  type Settlement,
  type TripData,
} from '@/lib/expense-data'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'
import { ExpenseFormRow } from '@/components/add-expense-row'
import {
  COL,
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

/** Row tail holding the edit + delete buttons; wider than the shared COL.gutter. */
const ACTIONS_GUTTER = 'w-13 shrink-0'

export function OverviewSheet({
  data,
  balances,
  settlements,
  adding,
  onAdd,
  onCancelAdd,
  onUpdate,
  onDelete,
}: {
  data: TripData
  balances: Record<string, number>
  settlements: Settlement[]
  adding: boolean
  onAdd: (e: Expense) => void
  onCancelAdd: () => void
  onUpdate: (e: Expense) => void
  onDelete: (id: string) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const total = tripTotal(data)
  const perPerson = data.people.length
    ? round2(total / data.people.length)
    : 0

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="Overview"
        subtitle="Every shared expense for the trip, split equally between the tagged travelers."
      >
        <Stat label="Total spent" value={formatMoney(total, data.currency)} />
        <Stat label="Per person" value={formatMoney(perPerson, data.currency)} />
        <Stat label="Entries" value={String(data.expenses.length)} />
      </SheetHeader>

      {/* Ledger */}
      <LedgerCard>
        <LedgerHeaderRow>
          <span className={COL.date}>Date</span>
          <span className="flex-1">Description</span>
          <span className="hidden w-24 shrink-0 md:block">Category</span>
          <span className={COL.payer}>Paid by</span>
          <span className="hidden w-28 shrink-0 lg:block">Split</span>
          <span className={COL.money}>Amount</span>
          <span className={ACTIONS_GUTTER} />
        </LedgerHeaderRow>

        {adding && (
          <ExpenseFormRow data={data} onSave={onAdd} onCancel={onCancelAdd} />
        )}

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
            />
          ) : (
            <ExpenseRow
              key={e.id}
              data={data}
              expense={e}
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
            {formatMoney(total, data.currency)}
          </span>
          <span className={ACTIONS_GUTTER} />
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
                currency={data.currency}
                className="mt-2 block text-lg font-semibold"
              />
              <div className="text-[11px] text-muted-foreground">
                {DIRECTION_CAPTION[balanceDirection(net)]}
              </div>
            </div>
          )
        })}
      </div>

      {/* Settlement plan */}
      <SheetHeading title="Settle up" className="mt-8" />
      <LedgerCard>
        {settlements.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Everyone is squared up. Nothing to settle.
          </p>
        ) : (
          settlements.map((s) => {
            const from = personById(data, s.from)
            const to = personById(data, s.to)
            if (!from || !to) return null
            return (
              <div
                key={`${s.from}-${s.to}`}
                className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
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
                  {formatMoney(s.amount, data.currency)}
                </span>
              </div>
            )
          })
        )}
      </LedgerCard>

      <p className="mt-3 text-xs text-muted-foreground">
        Balances include equal splits from this sheet plus any person-to-person
        charges added on the individual tabs.
      </p>
    </div>
  )
}

function ExpenseRow({
  data,
  expense: e,
  onEdit,
  onDelete,
}: {
  data: TripData
  expense: Expense
  onEdit: () => void
  onDelete: (id: string) => void
}) {
  const payer = personById(data, e.paidBy)
  const participantNames = e.participants
    .map((id) => personById(data, id)?.name)
    .filter(Boolean)
    .join(', ')

  return (
    <div className="group border-b border-border text-sm transition-colors last:border-b-0 hover:bg-muted/40">
      {/* Stacked two-line row on phones */}
      <div className="flex flex-col gap-0.5 px-3 py-2.5 sm:hidden">
        <div className="flex items-center gap-3">
          <span className="flex-1 truncate font-medium text-foreground">
            {e.description}
          </span>
          <span className="font-mono tabular-nums text-foreground">
            {formatMoney(e.amount, data.currency)}
          </span>
          <RowEditButton label={`Edit ${e.description}`} onClick={onEdit} />
          <RowDeleteButton
            label={`Delete ${e.description}`}
            onClick={() => onDelete(e.id)}
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{formatDate(e.date)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{payer?.name}</span>
          <span aria-hidden>·</span>
          <span>{e.category}</span>
        </div>
      </div>

      {/* Single-line column row on sm+ */}
      <div className="hidden items-center gap-3 px-3 py-2.5 sm:flex sm:px-4">
        <span className={cn(COL.date, 'font-mono text-xs text-muted-foreground')}>
          {formatDate(e.date)}
        </span>
        <span className="flex-1 truncate font-medium text-foreground">
          {e.description}
        </span>
        <span className="hidden w-24 shrink-0 md:block">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
            {e.category}
          </span>
        </span>
        <span className={cn(COL.payer, 'flex items-center gap-1.5')}>
          {payer && <PersonAvatar person={payer} size="sm" />}
          <span className="hidden truncate text-xs text-muted-foreground lg:inline">
            {payer?.name}
          </span>
        </span>
        <span className="hidden w-28 shrink-0 lg:flex lg:-space-x-1">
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
          {formatMoney(e.amount, data.currency)}
        </span>
        <span className={cn(ACTIONS_GUTTER, 'flex items-center justify-end gap-1')}>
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
