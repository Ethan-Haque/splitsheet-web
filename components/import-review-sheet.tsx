'use client'

import { useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  CATEGORIES,
  formatDate,
  formatMoney,
  round2,
  uid,
  type Category,
  type Expense,
  type TripData,
} from '@/lib/expense-data'
import { useCurrentUser } from '@/lib/auth-store'
import {
  duplicateKey,
  type StatementParseResult,
  type StatementRow,
} from '@/lib/csv-import'
import { CHART_BG } from '@/components/person-avatar'
import {
  COL,
  LedgerCard,
  LedgerFooterRow,
  LedgerHeaderRow,
  SheetHeader,
  Stat,
} from '@/components/ledger'

const SELECT_CLASS =
  'rounded-sm border border-input bg-card px-2 py-1 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring'

export function ImportReviewSheet({
  data,
  result,
  onConfirm,
  onCancel,
}: {
  data: TripData
  result: StatementParseResult
  onConfirm: (expenses: Expense[]) => void | Promise<void>
  onCancel: () => void
}) {
  if (!result.ok || result.rows.length === 0) {
    return (
      <EmptyReview
        message={
          result.ok
            ? 'No importable charges found in that file.'
            : result.error
        }
        onCancel={onCancel}
      />
    )
  }
  return (
    <Review
      data={data}
      rows={result.rows}
      skipped={result.skipped}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}

function EmptyReview({
  message,
  onCancel,
}: {
  message: string
  onCancel: () => void
}) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader title="Review import" subtitle="Nothing to import." />
      <LedgerCard>
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          {message}
        </p>
      </LedgerCard>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={onCancel} className="gap-1">
          <X className="size-4" aria-hidden />
          Close
        </Button>
      </div>
    </div>
  )
}

function Review({
  data,
  rows,
  skipped,
  onConfirm,
  onCancel,
}: {
  data: TripData
  rows: StatementRow[]
  skipped: number
  onConfirm: (expenses: Expense[]) => void | Promise<void>
  onCancel: () => void
}) {
  const existingKeys = useMemo(
    () =>
      new Set(
        data.expenses.map((e) => duplicateKey(e.date, e.description, e.amount)),
      ),
    [data.expenses],
  )
  const duplicate = useMemo(
    () =>
      rows.map((r) =>
        existingKeys.has(duplicateKey(r.date, r.description, r.amount)),
      ),
    [rows, existingKeys],
  )

  const [checked, setChecked] = useState<boolean[]>(() =>
    rows.map(
      (r) => !existingKeys.has(duplicateKey(r.date, r.description, r.amount)),
    ),
  )
  const [categories, setCategories] = useState<Category[]>(() =>
    rows.map((r) => r.category),
  )
  const user = useCurrentUser()
  const [paidBy, setPaidBy] = useState(
    () =>
      data.people.find((p) => p.userId === user.id)?.id ??
      data.people[0]?.id ??
      '',
  )
  const [participants, setParticipants] = useState<string[]>(
    data.people.map((p) => p.id),
  )

  const [saving, setSaving] = useState(false)

  const selectedCount = checked.filter(Boolean).length
  const allSelected = selectedCount === rows.length
  const selectedTotal = round2(
    rows.reduce((sum, r, i) => (checked[i] ? sum + r.amount : sum), 0),
  )
  const valid = selectedCount > 0 && participants.length > 0 && paidBy !== ''

  function setRowChecked(index: number, on: boolean) {
    setChecked((prev) => prev.map((c, i) => (i === index ? on : c)))
  }
  function setRowCategory(index: number, category: Category) {
    setCategories((prev) => prev.map((c, i) => (i === index ? category : c)))
  }
  function toggleParticipant(id: string) {
    setParticipants((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  async function confirm() {
    if (!valid || saving) return
    setSaving(true)
    try {
      await onConfirm(
        rows.flatMap((r, i) =>
          checked[i]
            ? [
                {
                  id: uid('e'),
                  date: r.date,
                  description: r.description,
                  category: categories[i],
                  paidBy,
                  amount: r.amount,
                  participants,
                  splitMode: 'equal' as const,
                },
              ]
            : [],
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="Review import"
        subtitle="Uncheck anything that isn't a shared trip expense, then import."
      >
        <Stat label="Charges found" value={String(rows.length)} />
        <Stat label="Selected" value={String(selectedCount)} />
        <Stat
          label="Selected total"
          value={formatMoney(selectedTotal, data.currencyCode)}
        />
      </SheetHeader>

      {/* Batch settings applied to every imported expense */}
      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-sm border border-input bg-card px-2 py-1.5 text-xs">
            <span className="text-muted-foreground">Paid</span>
            <select
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              className="bg-transparent text-foreground outline-none"
              aria-label="Paid by"
            >
              {data.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs text-muted-foreground">Split between</span>
          {data.people.map((p) => {
            const on = participants.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleParticipant(p.id)}
                aria-pressed={on}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium transition-colors',
                  on
                    ? 'border-transparent bg-primary/10 text-foreground'
                    : 'border-input text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    CHART_BG[p.color],
                    !on && 'opacity-30',
                  )}
                  aria-hidden
                />
                {p.name}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Applied to every imported expense. Categories can be adjusted per
          row below.
        </p>
      </div>

      <LedgerCard>
        <LedgerHeaderRow>
          <span className={cn(COL.gutter, 'flex items-center')}>
            <input
              type="checkbox"
              aria-label="Select all charges"
              className="size-4 accent-primary"
              checked={allSelected}
              ref={(el) => {
                if (el) el.indeterminate = selectedCount > 0 && !allSelected
              }}
              onChange={(e) =>
                setChecked(rows.map(() => e.target.checked))
              }
            />
          </span>
          <span className={COL.date}>Date</span>
          <span className="flex-1">Description</span>
          <span className="w-28 shrink-0">Category</span>
          <span className={COL.money}>Amount</span>
        </LedgerHeaderRow>

        {rows.map((r, i) => {
          const on = checked[i]
          return (
            <div
              key={i}
              className="border-b border-border text-sm transition-colors last:border-b-0 hover:bg-muted/40"
            >
              {/* Stacked two-line row on phones */}
              <div className="flex flex-col gap-1 px-3 py-2.5 sm:hidden">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Include ${r.description}`}
                    className="size-4 shrink-0 accent-primary"
                    checked={on}
                    onChange={(e) => setRowChecked(i, e.target.checked)}
                  />
                  <span
                    className={cn(
                      'flex-1 truncate font-medium text-foreground',
                      !on && 'opacity-50',
                    )}
                  >
                    {r.description}
                  </span>
                  <span
                    className={cn(
                      'font-mono tabular-nums text-foreground',
                      !on && 'opacity-50',
                    )}
                  >
                    {formatMoney(r.amount, data.currencyCode)}
                  </span>
                </div>
                <div className="flex items-center gap-2 pl-7 text-xs text-muted-foreground">
                  <span className="font-mono">{formatDate(r.date)}</span>
                  {r.subDescription && (
                    <span className="truncate">{r.subDescription}</span>
                  )}
                  {duplicate[i] && <DuplicateBadge />}
                  <select
                    value={categories[i]}
                    onChange={(e) =>
                      setRowCategory(i, e.target.value as Category)
                    }
                    aria-label={`Category for ${r.description}`}
                    className={cn(SELECT_CLASS, 'ml-auto shrink-0')}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Single-line column row on sm+ */}
              <div className="hidden items-center gap-3 px-3 py-2 sm:flex sm:px-4">
                <span className={cn(COL.gutter, 'flex items-center')}>
                  <input
                    type="checkbox"
                    aria-label={`Include ${r.description}`}
                    className="size-4 accent-primary"
                    checked={on}
                    onChange={(e) => setRowChecked(i, e.target.checked)}
                  />
                </span>
                <span
                  className={cn(
                    COL.date,
                    'font-mono text-xs text-muted-foreground',
                  )}
                >
                  {formatDate(r.date)}
                </span>
                <span
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-2',
                    !on && 'opacity-50',
                  )}
                >
                  <span className="truncate font-medium text-foreground">
                    {r.description}
                  </span>
                  {r.subDescription && (
                    <span className="hidden truncate text-xs text-muted-foreground lg:inline">
                      {r.subDescription}
                    </span>
                  )}
                  {duplicate[i] && <DuplicateBadge />}
                </span>
                <span className="w-28 shrink-0">
                  <select
                    value={categories[i]}
                    onChange={(e) =>
                      setRowCategory(i, e.target.value as Category)
                    }
                    aria-label={`Category for ${r.description}`}
                    className={cn(SELECT_CLASS, 'w-full')}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </span>
                <span
                  className={cn(
                    COL.money,
                    'font-mono tabular-nums text-foreground',
                    !on && 'opacity-50',
                  )}
                >
                  {formatMoney(r.amount, data.currencyCode)}
                </span>
              </div>
            </div>
          )
        })}

        <LedgerFooterRow>
          <span className="flex-1 font-semibold text-foreground">
            {selectedCount} of {rows.length} selected
          </span>
          <span
            className={cn(
              COL.money,
              'font-mono text-base font-semibold tabular-nums text-foreground',
            )}
          >
            {formatMoney(selectedTotal, data.currencyCode)}
          </span>
        </LedgerFooterRow>
      </LedgerCard>

      {skipped > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {skipped} {skipped === 1 ? 'row' : 'rows'} couldn&apos;t be read and{' '}
          {skipped === 1 ? 'was' : 'were'} skipped.
        </p>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} className="gap-1">
          <X className="size-4" aria-hidden />
          Cancel
        </Button>
        <Button
          size="sm"
          onClick={confirm}
          disabled={!valid || saving}
          className="gap-1"
        >
          <Check className="size-4" aria-hidden />
          {saving
            ? 'Importing…'
            : `Import ${selectedCount} ${selectedCount === 1 ? 'expense' : 'expenses'}`}
        </Button>
      </div>
    </div>
  )
}

function DuplicateBadge() {
  return (
    <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
      duplicate?
    </span>
  )
}
