'use client'

import { useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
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
import { useCan } from '@/lib/trip-role'
import {
  COL,
  LEDGER_ROW,
  LEDGER_ROW_STACKED,
  LedgerCard,
  RowDeleteButton,
} from '@/components/ledger'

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
  const canEdit = useCan('edit')

  const myCharges = data.charges.filter(
    (c) => c.from === person.id || c.to === person.id,
  )

  return (
    <>
      <div className="mb-3 mt-8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground">
            Person-to-person charges
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            One-off amounts between {person.name} and someone else — outside the
            equal splits.
          </p>
        </div>
        {!adding && canEdit && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)} className="shrink-0 gap-1">
            <Plus className="size-4" aria-hidden />
            Add charge
          </Button>
        )}
      </div>

      <LedgerCard>
        {adding && canEdit && (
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
          const amount = (
            <span
              className={cn(
                'font-mono tabular-nums',
                owes ? 'text-destructive' : 'text-primary',
              )}
            >
              {owes ? '' : '+'}
              {formatMoney(amt, data.currencyCode)}
            </span>
          )
          const direction = (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {owes ? 'You' : other?.name}
              <ArrowRight className="size-3.5" aria-hidden />
              {owes ? other?.name : 'You'}
            </span>
          )
          return (
            <div
              key={c.id}
              className="group border-b border-border text-sm last:border-b-0"
            >
              <div className={LEDGER_ROW_STACKED}>
                <div className="flex items-center gap-3">
                  <span className="flex-1 truncate font-medium text-foreground">
                    {c.description}
                  </span>
                  {amount}
                  {canEdit && (
                    <RowDeleteButton
                      label={`Delete charge ${c.description}`}
                      onClick={() => onDeleteCharge(c.id)}
                    />
                  )}
                </div>
                {direction}
              </div>

              <div className={LEDGER_ROW}>
                <span className="flex-1 truncate font-medium text-foreground">
                  {c.description}
                </span>
                {direction}
                <span className={cn(COL.money, 'flex justify-end')}>
                  {amount}
                </span>
                {canEdit && (
                  <RowDeleteButton
                    label={`Delete charge ${c.description}`}
                    onClick={() => onDeleteCharge(c.id)}
                  />
                )}
              </div>
            </div>
          )
        })}
      </LedgerCard>
    </>
  )
}
