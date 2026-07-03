'use client'

import { cn } from '@/lib/utils'
import {
  balanceDirection,
  formatDate,
  formatMoney,
  personById,
  round2,
  shareOf,
  totalPaidBy,
  totalShareOf,
  type DirectCharge,
  type Person,
  type Settlement,
  type TripData,
} from '@/lib/expense-data'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'
import { PersonCharges } from '@/components/person-charges'

const DIRECTION_CAPTION = {
  up: 'Gets back',
  down: 'Owes',
  even: 'Settled',
} as const

export function PersonSheet({
  data,
  person,
  balances,
  settlements,
  onAddCharge,
  onDeleteCharge,
}: {
  data: TripData
  person: Person
  balances: Record<string, number>
  settlements: Settlement[]
  onAddCharge: (c: DirectCharge) => void
  onDeleteCharge: (id: string) => void
}) {
  const net = round2(balances[person.id] ?? 0)
  const paid = totalPaidBy(data, person.id)
  const share = totalShareOf(data, person.id)

  const mySettlements = settlements.filter(
    (s) => s.from === person.id || s.to === person.id,
  )

  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Person header */}
      <div className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <PersonAvatar person={person} size="lg" />
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {person.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              Personal ledger — the same trip entries, showing only {person.name}
              &apos;s share.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <Stat label="Paid" value={formatMoney(paid, data.currency)} />
          <Stat label="Owes share" value={formatMoney(share, data.currency)} />
          <div className="text-right">
            <BalanceAmount
              amount={net}
              currency={data.currency}
              className="block text-2xl font-semibold"
            />
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {DIRECTION_CAPTION[balanceDirection(net)]}
            </div>
          </div>
        </div>
      </div>

      {/* Shared entries from this person's perspective */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-4">
          <span className="w-12 shrink-0">Date</span>
          <span className="flex-1">Description</span>
          <span className="w-20 shrink-0">Paid by</span>
          <span className="hidden w-24 shrink-0 text-right sm:block">Amount</span>
          <span className="w-24 shrink-0 text-right">Your share</span>
          <span className="w-24 shrink-0 text-right">Net</span>
        </div>

        {data.expenses.map((e) => {
          const payer = personById(data, e.paidBy)
          const myShare = shareOf(e, person.id)
          const involved = e.participants.includes(person.id)
          const iPaid = e.paidBy === person.id
          // Effect on this person for this entry.
          const effect = (iPaid ? e.amount : 0) - myShare
          return (
            <div
              key={e.id}
              className={cn(
                'flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm last:border-b-0 sm:px-4',
                !involved && !iPaid && 'opacity-45',
              )}
            >
              <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
                {formatDate(e.date)}
              </span>
              <span className="flex-1 truncate font-medium text-foreground">
                {e.description}
              </span>
              <span className="flex w-20 shrink-0 items-center gap-1.5">
                {payer && <PersonAvatar person={payer} size="sm" />}
                <span className="hidden truncate text-xs text-muted-foreground xl:inline">
                  {iPaid ? 'You' : payer?.name}
                </span>
              </span>
              <span className="hidden w-24 shrink-0 text-right font-mono tabular-nums text-muted-foreground sm:block">
                {formatMoney(e.amount, data.currency)}
              </span>
              <span className="w-24 shrink-0 text-right font-mono tabular-nums text-foreground">
                {involved ? formatMoney(myShare, data.currency) : '—'}
              </span>
              <BalanceAmount
                amount={effect}
                currency={data.currency}
                className="w-24 shrink-0 text-right"
              />
            </div>
          )
        })}
      </div>

      <PersonCharges
        data={data}
        person={person}
        onAddCharge={onAddCharge}
        onDeleteCharge={onDeleteCharge}
      />

      {/* This person's settle-up */}
      <h3 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-foreground">
        {person.name}&apos;s settle-up
      </h3>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {mySettlements.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            {person.name} is all settled up.
          </p>
        ) : (
          mySettlements.map((s) => {
            const from = personById(data, s.from)
            const to = personById(data, s.to)
            if (!from || !to) return null
            const paying = s.from === person.id
            return (
              <div
                key={`${s.from}-${s.to}`}
                className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
              >
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium',
                    paying
                      ? 'bg-destructive/10 text-destructive'
                      : 'bg-primary/10 text-primary',
                  )}
                >
                  {paying ? 'Pay' : 'Receive'}
                </span>
                <div className="flex items-center gap-2">
                  <PersonAvatar person={paying ? to : from} size="sm" />
                  <span className="font-medium text-foreground">
                    {paying ? to.name : from.name}
                  </span>
                </div>
                <span
                  className={cn(
                    'ml-auto font-mono font-semibold tabular-nums',
                    paying ? 'text-destructive' : 'text-primary',
                  )}
                >
                  {formatMoney(s.amount, data.currency)}
                </span>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-right">
      <div className="font-mono text-sm font-medium tabular-nums text-foreground">
        {value}
      </div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </div>
  )
}
