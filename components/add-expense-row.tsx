'use client'

import { useRef, useState } from 'react'
import { Check, Paperclip, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  CATEGORIES,
  formatDate,
  formatMoney,
  round2,
  uid,
  type Category,
  type Expense,
  type SplitMode,
  type TripData,
} from '@/lib/expense-data'
import { api, assetUrl } from '@/lib/api'
import { MoneyInput, submitKeys } from '@/components/money-input'
import { CHART_BG, PersonAvatar } from '@/components/person-avatar'
import { useErrorToast } from '@/components/ui/toast'
import { COL } from '@/components/ledger'

const DEFAULT_CATEGORY: Category = 'Food'

/**
 * Borderless in-row input: the edit row must keep the exact geometry of the
 * read-only row, so fields carry no box chrome — just a focus ring.
 */
const CELL_INPUT =
  'rounded-sm bg-transparent outline-none focus:ring-2 focus:ring-ring'

/** Keep in sync with the `duration-200` on the extras panel. */
const PANEL_ANIMATION_MS = 200

/** UI split modes; percent is stored as `shares` with weights of percent × 100. */
type UiSplitMode = 'equal' | 'shares' | 'percent' | 'exact'

const SPLIT_MODE_OPTIONS: { value: UiSplitMode; label: string; hint: string }[] = [
  { value: 'equal', label: 'Equal', hint: 'Everyone pays the same' },
  { value: 'shares', label: 'Shares', hint: 'Weight by whole shares (e.g. 2 : 1)' },
  { value: 'percent', label: '%', hint: 'Percentages that sum to 100' },
  { value: 'exact', label: 'Exact', hint: 'Type each person’s amount' },
]

type SplitResult =
  | { ok: true; splitMode: SplitMode; splits?: Record<string, number> }
  | { ok: false; error: string }

/** Validates the per-person inputs and compiles them to the stored shape. */
function buildSplit(
  mode: UiSplitMode,
  participants: string[],
  values: Record<string, string>,
  amount: number,
): SplitResult {
  if (mode === 'equal') return { ok: true, splitMode: 'equal' }

  const parsed: Record<string, number> = {}
  for (const id of participants) {
    const n = Number.parseFloat(values[id] ?? '')
    if (Number.isNaN(n)) return { ok: false, error: 'Fill in a value for everyone' }
    parsed[id] = n
  }

  if (mode === 'shares') {
    for (const id of participants) {
      if (!Number.isInteger(parsed[id]) || parsed[id]! < 1) {
        return { ok: false, error: 'Shares must be whole numbers of at least 1' }
      }
    }
    return { ok: true, splitMode: 'shares', splits: parsed }
  }

  if (mode === 'percent') {
    const splits: Record<string, number> = {}
    let totalUnits = 0
    for (const id of participants) {
      if (parsed[id]! <= 0) return { ok: false, error: 'Percentages must be above zero' }
      splits[id] = Math.round(parsed[id]! * 100)
      totalUnits += splits[id]!
    }
    if (totalUnits !== 10000) {
      const total = round2(participants.reduce((s, id) => s + parsed[id]!, 0))
      return { ok: false, error: `Percentages sum to ${total}%, not 100%` }
    }
    return { ok: true, splitMode: 'shares', splits }
  }

  // exact
  const splits: Record<string, number> = {}
  let totalCents = 0
  for (const id of participants) {
    if (parsed[id]! <= 0) return { ok: false, error: 'Amounts must be above zero' }
    splits[id] = round2(parsed[id]!)
    totalCents += Math.round(splits[id]! * 100)
  }
  const amountCents = Math.round(round2(amount) * 100)
  if (Number.isNaN(amount) || totalCents !== amountCents) {
    const diff = (amountCents - totalCents) / 100
    return {
      ok: false,
      error: Number.isNaN(amount)
        ? 'Enter the total amount first'
        : diff > 0
          ? `${round2(diff)} left to assign`
          : `${round2(-diff)} over the total`,
    }
  }
  return { ok: true, splitMode: 'exact', splits }
}

/** Even prefill strings whose parts sum exactly to `total` at 2 decimals. */
function evenParts(total: number, n: number): string[] {
  const totalCents = Math.round(round2(total) * 100)
  const base = Math.floor(totalCents / n)
  return Array.from({ length: n }, (_, i) =>
    ((base + (i < totalCents - base * n ? 1 : 0)) / 100).toFixed(2),
  )
}

/** Inline expense form row: adds a new expense, or edits `initial` if given. */
export function ExpenseFormRow({
  tripId,
  data,
  initial,
  onSave,
  onCancel,
  onDraftChange,
}: {
  tripId: string
  data: TripData
  initial?: Expense
  onSave: (e: Expense) => void
  onCancel: () => void
  /** Live-collaboration hook: every touched field so far, plus the one just typed in. */
  onDraftChange?: (drafts: Record<string, string>, field: string) => void
}) {
  const draftsRef = useRef<Record<string, string>>({})
  function reportDraft(field: string, value: string) {
    if (!onDraftChange) return
    draftsRef.current = { ...draftsRef.current, [field]: value }
    onDraftChange(draftsRef.current, field)
  }
  const today = new Date().toISOString().slice(0, 10)
  const [date, setDate] = useState(initial?.date ?? today)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState<Category>(
    initial?.category ?? DEFAULT_CATEGORY,
  )
  const [paidBy, setPaidBy] = useState(initial?.paidBy ?? data.people[0]?.id ?? '')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [participants, setParticipants] = useState<string[]>(
    initial?.participants ?? data.people.map((p) => p.id),
  )
  const [splitUi, setSplitUi] = useState<UiSplitMode>(
    initial && initial.splitMode !== 'equal' ? initial.splitMode : 'equal',
  )
  const [splitValues, setSplitValues] = useState<Record<string, string>>(() =>
    initial?.splits
      ? Object.fromEntries(
          Object.entries(initial.splits).map(([id, v]) => [id, String(v)]),
        )
      : {},
  )
  const [receiptUrl, setReceiptUrl] = useState<string | null>(initial?.receiptUrl ?? null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const toastError = useErrorToast()

  async function pickReceipt(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const { url } = await api.uploadReceipt(tripId, file)
      setReceiptUrl(url)
    } catch (err) {
      toastError(err)
    } finally {
      setUploading(false)
    }
  }

  const amountNum = Number.parseFloat(amount)
  const split = buildSplit(splitUi, participants, splitValues, amountNum)
  const valid =
    description.trim().length > 0 &&
    !Number.isNaN(amountNum) &&
    amountNum > 0 &&
    participants.length > 0 &&
    split.ok

  function toggle(id: string) {
    setParticipants((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
    // A newly tagged person needs a value in shares mode; 1 is the neutral weight.
    if (splitUi === 'shares' && !participants.includes(id)) {
      setSplitValues((prev) => ({ ...prev, [id]: prev[id] ?? '1' }))
    }
  }

  function switchSplitUi(next: UiSplitMode) {
    setSplitUi(next)
    if (next === 'equal') return
    setSplitValues(() => {
      if (next === 'shares') {
        return Object.fromEntries(participants.map((id) => [id, '1']))
      }
      const totals = next === 'percent' ? 100 : Number.isNaN(amountNum) ? 0 : amountNum
      const parts = evenParts(totals, Math.max(participants.length, 1))
      return Object.fromEntries(participants.map((id, i) => [id, parts[i] ?? '']))
    })
  }

  // The parent unmounts this row on save/cancel, so collapse the extras
  // panel first and only then hand off — otherwise it vanishes with no
  // counterpart to the slide-open animation.
  const [closing, setClosing] = useState(false)
  function closeThen(fn: () => void) {
    if (closing) return
    setClosing(true)
    window.setTimeout(fn, PANEL_ANIMATION_MS)
  }

  function cancel() {
    closeThen(onCancel)
  }

  function submit() {
    if (!valid || !split.ok || closing) return
    const expense: Expense = {
      id: initial?.id ?? uid('e'),
      date,
      description: description.trim(),
      category,
      paidBy,
      amount: round2(amountNum),
      participants,
      splitMode: split.splitMode,
      splits: split.splits,
      receiptUrl,
    }
    closeThen(() => onSave(expense))
  }

  // Field setters shared by the desktop and stacked layouts.
  function changeDate(v: string) {
    setDate(v)
    reportDraft('date', v)
  }
  function changeDescription(v: string) {
    setDescription(v)
    reportDraft('description', v)
  }
  function changeCategory(v: string) {
    setCategory(v as Category)
    reportDraft('category', v)
  }
  function changePaidBy(v: string) {
    setPaidBy(v)
    reportDraft('paidBy', data.people.find((p) => p.id === v)?.name ?? '')
  }
  function changeAmount(v: string) {
    setAmount(v)
    reportDraft('amount', v)
  }

  /**
   * A native date input can't fit the ledger's date column, so the cell shows
   * the formatted date with an invisible input on top driving the picker.
   */
  function dateCell(className?: string) {
    return (
      <label
        className={cn(
          'relative cursor-pointer rounded-sm font-mono text-xs text-muted-foreground focus-within:ring-2 focus-within:ring-ring',
          className,
        )}
      >
        {date ? formatDate(date) : '—'}
        <input
          type="date"
          value={date}
          onChange={(e) => changeDate(e.target.value)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          aria-label="Date"
        />
      </label>
    )
  }

  function categorySelect(className?: string) {
    return (
      <select
        value={category}
        onChange={(e) => changeCategory(e.target.value)}
        aria-label="Category"
        className={cn('text-xs text-foreground', CELL_INPUT, className)}
      >
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    )
  }

  function payerSelect(className?: string) {
    return (
      <select
        value={paidBy}
        onChange={(e) => changePaidBy(e.target.value)}
        aria-label="Paid by"
        className={cn(
          'truncate text-xs text-muted-foreground',
          CELL_INPUT,
          className,
        )}
      >
        {data.people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    )
  }

  function actionButtons() {
    return (
      <>
        <button
          type="button"
          onClick={submit}
          disabled={!valid}
          aria-label={initial ? 'Save' : 'Add'}
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 max-sm:size-8"
        >
          <Check className="size-3.5 max-sm:size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={cancel}
          aria-label="Cancel"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-sm:size-8"
        >
          <X className="size-3.5 max-sm:size-4" aria-hidden />
        </button>
      </>
    )
  }

  return (
    <div className="border-b border-primary/40 bg-accent/40 text-sm">
      {/*
       * Line 1 mirrors ExpenseRow's geometry exactly (both breakpoints) so
       * entering edit mode never moves the row; extras only grow below.
       */}
      <div className="hidden items-center gap-3 px-3 py-2.5 sm:flex sm:px-4">
        {dateCell(COL.date)}
        <input
          autoFocus
          placeholder="What was it for?"
          value={description}
          onChange={(e) => changeDescription(e.target.value)}
          onKeyDown={submitKeys(submit, cancel)}
          className={cn(
            '-mx-1 min-w-0 flex-1 px-1 font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground',
            CELL_INPUT,
          )}
        />
        {categorySelect('hidden w-24 shrink-0 md:block')}
        <span className={COL.payer}>{payerSelect('w-full')}</span>
        <span className="hidden w-28 shrink-0 lg:flex lg:-space-x-1">
          {data.people.map((p) => (
            <PersonAvatar
              key={p.id}
              person={p}
              size="sm"
              faded={!participants.includes(p.id)}
              className="ring-2 ring-card"
            />
          ))}
        </span>
        <span className={COL.money}>
          <MoneyInput
            variant="cell"
            currency={data.currency}
            value={amount}
            onChange={changeAmount}
            onSubmit={submit}
            onCancel={cancel}
          />
        </span>
        <span className={cn(COL.actions, 'flex items-center justify-end gap-1')}>
          {actionButtons()}
        </span>
      </div>

      {/* Stacked two-line layout on phones, mirroring the read-only row. */}
      <div className="flex flex-col gap-0.5 px-3 py-2.5 sm:hidden">
        <div className="flex items-center gap-3">
          <input
            autoFocus
            placeholder="What was it for?"
            value={description}
            onChange={(e) => changeDescription(e.target.value)}
            onKeyDown={submitKeys(submit, cancel)}
            className={cn(
              '-mx-1 min-w-0 flex-1 px-1 font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground',
              CELL_INPUT,
            )}
          />
          <span className="w-20 shrink-0">
            <MoneyInput
              variant="cell"
              currency={data.currency}
              value={amount}
              onChange={changeAmount}
              onSubmit={submit}
              onCancel={cancel}
            />
          </span>
          {actionButtons()}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {dateCell()}
          {payerSelect('max-w-24')}
          {categorySelect()}
        </div>
      </div>

      {/* Everything beyond the row itself slides open underneath. */}
      <div
        className={cn(
          'grid overflow-hidden transition-[grid-template-rows] duration-200',
          closing
            ? 'grid-rows-[0fr]'
            : 'grid-rows-[1fr] starting:grid-rows-[0fr]',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-2 border-t border-primary/20 px-3 pb-2.5 pt-2 sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">
                Split between
              </span>
              {data.people.map((p) => {
                const on = participants.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggle(p.id)}
                    aria-pressed={on}
                    title={p.name}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium transition-colors',
                      on
                        ? 'border-transparent bg-primary/10 text-foreground'
                        : 'border-input text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        CHART_BG[p.color],
                        !on && 'opacity-30',
                      )}
                      aria-hidden
                    />
                    <span className="max-w-24 truncate">{p.name}</span>
                  </button>
                )
              })}

              {/* The row's category cell only exists at md+. */}
              <label className="ml-auto hidden items-center gap-1.5 sm:flex md:hidden">
                <span className="text-xs text-muted-foreground">Category</span>
                {categorySelect()}
              </label>
            </div>

            {/* How to split */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">
                Split as
              </span>
              <div className="flex overflow-hidden rounded-md border border-input">
                {SPLIT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => switchSplitUi(opt.value)}
                    aria-pressed={splitUi === opt.value}
                    title={opt.hint}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium transition-colors',
                      splitUi === opt.value
                        ? 'bg-primary/10 text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {splitUi !== 'equal' &&
                participants.map((id) => {
                  const person = data.people.find((p) => p.id === id)
                  if (!person) return null
                  return (
                    <label
                      key={id}
                      className="inline-flex items-center gap-1 rounded-sm border border-input bg-card px-1.5 py-1 text-xs"
                    >
                      <span className="max-w-20 truncate text-muted-foreground">
                        {person.name}
                      </span>
                      <input
                        inputMode="decimal"
                        value={splitValues[id] ?? ''}
                        onChange={(e) =>
                          setSplitValues((prev) => ({ ...prev, [id]: e.target.value }))
                        }
                        onKeyDown={submitKeys(submit, cancel)}
                        aria-label={`${person.name}'s ${splitUi === 'exact' ? 'amount' : splitUi === 'percent' ? 'percent' : 'shares'}`}
                        className="w-14 bg-transparent text-right font-mono tabular-nums text-foreground outline-none"
                      />
                      {splitUi === 'percent' && (
                        <span className="text-muted-foreground" aria-hidden>
                          %
                        </span>
                      )}
                    </label>
                  )
                })}

              {splitUi !== 'equal' && !split.ok && (
                <span className="text-xs text-destructive">{split.error}</span>
              )}
              {splitUi === 'exact' && split.ok && !Number.isNaN(amountNum) && (
                <span className="text-xs text-muted-foreground">
                  adds up to {formatMoney(amountNum, data.currencyCode)}
                </span>
              )}
            </div>

            {/* Receipt photo */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">
                Receipt
              </span>
              {receiptUrl ? (
                <span className="inline-flex items-center gap-2 rounded-md border border-input bg-card p-1 pr-2">
                  {/* A user-uploaded image of unknown dimensions — a plain img. */}
                  <img
                    src={assetUrl(receiptUrl)}
                    alt="Receipt preview"
                    className="size-8 rounded object-cover"
                  />
                  <span className="text-xs text-muted-foreground">Attached</span>
                  <button
                    type="button"
                    onClick={() => setReceiptUrl(null)}
                    aria-label="Remove receipt"
                    className="text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  <Paperclip className="size-3.5" aria-hidden />
                  {uploading ? 'Uploading…' : 'Add photo'}
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  void pickReceipt(e.target.files?.[0])
                  e.target.value = '' // let the same file re-trigger onChange
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
