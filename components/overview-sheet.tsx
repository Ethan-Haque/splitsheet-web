'use client'

import { useState } from 'react'
import { ArrowRight, HandCoins, Plus } from 'lucide-react'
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
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import { Button } from '@/components/ui/button'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'
import { ExpenseFormRow } from '@/components/add-expense-row'
import { TripInsights } from '@/components/trip-insights'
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
  const total = tripTotal(data)
  const perPerson = data.people.length
    ? round2(total / data.people.length)
    : 0

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="Overview"
        subtitle="Every shared expense for the trip, split between the tagged travelers."
      >
        <Stat label="Total spent" value={formatMoney(total, data.currencyCode)} />
        <Stat label="Per person" value={formatMoney(perPerson, data.currencyCode)} />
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
            {formatMoney(total, data.currencyCode)}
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
            {formatMoney(e.amount, data.currencyCode)}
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
          {formatMoney(e.amount, data.currencyCode)}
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
