'use client'

import { ArrowRight, Trash2 } from 'lucide-react'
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
import { AddExpenseRow } from '@/components/add-expense-row'

const DIRECTION_CAPTION = {
  up: 'gets back',
  down: 'owes',
  even: 'settled up',
} as const

export function OverviewSheet({
  data,
  balances,
  settlements,
  adding,
  onAdd,
  onCancelAdd,
  onDelete,
}: {
  data: TripData
  balances: Record<string, number>
  settlements: Settlement[]
  adding: boolean
  onAdd: (e: Expense) => void
  onCancelAdd: () => void
  onDelete: (id: string) => void
}) {
  const total = tripTotal(data)

  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-6 sm:py-6">
      <SheetHeading
        title="Overview"
        subtitle="Every shared expense for the trip, split equally between the tagged travelers."
      />

      {/* Ledger */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {/* Column header */}
        <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-4">
          <span className="w-12 shrink-0">Date</span>
          <span className="flex-1">Description</span>
          <span className="hidden w-24 shrink-0 md:block">Category</span>
          <span className="w-20 shrink-0">Paid by</span>
          <span className="hidden w-28 shrink-0 lg:block">Split</span>
          <span className="w-24 shrink-0 text-right">Amount</span>
          <span className="w-6 shrink-0" />
        </div>

        {adding && (
          <AddExpenseRow data={data} onAdd={onAdd} onCancel={onCancelAdd} />
        )}

        {data.expenses.length === 0 && !adding && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No expenses yet. Add your first one to start splitting.
          </p>
        )}

        {data.expenses.map((e) => {
          const payer = personById(data, e.paidBy)
          const participantNames = e.participants
            .map((id) => personById(data, id)?.name)
            .filter(Boolean)
            .join(', ')
          return (
            <div
              key={e.id}
              className="group flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm transition-colors last:border-b-0 hover:bg-muted/40 sm:px-4"
            >
              <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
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
              <span className="flex w-20 shrink-0 items-center gap-1.5">
                {payer && <PersonAvatar person={payer} size="sm" />}
                <span className="hidden truncate text-xs text-muted-foreground xl:inline">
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
              <span className="w-24 shrink-0 text-right font-mono tabular-nums text-foreground">
                {formatMoney(e.amount, data.currency)}
              </span>
              <button
                type="button"
                onClick={() => onDelete(e.id)}
                aria-label={`Delete ${e.description}`}
                className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>
          )
        })}

        {/* Totals footer */}
        <div className="flex items-center gap-3 border-t-2 border-border bg-muted/60 px-3 py-2.5 text-sm sm:px-4">
          <span className="flex-1 font-semibold text-foreground">
            Total spent
          </span>
          <span className="w-24 shrink-0 text-right font-mono text-base font-semibold tabular-nums text-foreground">
            {formatMoney(total, data.currency)}
          </span>
          <span className="w-6 shrink-0" />
        </div>
      </div>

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
      <div className="overflow-hidden rounded-lg border border-border bg-card">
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
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Balances include equal splits from this sheet plus any person-to-person
        charges added on the individual tabs.
      </p>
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
