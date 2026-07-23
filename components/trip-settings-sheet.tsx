'use client'

import { useState } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TripPatch } from '@/lib/api'
import { CATEGORIES, type Category } from '@/lib/expense-data'
import {
  COVER_GRADIENTS,
  CURRENCIES,
  type Trip,
  type TripStatus,
} from '@/lib/trips-data'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useErrorToast } from '@/components/ui/toast'
import { SheetHeader, Stat } from '@/components/ledger'

const STATUS_OPTIONS: { value: TripStatus; label: string; hint: string }[] = [
  { value: 'upcoming', label: 'Upcoming', hint: 'Trip has not started yet' },
  { value: 'active', label: 'Active', hint: 'Trip is underway or still being split' },
  { value: 'settled', label: 'Settled', hint: 'Everyone is squared up' },
]

/** Budget amounts round-trip through the form as strings, keyed by category. */
type CategoryDraft = Partial<Record<Category, string>>

function toCategoryDraft(caps?: Partial<Record<Category, number>>): CategoryDraft {
  const draft: CategoryDraft = {}
  for (const c of CATEGORIES) {
    const v = caps?.[c]
    if (v && v > 0) draft[c] = String(v)
  }
  return draft
}

/** Positive money parse rounded to cents, else null for empty/invalid input. */
function parseAmount(s: string): number | null {
  const n = Number.parseFloat(s)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

function toCategoryBudgets(draft: CategoryDraft): Partial<Record<Category, number>> {
  const out: Partial<Record<Category, number>> = {}
  for (const c of CATEGORIES) {
    const n = parseAmount(draft[c] ?? '')
    if (n !== null) out[c] = n
  }
  return out
}

export function TripSettingsSheet({
  data,
  canDelete,
  onSave,
  onDelete,
  onClose,
}: {
  data: Trip
  /** Deleting is owner-only; the server enforces it too. */
  canDelete: boolean
  onSave: (patch: TripPatch) => Promise<void>
  onDelete: () => Promise<void>
  onClose: () => void
}) {
  const [location, setLocation] = useState(data.location)
  const [startDate, setStartDate] = useState(data.startDate)
  const [endDate, setEndDate] = useState(data.endDate)
  const [status, setStatus] = useState<TripStatus>(data.status)
  const [cover, setCover] = useState(data.cover)
  const [currencyCode, setCurrencyCode] = useState(data.currencyCode)
  const [budget, setBudget] = useState(data.budget ? String(data.budget) : '')
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(() =>
    toCategoryDraft(data.categoryBudgets),
  )
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const toastError = useErrorToast()

  const parsedBudget = parseAmount(budget)
  const parsedCategories = toCategoryBudgets(categoryDraft)
  const budgetDirty =
    (parsedBudget ?? null) !== (data.budget ?? null) ||
    JSON.stringify(parsedCategories) !==
      JSON.stringify(toCategoryBudgets(toCategoryDraft(data.categoryBudgets)))

  const dirty =
    location !== data.location ||
    startDate !== data.startDate ||
    endDate !== data.endDate ||
    status !== data.status ||
    cover !== data.cover ||
    currencyCode !== data.currencyCode ||
    budgetDirty
  const datesValid = Boolean(startDate) && Boolean(endDate) && startDate <= endDate

  async function save() {
    if (!dirty || !datesValid || busy) return
    setBusy(true)
    try {
      await onSave({
        location,
        startDate,
        endDate,
        status,
        cover,
        currencyCode,
        budget: parsedBudget,
        categoryBudgets: parsedCategories,
      })
      onClose()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (busy) return
    const ok = await confirm({
      title: `Delete "${data.name}"?`,
      description:
        'Deletes the trip and all of its expenses for everyone. This cannot be undone.',
      confirmLabel: 'Delete trip',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await onDelete()
    } catch (err) {
      toastError(err)
      setBusy(false)
    }
  }

  const fieldClass =
    'rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring'

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader title="Trip settings" subtitle="Details, status, and cover.">
        <Stat label="Travelers" value={String(data.people.length)} />
        <Stat label="Entries" value={String(data.expenses.length)} />
      </SheetHeader>

      {/* Details */}
      <div className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Details
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Location
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Where to?"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Starts
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Ends
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Currency
            <select
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className={fieldClass}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.symbol}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!datesValid && (
          <p className="mt-2 text-xs text-destructive">
            The end date must be on or after the start date.
          </p>
        )}
      </div>

      {/* Status */}
      <div className="mt-4 rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Status
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatus(opt.value)}
              aria-pressed={status === opt.value}
              title={opt.hint}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                status === opt.value
                  ? 'border-transparent bg-primary/10 text-foreground'
                  : 'border-input text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Status drives the filters on your dashboard.
        </p>
      </div>

      {/* Budget */}
      <div className="mt-4 rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Budget
        </h3>
        <p className="mt-2 text-xs text-muted-foreground">
          Optional spending targets in {currencyCode}. Progress shows on the
          Overview. Leave blank to clear.
        </p>
        <label className="mt-3 flex max-w-xs flex-col gap-1 text-xs text-muted-foreground">
          Overall budget
          <div className={cn('flex items-center gap-1', fieldClass)}>
            <span className="text-muted-foreground">{data.currency}</span>
            <input
              inputMode="decimal"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="0.00"
              aria-label="Overall budget"
              className="w-full bg-transparent text-foreground outline-none"
            />
          </div>
        </label>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {CATEGORIES.map((c) => (
            <label
              key={c}
              className="flex flex-col gap-1 text-xs text-muted-foreground"
            >
              {c}
              <div className={cn('flex items-center gap-1', fieldClass)}>
                <span className="text-muted-foreground">{data.currency}</span>
                <input
                  inputMode="decimal"
                  value={categoryDraft[c] ?? ''}
                  onChange={(e) =>
                    setCategoryDraft((prev) => ({ ...prev, [c]: e.target.value }))
                  }
                  placeholder="0.00"
                  aria-label={`${c} budget`}
                  className="w-full bg-transparent text-foreground outline-none"
                />
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Cover */}
      <div className="mt-4 rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Cover
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {COVER_GRADIENTS.map((gradient) => (
            <button
              key={gradient}
              type="button"
              onClick={() => setCover(gradient)}
              aria-pressed={cover === gradient}
              aria-label="Trip cover"
              className={cn(
                'h-10 w-16 rounded-md transition-shadow',
                gradient,
                cover === gradient
                  ? 'ring-2 ring-ring ring-offset-2 ring-offset-card'
                  : 'hover:ring-2 hover:ring-border hover:ring-offset-2 hover:ring-offset-card',
              )}
            />
          ))}
        </div>
      </div>

      {/* Danger zone */}
      {canDelete && (
        <div className="mt-4 rounded-lg border border-destructive/40 bg-card p-4">
          <h3 className="text-[11px] font-medium uppercase tracking-wide text-destructive">
            Danger zone
          </h3>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Deletes the trip for everyone on it, expenses included.
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void remove()}
              className="gap-1 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete trip
            </Button>
          </div>
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose} className="gap-1">
          <X className="size-4" aria-hidden />
          Close
        </Button>
        <Button
          size="sm"
          onClick={() => void save()}
          disabled={!dirty || !datesValid || busy}
          className="gap-1"
        >
          <Check className="size-4" aria-hidden />
          Save changes
        </Button>
      </div>
    </div>
  )
}
