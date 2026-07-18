'use client'

import { useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  CATEGORIES,
  formatMoney,
  round2,
  uid,
  type Category,
  type Expense,
  type SplitMode,
  type TripData,
} from '@/lib/expense-data'
import { MoneyInput, submitKeys } from '@/components/money-input'
import { CHART_BG } from '@/components/person-avatar'

const DEFAULT_CATEGORY: Category = 'Food'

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
  data,
  initial,
  onSave,
  onCancel,
  onDraftChange,
}: {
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

  function submit() {
    if (!valid || !split.ok) return
    onSave({
      id: initial?.id ?? uid('e'),
      date,
      description: description.trim(),
      category,
      paidBy,
      amount: round2(amountNum),
      participants,
      splitMode: split.splitMode,
      splits: split.splits,
    })
  }

  return (
    <div className="border-b border-primary/40 bg-accent/40">
      <div className="flex flex-col gap-3 px-3 py-3 sm:px-4">
        {/* Stacks into a 2-column grid on phones; single wrap line on sm+. */}
        <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              reportDraft('date', e.target.value)
            }}
            className="min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            autoFocus
            placeholder="What was it for?"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              reportDraft('description', e.target.value)
            }}
            onKeyDown={submitKeys(submit, onCancel)}
            className="order-first col-span-2 min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring sm:order-none sm:min-w-40 sm:flex-1"
          />
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as Category)
              reportDraft('category', e.target.value)
            }}
            className="rounded-sm border border-input bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-sm border border-input bg-card px-2 py-1.5 text-xs">
            <span className="text-muted-foreground">Paid</span>
            <select
              value={paidBy}
              onChange={(e) => {
                setPaidBy(e.target.value)
                reportDraft(
                  'paidBy',
                  data.people.find((p) => p.id === e.target.value)?.name ?? '',
                )
              }}
              className="bg-transparent text-foreground outline-none max-sm:flex-1"
              aria-label="Paid by"
            >
              {data.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <MoneyInput
            currency={data.currency}
            value={amount}
            onChange={(v) => {
              setAmount(v)
              reportDraft('amount', v)
            }}
            onSubmit={submit}
            onCancel={onCancel}
            className="max-sm:flex-1"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Split between</span>
          {data.people.map((p) => {
            const on = participants.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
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

          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onCancel} className="gap-1">
              <X className="size-4" aria-hidden />
              Cancel
            </Button>
            <Button size="sm" onClick={submit} disabled={!valid} className="gap-1">
              <Check className="size-4" aria-hidden />
              {initial ? 'Save' : 'Add'}
            </Button>
          </div>
        </div>

        {/* How to split */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Split as</span>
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
                    onKeyDown={submitKeys(submit, onCancel)}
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
              adds up to {formatMoney(amountNum, data.currency)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
