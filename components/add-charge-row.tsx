'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  round2,
  uid,
  type DirectCharge,
  type Person,
  type TripData,
} from '@/lib/expense-data'
import { MoneyInput, submitKeys } from '@/components/money-input'

export function AddChargeRow({
  data,
  person,
  onAdd,
  onCancel,
}: {
  data: TripData
  person: Person
  onAdd: (c: DirectCharge) => void
  onCancel: () => void
}) {
  const others = data.people.filter((p) => p.id !== person.id)
  const [direction, setDirection] = useState<'owe' | 'owed'>('owe')
  const [other, setOther] = useState(others[0]?.id ?? '')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')

  const amountNum = Number.parseFloat(amount)
  const valid =
    description.trim().length > 0 &&
    !Number.isNaN(amountNum) &&
    amountNum > 0 &&
    other

  function submit() {
    if (!valid) return
    onAdd({
      id: uid('c'),
      // direction 'owe' => person owes other (from = person)
      from: direction === 'owe' ? person.id : other,
      to: direction === 'owe' ? other : person.id,
      description: description.trim(),
      amount: round2(amountNum),
    })
  }

  return (
    <div className="grid grid-cols-2 items-center gap-2 border-b border-primary/40 bg-accent/40 px-3 py-3 sm:flex sm:flex-wrap sm:px-4">
      <input
        autoFocus
        placeholder="What was it for?"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onKeyDown={submitKeys(submit, onCancel)}
        className="col-span-2 min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring sm:min-w-40 sm:flex-1"
      />
      <select
        value={direction}
        onChange={(e) => setDirection(e.target.value as 'owe' | 'owed')}
        className="min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
        aria-label="Direction"
      >
        <option value="owe">{person.name} owes</option>
        <option value="owed">{person.name} is owed by</option>
      </select>
      <select
        value={other}
        onChange={(e) => setOther(e.target.value)}
        className="min-w-0 rounded-sm border border-input bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
        aria-label="Other person"
      >
        {others.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <MoneyInput
        currency={data.currency}
        value={amount}
        onChange={setAmount}
        onSubmit={submit}
        onCancel={onCancel}
        className="w-20 max-sm:flex-1"
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} aria-label="Cancel" className="gap-1">
          <X className="size-4" aria-hidden />
        </Button>
        <Button size="sm" onClick={submit} disabled={!valid} className="gap-1">
          <Check className="size-4" aria-hidden />
          Add
        </Button>
      </div>
    </div>
  )
}
