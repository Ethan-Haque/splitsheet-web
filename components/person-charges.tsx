'use client'

import { useState } from 'react'
import { ArrowRight, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatMoney,
  personById,
  type DirectCharge,
  type Person,
  type TripData,
} from '@/lib/expense-data'
import { Button } from '@/components/ui/button'
import { AddChargeRow } from '@/components/add-charge-row'

/** The person-to-person charges section of a person sheet. */
export function PersonCharges({
  data,
  person,
  onAddCharge,
  onDeleteCharge,
}: {
  data: TripData
  person: Person
  onAddCharge: (c: DirectCharge) => void
  onDeleteCharge: (id: string) => void
}) {
  const [adding, setAdding] = useState(false)

  const myCharges = data.charges.filter(
    (c) => c.from === person.id || c.to === person.id,
  )

  return (
    <>
      <div className="mb-3 mt-8 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground">
            Person-to-person charges
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            One-off amounts between {person.name} and someone else — outside the
            equal splits.
          </p>
        </div>
        {!adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)} className="gap-1">
            <Plus className="size-4" aria-hidden />
            Add charge
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {adding && (
          <AddChargeRow
            data={data}
            person={person}
            onAdd={(c) => {
              onAddCharge(c)
              setAdding(false)
            }}
            onCancel={() => setAdding(false)}
          />
        )}

        {myCharges.length === 0 && !adding && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No direct charges involving {person.name} yet.
          </p>
        )}

        {myCharges.map((c) => {
          const other = personById(data, c.from === person.id ? c.to : c.from)
          const owes = c.from === person.id // this person owes
          const amt = owes ? -c.amount : c.amount
          return (
            <div
              key={c.id}
              className="group flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm last:border-b-0 sm:px-4"
            >
              <span className="flex flex-1 items-center gap-2 truncate">
                <span className="font-medium text-foreground">
                  {c.description}
                </span>
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {owes ? 'You' : other?.name}
                <ArrowRight className="size-3.5" aria-hidden />
                {owes ? other?.name : 'You'}
              </span>
              <span
                className={cn(
                  'w-24 shrink-0 text-right font-mono tabular-nums',
                  owes ? 'text-destructive' : 'text-primary',
                )}
              >
                {owes ? '' : '+'}
                {formatMoney(amt, data.currency)}
              </span>
              <button
                type="button"
                onClick={() => onDeleteCharge(c.id)}
                aria-label={`Delete charge ${c.description}`}
                className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}
