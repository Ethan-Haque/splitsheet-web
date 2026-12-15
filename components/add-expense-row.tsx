'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Paperclip, Plus, ScanText, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  CATEGORIES,
  formatDate,
  formatMoney,
  round2,
  uid,
  type Category,
  type Expense,
  type ExpenseItems,
  type SplitMode,
  type TripData,
} from '@/lib/expense-data'
import { api, ApiError, assetUrl, receiptScanEnabled } from '@/lib/api'
import { scanToDraft, totalMismatch } from '@/lib/receipt-scan'
import { itemizeToExact } from '@/lib/itemize'
import { CURRENCIES, convert, convertSplits, fetchRate, roundRate, unconvertSplits } from '@/lib/currency'
import { MoneyInput, submitKeys } from '@/components/money-input'
import { CHART_BG, PersonAvatar } from '@/components/person-avatar'
import { useErrorToast } from '@/components/ui/toast'
import { TogglePill } from '@/components/ui/toggle-pill'
import { COL, LEDGER_ROW, LEDGER_ROW_STACKED } from '@/components/ledger'

const DEFAULT_CATEGORY: Category = 'Food'

/**
 * Borderless in-row input: the edit row must keep the exact geometry of the
 * read-only row, so fields carry no box chrome, just a focus ring.
 */
const CELL_INPUT =
  'rounded-sm bg-transparent outline-none focus:ring-2 focus:ring-ring'

/** Keep in sync with the `duration-200` on the extras panel. */
const PANEL_ANIMATION_MS = 200

/**
 * UI split modes. Percent is stored as `shares` with weights of percent × 100;
 * items is stored as `exact`, with the bill kept beside it in `items`.
 */
type UiSplitMode = 'equal' | 'shares' | 'percent' | 'exact' | 'items'

/** One editable bill line; amounts stay strings while typed. */
type ItemLine = { key: number; name: string; amount: string; people: string[] }

let nextLineKey = 1
function newLine(fields: Partial<Omit<ItemLine, 'key'>> = {}): ItemLine {
  return { key: nextLineKey++, name: '', amount: '', people: [], ...fields }
}

/** A typed money string as a number; blank counts as zero (tax and tip are optional). */
function parseOptional(v: string): number {
  return v.trim() === '' ? 0 : Number.parseFloat(v)
}

const SPLIT_MODE_OPTIONS: { value: UiSplitMode; label: string; hint: string }[] = [
  { value: 'equal', label: 'Equal', hint: 'Everyone pays the same' },
  { value: 'shares', label: 'Shares', hint: 'Weight by whole shares (e.g. 2 : 1)' },
  { value: 'percent', label: '%', hint: 'Percentages that sum to 100' },
  { value: 'exact', label: 'Exact', hint: 'Type each person’s amount' },
  { value: 'items', label: 'Items', hint: 'Give each line of the bill to the people who had it' },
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
      if (!Number.isInteger(parsed[id]) || parsed[id] < 1) {
        return { ok: false, error: 'Shares must be whole numbers of at least 1' }
      }
    }
    return { ok: true, splitMode: 'shares', splits: parsed }
  }

  if (mode === 'percent') {
    const splits: Record<string, number> = {}
    let totalUnits = 0
    for (const id of participants) {
      if (parsed[id] <= 0) return { ok: false, error: 'Percentages must be above zero' }
      splits[id] = Math.round(parsed[id] * 100)
      totalUnits += splits[id]
    }
    if (totalUnits !== 10000) {
      const total = round2(participants.reduce((s, id) => s + parsed[id], 0))
      return { ok: false, error: `Percentages sum to ${total}%, not 100%` }
    }
    return { ok: true, splitMode: 'shares', splits }
  }

  // exact
  const splits: Record<string, number> = {}
  let totalCents = 0
  for (const id of participants) {
    if (parsed[id] <= 0) return { ok: false, error: 'Amounts must be above zero' }
    splits[id] = round2(parsed[id])
    totalCents += Math.round(splits[id] * 100)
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
  // Typed in the currency it was paid in; converted to the trip currency on save.
  const [amount, setAmount] = useState(
    initial ? String(initial.original?.amount ?? initial.amount) : '',
  )
  const [currency, setCurrency] = useState(initial?.original?.currency ?? data.currencyCode)
  const [rate, setRate] = useState(initial?.original ? String(initial.original.rate) : '')
  /** Where the rate came from: fetched for the expense date, typed, or a failed fetch. */
  const [rateSource, setRateSource] = useState<'fetched' | 'typed' | 'loading' | 'failed'>(
    'typed',
  )
  const rateRequest = useRef(0)
  const [participants, setParticipants] = useState<string[]>(
    initial?.participants ?? data.people.map((p) => p.id),
  )
  const [splitUi, setSplitUi] = useState<UiSplitMode>(
    initial?.items ? 'items' : initial && initial.splitMode !== 'equal' ? initial.splitMode : 'equal',
  )
  const [itemLines, setItemLines] = useState<ItemLine[]>(
    () =>
      initial?.items?.lines.map((l) =>
        newLine({ name: l.name, amount: l.amount.toFixed(2), people: l.people }),
      ) ?? [],
  )
  const [tax, setTax] = useState(initial?.items?.tax ? initial.items.tax.toFixed(2) : '')
  const [tip, setTip] = useState(initial?.items?.tip ? initial.items.tip.toFixed(2) : '')
  const [splitValues, setSplitValues] = useState<Record<string, string>>(() => {
    if (!initial?.splits) return {}
    // Exact amounts are stored in the trip currency; edit them as paid.
    const splits =
      initial.splitMode === 'exact' && initial.original
        ? unconvertSplits(initial.splits, initial.original.amount)
        : initial.splits
    return Object.fromEntries(Object.entries(splits).map(([id, v]) => [id, String(v)]))
  })
  const [receiptUrl, setReceiptUrl] = useState<string | null>(initial?.receiptUrl ?? null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const scanInputRef = useRef<HTMLInputElement>(null)
  const toastError = useErrorToast()
  /** Whether the server has receipt scanning on; the buttons stay hidden until it says so. */
  const [scanEnabled, setScanEnabled] = useState(false)
  const [scanning, setScanning] = useState(false)
  /** What the last scan found, for the note under the items. */
  const [scanned, setScanned] = useState<{ count: number; total: number | null } | null>(null)

  useEffect(() => {
    let live = true
    void receiptScanEnabled().then((on) => live && setScanEnabled(on))
    return () => {
      live = false
    }
  }, [])

  /** Uploads and attaches a receipt photo; returns its path, or null if it failed. */
  async function pickReceipt(file: File | undefined): Promise<string | null> {
    if (!file) return null
    setUploading(true)
    try {
      const { url } = await api.uploadReceipt(tripId, file)
      setReceiptUrl(url)
      return url
    } catch (err) {
      toastError(err)
      return null
    } finally {
      setUploading(false)
    }
  }

  /**
   * Reads an attached receipt into Items mode. The scanned lines replace any
   * typed ones and start with nobody on them: the user taps who had what.
   */
  async function readItems(url: string) {
    setScanning(true)
    try {
      const scan = await api.scanReceipt(tripId, url)
      if (scan.lines.length === 0) {
        toastError(new Error('Couldn’t find any items on that receipt. Add them by hand.'))
        return
      }
      const draft = scanToDraft(scan)
      setSplitUi('items')
      setItemLines(draft.lines.map((l) => newLine(l)))
      setTax(draft.tax)
      setTip(draft.tip)
      setScanned({ count: draft.lines.length, total: scan.total })
      if (!description.trim() && scan.merchant) changeDescription(scan.merchant.slice(0, 80))
    } catch (err) {
      // The client hides a 5xx body behind a generic message; these two are worth naming.
      const code = err instanceof ApiError ? err.code : undefined
      toastError(
        code === 'scan_unavailable'
          ? new Error('Receipt scanning isn’t set up on this server.')
          : code === 'scan_failed'
            ? new Error('Couldn’t read the receipt. Try again, or add the items by hand.')
            : err,
      )
    } finally {
      setScanning(false)
    }
  }

  async function scanFile(file: File | undefined) {
    if (!file) return
    // Busy from the upload on, so the buttons read "Reading…" throughout.
    setScanning(true)
    try {
      const url = await pickReceipt(file)
      if (url) await readItems(url)
    } finally {
      setScanning(false)
    }
  }

  const itemsDraft: ExpenseItems = {
    lines: itemLines.map((l) => ({
      name: l.name.trim(),
      amount: Number.parseFloat(l.amount),
      people: l.people,
    })),
    tax: parseOptional(tax),
    tip: parseOptional(tip),
  }
  // Lines, tax and tip as typed, before anyone is on them (itemizeToExact
  // only totals a bill once every line has someone).
  const draftTotal =
    itemsDraft.lines.reduce((s, l) => s + (Number.isFinite(l.amount) ? l.amount : 0), 0) +
    (Number.isFinite(itemsDraft.tax) ? itemsDraft.tax : 0) +
    (Number.isFinite(itemsDraft.tip) ? itemsDraft.tip : 0)
  const mismatch = scanned ? totalMismatch(round2(draftTotal), scanned.total) : null
  const itemized =
    splitUi === 'items'
      ? itemizeToExact(
          itemsDraft,
          data.people.map((p) => p.id),
        )
      : null
  // An itemized bill sets its own total and its own participants.
  const amountNum = itemized ? (itemized.ok ? itemized.amount : Number.NaN) : Number.parseFloat(amount)
  const effectiveParticipants = itemized?.ok ? itemized.participants : participants
  const split: SplitResult = itemized
    ? itemized.ok
      ? { ok: true, splitMode: 'exact', splits: itemized.splits }
      : itemized
    : buildSplit(splitUi, participants, splitValues, amountNum)

  const foreign = currency !== data.currencyCode
  const rateNum = roundRate(Number.parseFloat(rate))
  const rateOk = !foreign || (Number.isFinite(rateNum) && rateNum > 0)
  /** The amount in the trip currency: what balances use. */
  const tripAmount = foreign && rateOk ? convert(amountNum, rateNum) : round2(amountNum)

  const valid =
    description.trim().length > 0 &&
    !Number.isNaN(amountNum) &&
    amountNum > 0 &&
    tripAmount > 0 &&
    rateOk &&
    effectiveParticipants.length > 0 &&
    split.ok

  async function refreshRate(code: string, onDate: string) {
    if (code === data.currencyCode) return
    const request = ++rateRequest.current
    setRateSource('loading')
    const fetched = await fetchRate(code, data.currencyCode, onDate)
    if (request !== rateRequest.current) return // superseded by a newer pick or a typed rate
    if (fetched === null) {
      setRateSource('failed')
      return
    }
    setRate(String(roundRate(fetched)))
    setRateSource('fetched')
  }
  function changeCurrency(code: string) {
    setCurrency(code)
    setRate('')
    if (code === data.currencyCode) {
      rateRequest.current++
      setRateSource('typed')
      return
    }
    void refreshRate(code, date)
  }
  function changeRate(v: string) {
    rateRequest.current++
    setRate(v)
    setRateSource('typed')
  }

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
    if (next === 'items') {
      // Start from the bill as typed so far: one line, everyone on it.
      if (itemLines.length === 0) {
        setItemLines([
          newLine({
            amount: Number.isNaN(Number.parseFloat(amount)) ? '' : amount,
            people: participants,
          }),
        ])
      }
      return
    }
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
  // panel first and only then hand off, or it vanishes with no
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
      amount: tripAmount,
      participants: effectiveParticipants,
      splitMode: split.splitMode,
      // Exact amounts were typed as paid; store them in the trip currency,
      // rescaled so they still add up to the converted total.
      splits:
        foreign && split.splitMode === 'exact' && split.splits
          ? convertSplits(split.splits, tripAmount)
          : split.splits,
      receiptUrl,
      items: itemized?.ok ? itemsDraft : null,
      original: foreign ? { amount: round2(amountNum), currency, rate: rateNum } : null,
    }
    closeThen(() => onSave(expense))
  }

  // Field setters shared by the desktop and stacked layouts.
  function changeDate(v: string) {
    setDate(v)
    // A fetched rate follows the date; a typed one is the user's call.
    if (foreign && rateSource !== 'typed') void refreshRate(currency, v)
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
    if (itemized) return // the items set the total
    setAmount(v)
    reportDraft('amount', v)
  }
  // Until every line has someone, show what the lines add up to so far.
  const amountShown = itemized
    ? itemized.ok
      ? itemized.amount.toFixed(2)
      : draftTotal > 0
        ? round2(draftTotal).toFixed(2)
        : ''
    : amount
  const amountTitle = itemized ? 'The items, tax and tip add up to this' : undefined

  function updateLine(key: number, patch: Partial<Omit<ItemLine, 'key'>>) {
    setItemLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }
  function toggleLinePerson(key: number, id: string) {
    setItemLines((prev) =>
      prev.map((l) =>
        l.key === key
          ? {
              ...l,
              people: l.people.includes(id)
                ? l.people.filter((x) => x !== id)
                : [...l.people, id],
            }
          : l,
      ),
    )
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
    // The editor stands in for one ledger row, so it announces as a single row
    // whose cells are the form itself rather than one cell per column: the
    // controls do not line up with the captions once the extras unfold.
    <div role="row" className="border-b border-primary/40 bg-accent/40 text-sm">
      {/*
       * Line 1 reuses ExpenseRow's own geometry (both breakpoints) so entering
       * edit mode never moves the row; extras only grow below.
       */}
      <div role="cell" className={LEDGER_ROW}>
        {dateCell(COL.date)}
        <input
          autoFocus
          aria-label="Description"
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
              faded={!effectiveParticipants.includes(p.id)}
              className="ring-2 ring-card"
            />
          ))}
        </span>
        <span className={COL.money}>
          <MoneyInput
            variant="cell"
            currency={foreign ? currency : data.currency}
            value={amountShown}
            readOnly={!!itemized}
            title={amountTitle}
            onChange={changeAmount}
            onSubmit={submit}
            onCancel={cancel}
          />
        </span>
        <span className={cn(COL.actions, 'flex items-center justify-end gap-1')}>
          {actionButtons()}
        </span>
      </div>

      <div role="cell" className={LEDGER_ROW_STACKED}>
        <div className="flex items-center gap-3">
          <input
            autoFocus
            aria-label="Description"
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
              currency={foreign ? currency : data.currency}
              value={amountShown}
              readOnly={!!itemized}
              title={amountTitle}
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
        role="cell"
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
              {itemized && (
                <span className="text-xs text-muted-foreground">
                  Whoever has an item below
                </span>
              )}
              {!itemized && data.people.map((p) => {
                const on = participants.includes(p.id)
                return (
                  <TogglePill
                    key={p.id}
                    pressed={on}
                    onClick={() => toggle(p.id)}
                    title={p.name}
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
                  </TogglePill>
                )
              })}

              {/* The row's category cell only exists at md+. */}
              <label className="ml-auto hidden items-center gap-1.5 sm:flex md:hidden">
                <span className="text-xs text-muted-foreground">Category</span>
                {categorySelect()}
              </label>
            </div>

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
                splitUi !== 'items' &&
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
              {itemized?.ok && (
                <span className="text-xs text-muted-foreground">
                  {effectiveParticipants
                    .map(
                      (id) =>
                        `${data.people.find((p) => p.id === id)?.name ?? '?'} ${formatMoney(itemized.splits[id], currency)}`,
                    )
                    .join(' · ')}
                </span>
              )}
              {splitUi === 'exact' && split.ok && !Number.isNaN(amountNum) && (
                <span className="text-xs text-muted-foreground">
                  adds up to {formatMoney(amountNum, currency)}
                </span>
              )}
            </div>

            {splitUi === 'items' && (
              <div className="flex flex-col gap-1.5 sm:pl-22" aria-label="Bill items" role="group">
                {itemLines.map((line, i) => (
                  <div
                    key={line.key}
                    role="group"
                    aria-label={`Item ${i + 1}`}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <input
                      aria-label={`Item ${i + 1} name`}
                      placeholder={`Item ${i + 1}`}
                      value={line.name}
                      onChange={(e) => updateLine(line.key, { name: e.target.value })}
                      onKeyDown={submitKeys(submit, cancel)}
                      className="w-32 rounded-sm border border-input bg-card px-1.5 py-1 text-xs outline-none focus:ring-2 focus:ring-ring"
                    />
                    <input
                      aria-label={`Item ${i + 1} amount`}
                      inputMode="decimal"
                      placeholder="0.00"
                      value={line.amount}
                      onChange={(e) => updateLine(line.key, { amount: e.target.value })}
                      onKeyDown={submitKeys(submit, cancel)}
                      className="w-16 rounded-sm border border-input bg-card px-1.5 py-1 text-right font-mono text-xs tabular-nums outline-none focus:ring-2 focus:ring-ring"
                    />
                    {data.people.map((p) => {
                      const on = line.people.includes(p.id)
                      return (
                        <TogglePill
                          key={p.id}
                          pressed={on}
                          onClick={() => toggleLinePerson(line.key, p.id)}
                          title={`${p.name} had ${line.name.trim() || `item ${i + 1}`}`}
                          className="px-2 py-0.5"
                        >
                          <span
                            className={cn('size-2 shrink-0 rounded-full', CHART_BG[p.color], !on && 'opacity-30')}
                            aria-hidden
                          />
                          <span className="max-w-16 truncate">{p.name}</span>
                        </TogglePill>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => setItemLines((prev) => prev.filter((l) => l.key !== line.key))}
                      aria-label={`Remove item ${i + 1}`}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setItemLines((prev) => [...prev, newLine()])}
                    className="inline-flex items-center gap-1 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add item
                  </button>
                  {(
                    [
                      ['Tax', tax, setTax],
                      ['Tip', tip, setTip],
                    ] as const
                  ).map(([label, value, set]) => (
                    <label
                      key={label}
                      className="inline-flex items-center gap-1 rounded-sm border border-input bg-card px-1.5 py-1 text-xs"
                    >
                      <span className="text-muted-foreground">{label}</span>
                      <input
                        inputMode="decimal"
                        placeholder="0.00"
                        value={value}
                        onChange={(e) => set(e.target.value)}
                        onKeyDown={submitKeys(submit, cancel)}
                        aria-label={label}
                        className="w-14 bg-transparent text-right font-mono tabular-nums text-foreground outline-none"
                      />
                    </label>
                  ))}
                  <span className="text-xs text-muted-foreground">split by what each person had</span>
                </div>
                {scanned && (
                  <p className="text-xs text-muted-foreground" role="status">
                    Found {scanned.count} {scanned.count === 1 ? 'item' : 'items'} on the receipt.
                    {itemsDraft.lines.some((l) => l.people.length === 0) && ' Tap who had each one.'}
                    {mismatch && (
                      <span className="text-destructive">
                        {' '}
                        Lines add up to {formatMoney(mismatch.itemized, currency)}; the receipt says{' '}
                        {formatMoney(mismatch.receipt, currency)}.
                      </span>
                    )}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">
                Paid in
              </span>
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => changeCurrency(e.target.value)}
                className="rounded-sm border border-input bg-card px-1.5 py-1 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                {[data.currencyCode, ...CURRENCIES.filter((c) => c !== data.currencyCode)].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c === data.currencyCode ? `${c} (trip)` : c}
                    </option>
                  ),
                )}
              </select>
              {foreign && (
                <>
                  <label className="inline-flex items-center gap-1 rounded-sm border border-input bg-card px-1.5 py-1 text-xs">
                    <span className="text-muted-foreground">1 {currency} =</span>
                    <input
                      inputMode="decimal"
                      aria-label="Exchange rate"
                      placeholder={rateSource === 'loading' ? '…' : 'rate'}
                      value={rate}
                      onChange={(e) => changeRate(e.target.value)}
                      onKeyDown={submitKeys(submit, cancel)}
                      className="w-20 bg-transparent text-right font-mono tabular-nums text-foreground outline-none"
                    />
                    <span className="text-muted-foreground">{data.currencyCode}</span>
                  </label>
                  {rateOk && !Number.isNaN(amountNum) && amountNum > 0 && (
                    <span className="text-xs text-foreground">
                      ≈ {formatMoney(tripAmount, data.currencyCode)}
                    </span>
                  )}
                  <span
                    className={cn(
                      'text-xs',
                      rateSource === 'failed' ? 'text-destructive' : 'text-muted-foreground',
                    )}
                    role={rateSource === 'failed' ? 'alert' : undefined}
                  >
                    {rateSource === 'loading'
                      ? 'Looking up the rate…'
                      : rateSource === 'fetched'
                        ? `ECB rate for ${formatDate(date)}`
                        : rateSource === 'failed'
                          ? 'Couldn’t look up a rate. Enter the one you paid at.'
                          : !rateOk
                            ? 'Enter the rate you paid at'
                            : null}
                  </span>
                </>
              )}
            </div>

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
                  {scanEnabled && (
                    <button
                      type="button"
                      onClick={() => void readItems(receiptUrl)}
                      disabled={scanning}
                      title="Fill the items from this receipt (sends the photo to Google Cloud Vision)"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:underline disabled:opacity-50"
                    >
                      <ScanText className="size-3.5" aria-hidden />
                      {scanning ? 'Reading…' : 'Read items'}
                    </button>
                  )}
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
                  disabled={uploading || scanning}
                  className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  <Paperclip className="size-3.5" aria-hidden />
                  {uploading && !scanning ? 'Uploading…' : 'Add photo'}
                </button>
              )}
              {!receiptUrl && scanEnabled && (
                <button
                  type="button"
                  onClick={() => scanInputRef.current?.click()}
                  disabled={uploading || scanning}
                  title="Photograph the bill and fill the items from it"
                  className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  <ScanText className="size-3.5" aria-hidden />
                  {scanning ? 'Reading…' : 'Scan items'}
                </button>
              )}
              {scanEnabled && (
                <span className="text-xs text-muted-foreground">
                  Scanning sends the photo to Google Cloud Vision to read it.
                </span>
              )}
              <input
                ref={scanInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                // Phones open the camera; desktops show the file picker.
                capture="environment"
                className="hidden"
                aria-hidden
                tabIndex={-1}
                onChange={(e) => {
                  void scanFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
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
