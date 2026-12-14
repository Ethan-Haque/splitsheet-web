'use client'

import { useEffect, useRef, useState } from 'react'
import { ApiError, errorMessage } from '@/lib/api'
import { useCurrentUser } from '@/lib/auth-store'
import {
  formatMoney,
  personById,
  round2,
  type Settlement,
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'

/** What opened the dialog: a plan row, a blank custom payment, or an edit. */
export type SettleDialogState =
  | { mode: 'plan'; transfer: Transfer }
  | { mode: 'custom'; from: string; to: string }
  | { mode: 'edit'; settlement: Settlement }

export type SettlementValues = {
  from: string
  to: string
  date: string
  note: string
  amount: number
}

const FIELD_CLASS =
  'w-full rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring'

/**
 * Records or edits a settle-up payment: payer/payee, an editable amount
 * (partial payments simply shrink the next suggested transfer), a date, and
 * an optional note.
 */
export function SettleUpDialog({
  data,
  state,
  onClose,
  onSubmit,
}: {
  data: TripData
  state: SettleDialogState
  onClose: () => void
  onSubmit: (values: SettlementValues) => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const userId = useCurrentUser().id
  const today = new Date().toISOString().slice(0, 10)

  const initial =
    state.mode === 'plan'
      ? { from: state.transfer.from, to: state.transfer.to, date: today, note: '', amount: String(state.transfer.amount) }
      : state.mode === 'custom'
        ? { from: state.from, to: state.to, date: today, note: '', amount: '' }
        : {
            from: state.settlement.from,
            to: state.settlement.to,
            date: state.settlement.date,
            note: state.settlement.note,
            amount: String(state.settlement.amount),
          }

  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [date, setDate] = useState(initial.date)
  const [note, setNote] = useState(initial.note)
  const [amount, setAmount] = useState(initial.amount)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  // showModal gives a focus trap, Escape handling, and ::backdrop for free.
  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const amountNum = round2(Number.parseFloat(amount))
  const amountValid = Number.isFinite(amountNum) && amountNum > 0
  const valid = amountValid && from !== to && Boolean(date)
  // Mirrors the server's rule: a payee with an account, other than you, is
  // asked to confirm. A ghost can't be, and you don't confirm to yourself.
  const payee = personById(data, to)
  // An edit only re-asks when who, how much or when changed; a note doesn't.
  const material =
    state.mode !== 'edit' ||
    from !== state.settlement.from ||
    to !== state.settlement.to ||
    date !== state.settlement.date ||
    amountNum !== state.settlement.amount
  const asksPayee =
    material && from !== to && Boolean(payee?.userId) && payee?.userId !== userId

  async function submit() {
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    setFields({})
    try {
      await onSubmit({ from, to, date, note: note.trim(), amount: amountNum })
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFields(err.fields)
      else setError(errorMessage(err))
      setBusy(false)
    }
  }

  const title = state.mode === 'edit' ? 'Edit payment' : 'Record a payment'

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        // Clicks on the backdrop land on the <dialog> element itself.
        if (e.target === ref.current) onClose()
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-sm rounded-lg border border-border bg-card p-4 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <h2 className="text-sm font-semibold">{title}</h2>
      {state.mode === 'plan' && (
        <p className="mt-1 text-xs text-muted-foreground">
          Suggested: {formatMoney(state.transfer.amount, data.currencyCode)}. Record
          less for a partial payment — the plan adjusts.
        </p>
      )}

      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        className="mt-3 flex flex-col gap-3"
      >
        <div className="grid grid-cols-2 gap-2">
          <Field label="From" error={fields.from}>
            <select
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={FIELD_CLASS}
              aria-label="Payer"
            >
              {data.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="To" error={fields.to}>
            <select
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={FIELD_CLASS}
              aria-label="Payee"
            >
              {data.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {from === to && (
          <p className="text-xs text-destructive">Pick two different people.</p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Field label="Amount" error={fields.amount}>
            <div className="flex items-center rounded-sm border border-input bg-card pl-2 text-sm focus-within:ring-2 focus-within:ring-ring">
              <span className="text-muted-foreground">{data.currency}</span>
              <input
                autoFocus
                inputMode="decimal"
                placeholder="0.00"
                aria-label="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-transparent px-1 py-1.5 text-right font-mono tabular-nums text-foreground outline-none"
              />
            </div>
          </Field>
          <Field label="Date" error={fields.date}>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={FIELD_CLASS}
              aria-label="Date"
            />
          </Field>
        </div>

        <Field label="Note (optional)" error={fields.note}>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e-transfer, cash, …"
            maxLength={200}
            className={FIELD_CLASS}
            aria-label="Note"
          />
        </Field>

        {asksPayee && payee && (
          <p className="text-xs text-muted-foreground">
            {payee.name} will be asked to confirm they received it.
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!valid || busy}>
            {busy ? 'Saving…' : state.mode === 'edit' ? 'Save' : 'Record'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
