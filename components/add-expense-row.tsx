'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  CATEGORIES,
  round2,
  uid,
  type Category,
  type Expense,
  type TripData,
} from '@/lib/expense-data'
import { MoneyInput, submitKeys } from '@/components/money-input'
import { CHART_BG } from '@/components/person-avatar'

const DEFAULT_CATEGORY: Category = 'Food'

/** Inline expense form row: adds a new expense, or edits `initial` if given. */
export function ExpenseFormRow({
  data,
  initial,
  onSave,
  onCancel,
}: {
  data: TripData
  initial?: Expense
  onSave: (e: Expense) => void
  onCancel: () => void
}) {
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

  const amountNum = Number.parseFloat(amount)
  const valid =
    description.trim().length > 0 &&
    !Number.isNaN(amountNum) &&
    amountNum > 0 &&
    participants.length > 0

  function toggle(id: string) {
    setParticipants((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function submit() {
    if (!valid) return
    onSave({
      id: initial?.id ?? uid('e'),
      date,
      description: description.trim(),
      category,
      paidBy,
      amount: round2(amountNum),
      participants,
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
            onChange={(e) => setDate(e.target.value)}
            className="min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            autoFocus
            placeholder="What was it for?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={submitKeys(submit, onCancel)}
            className="order-first col-span-2 min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring sm:order-none sm:min-w-40 sm:flex-1"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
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
              onChange={(e) => setPaidBy(e.target.value)}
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
            onChange={setAmount}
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
      </div>
    </div>
  )
}
