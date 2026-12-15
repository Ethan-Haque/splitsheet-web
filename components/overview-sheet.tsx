'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, HandCoins, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  balanceDirection,
  DIRECTION_CAPTION,
  formatMoney,
  personById,
  round2,
  tripTotal,
  type Expense,
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import type { Category } from '@/lib/expense-data'
import { useEditingByExpense, useRealtime } from '@/lib/realtime-store'
import { useCurrentUser } from '@/lib/auth-store'
import { useCan } from '@/lib/trip-role'
import { useCommentCounts } from '@/lib/comments-store'
import { Button } from '@/components/ui/button'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'
import { ExpenseFormRow } from '@/components/add-expense-row'
import { ExpenseRow, RemoteDraftRow } from '@/components/expense-row'
import { LedgerFilterBar } from '@/components/ledger-filter-bar'
import {
  DEFAULT_SORT,
  EMPTY_FILTER,
  filterExpenses,
  isActiveFilter,
  sortExpenses,
  type LedgerFilter,
  type LedgerSort,
} from '@/lib/ledger-filter'
import { TripInsights } from '@/components/trip-insights'
import { BudgetProgress } from '@/components/budget-progress'
import { PaymentList, type PaymentActions } from '@/components/payment-row'
import { PositionHeader } from '@/components/position-header'
import { TransferAssist } from '@/components/transfer-assist'
import {
  COL,
  Caption,
  Cell,
  LedgerCard,
  LedgerFooterRow,
  LedgerHeaderRow,
} from '@/components/ledger'

export function OverviewSheet({
  tripId,
  data,
  balances,
  transfers,
  budget,
  categoryBudgets,
  startDate,
  endDate,
  adding,
  onAdd,
  onCancelAdd,
  onUpdate,
  onDelete,
  onRecordSettlement,
  onRecordCustomPayment,
  paymentActions,
}: {
  tripId: string
  data: TripData
  balances: Record<string, number>
  transfers: Transfer[]
  /** Overall trip budget; drives the budget card when set. */
  budget?: number | null
  categoryBudgets?: Partial<Record<Category, number>>
  /** Trip dates, for the budget pace chip. */
  startDate: string
  endDate: string
  adding: boolean
  onAdd: (e: Expense) => void
  onCancelAdd: () => void
  onUpdate: (e: Expense) => void
  onDelete: (id: string) => void
  onRecordSettlement: (t: Transfer) => void
  onRecordCustomPayment: () => void
  paymentActions: PaymentActions
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [filter, setFilter] = useState<LedgerFilter>(EMPTY_FILTER)
  const [sort, setSort] = useState<LedgerSort>(DEFAULT_SORT)
  const { reportEditing } = useRealtime()
  const editingByExpense = useEditingByExpense(tripId)
  const currentUserId = useCurrentUser().id
  const commentCounts = useCommentCounts(tripId)
  const canEdit = useCan('edit')
  const canModerate = useCan('manage')
  const total = tripTotal(data)

  // A view over the ledger only: balances, budget, insights and the settle-up
  // plan below always read the full `data`, never this filtered subset.
  const filtering = isActiveFilter(filter)
  const visible = useMemo(
    () => sortExpenses(filterExpenses(data.expenses, filter), sort),
    [data.expenses, filter, sort],
  )
  const visibleTotal = useMemo(
    () => round2(visible.reduce((sum, e) => sum + e.amount, 0)),
    [visible],
  )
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
      <PositionHeader
        data={data}
        balances={balances}
        transfers={transfers}
        onRecordSettlement={onRecordSettlement}
      />

      {data.expenses.length > 0 && (
        <LedgerFilterBar
          people={data.people}
          filter={filter}
          onFilterChange={setFilter}
          sort={sort}
          onSortChange={setSort}
          shown={visible.length}
          total={data.expenses.length}
        />
      )}
      <LedgerCard label="Expenses">
        <LedgerHeaderRow>
          <Caption className={COL.date}>Date</Caption>
          <Caption className="flex-1">Description</Caption>
          <Caption className={COL.payer}>Paid by</Caption>
          <Caption className={COL.mid}>Category</Caption>
          <Caption className={COL.wide}>Split</Caption>
          <Caption className={COL.money}>Amount</Caption>
          <Caption className={COL.actions} />
        </LedgerHeaderRow>

        {adding && canEdit && (
          <ExpenseFormRow
            tripId={tripId}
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
            {canEdit
              ? 'No expenses yet. Add your first one to start splitting.'
              : 'No expenses yet.'}
          </p>
        )}

        {data.expenses.length > 0 && visible.length === 0 && !adding && (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
            No expenses match these filters.
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilter(EMPTY_FILTER)}
            >
              Clear filters
            </Button>
          </div>
        )}

        {visible.map((e) =>
          e.id === editingId && canEdit ? (
            <ExpenseFormRow
              key={e.id}
              tripId={tripId}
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
              tripId={tripId}
              data={data}
              expense={e}
              editor={editingByExpense.get(e.id)?.[0]}
              commentCount={commentCounts[e.id] ?? 0}
              currentUserId={currentUserId}
              canModerate={canModerate}
              onEdit={() => setEditingId(e.id)}
              onDelete={onDelete}
            />
          ),
        )}

        <LedgerFooterRow>
          <Cell className="flex flex-1 flex-col">
            <span className="font-semibold text-foreground">Total spent</span>
            {filtering && (
              <span className="text-[11px] font-normal text-muted-foreground">
                {visible.length} of {data.expenses.length} shown ·{' '}
                {formatMoney(visibleTotal, data.currencyCode)}
              </span>
            )}
          </Cell>
          <Cell
            className={cn(
              COL.money,
              'font-mono text-base font-semibold tabular-nums text-foreground',
            )}
          >
            {formatMoney(total, data.currencyCode)}
          </Cell>
          <Cell className={COL.actions} />
        </LedgerFooterRow>
      </LedgerCard>

      <div
        id="settle-up"
        className="mt-8 flex scroll-mt-24 items-start justify-between gap-2"
      >
        <SheetHeading title="Settle up" />
        {canEdit && (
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
        )}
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
                {canEdit && (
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
                )}
                <TransferAssist tripId={tripId} data={data} transfer={t} />
              </div>
            )
          })
        )}
      </LedgerCard>

      <SheetHeading title="Balances" className="mt-8" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {data.people.map((p) => {
          const net = round2(balances[p.id] ?? 0)
          const isMe = p.userId === currentUserId
          return (
            <div
              key={p.id}
              className={cn(
                'flex items-center gap-2 rounded-lg border bg-card px-3 py-2.5',
                isMe ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border',
              )}
            >
              <PersonAvatar person={p} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-foreground">
                  {p.name}
                  {isMe && (
                    <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                      you
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {DIRECTION_CAPTION[balanceDirection(net)]}
                </div>
              </div>
              <BalanceAmount
                amount={net}
                currency={data.currencyCode}
                className="text-sm font-semibold"
              />
            </div>
          )
        })}
      </div>

      {data.settlements.length > 0 && (
        <>
          <SheetHeading
            title="Payments"
            subtitle="Settle-up payments already recorded. Balances above count them, except any marked not received."
            className="mt-8"
          />
          <PaymentList
            id="trip-payments"
            data={data}
            payments={data.settlements}
            actions={paymentActions}
          />
        </>
      )}

      {(budget || (categoryBudgets && Object.keys(categoryBudgets).length > 0)) && (
        <>
          <SheetHeading title="Budget" className="mt-8" />
          <BudgetProgress
            data={data}
            budget={budget}
            categoryBudgets={categoryBudgets}
            startDate={startDate}
            endDate={endDate}
          />
        </>
      )}

      {data.expenses.length > 0 && (
        <>
          <SheetHeading title="Insights" className="mt-8" />
          <TripInsights data={data} />
        </>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        Balances include equal splits from this sheet, person-to-person charges
        from the individual tabs, and recorded settle-up payments.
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
