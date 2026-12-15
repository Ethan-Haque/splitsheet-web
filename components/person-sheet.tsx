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
  type Expense,
  type Person,
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import { HandCoins } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'
import { PersonCharges } from '@/components/person-charges'
import { PaymentList, type PaymentActions } from '@/components/payment-row'
import { useCan } from '@/lib/trip-role'
import { useCurrentUser } from '@/lib/auth-store'
import { TransferAssist } from '@/components/transfer-assist'
import {
  COL,
  LEDGER_ROW,
  LEDGER_ROW_STACKED,
  Caption,
  Cell,
  LedgerCard,
  LedgerHeaderRow,
  SheetHeader,
  Stat,
} from '@/components/ledger'

export function PersonSheet({
  tripId,
  data,
  person,
  balances,
  transfers,
  onAddCharge,
  onDeleteCharge,
  onRecordSettlement,
  paymentActions,
}: {
  tripId: string
  data: TripData
  person: Person
  balances: Record<string, number>
  transfers: Transfer[]
  onAddCharge: (c: DirectCharge) => void
  onDeleteCharge: (id: string) => void
  onRecordSettlement: (t: Transfer) => void
  paymentActions: PaymentActions
}) {
  const canEdit = useCan('edit')
  const currentUserId = useCurrentUser().id
  const myPayments = data.settlements.filter(
    (s) => s.from === person.id || s.to === person.id,
  )
  const net = round2(balances[person.id] ?? 0)
  const direction = balanceDirection(net)
  const isMe = !!person.userId && person.userId === currentUserId
  const who = isMe ? 'You' : person.name
  const paid = totalPaidBy(data, person.id)
  const share = totalShareOf(data, person.id)

  const myTransfers = transfers.filter(
    (t) => t.from === person.id || t.to === person.id,
  )

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        leading={
          <PersonAvatar
            person={person}
            size="lg"
            // Shrinks into the collapsed bar instead of being dropped from it:
            // whose ledger this is stays on screen the whole way down, and the
            // title beside it never jumps sideways to fill a vacated slot.
            className="transition-[width,height,font-size] duration-200 sm:group-data-compact/header:size-7 sm:group-data-compact/header:text-xs motion-reduce:transition-none"
          />
        }
        title={
          direction === 'even' ? (
            `${who} ${isMe ? 'are' : 'is'} settled up`
          ) : (
            <>
              {who} {direction === 'down' ? (isMe ? 'owe' : 'owes') : isMe ? 'get back' : 'gets back'}{' '}
              <span
                className={cn(
                  'font-mono tabular-nums',
                  direction === 'down' ? 'text-destructive' : 'text-primary',
                )}
              >
                {formatMoney(Math.abs(net), data.currencyCode)}
              </span>
            </>
          )
        }
        subtitle={`${isMe ? 'Your' : `${person.name}'s`} ledger: every trip entry, showing only ${isMe ? 'your' : 'their'} share.`}
      >
        <Stat label="Paid" value={formatMoney(paid, data.currencyCode)} />
        <Stat label="Share" value={formatMoney(share, data.currencyCode)} />
      </SheetHeader>

      <LedgerCard label={`Shared expenses from ${person.name}'s perspective`}>
        <LedgerHeaderRow>
          <Caption className={COL.date}>Date</Caption>
          <Caption className="flex-1">Description</Caption>
          <Caption className={COL.payer}>Paid by</Caption>
          <Caption className={cn(COL.mid, 'text-right')}>Amount</Caption>
          <Caption className={cn(COL.wide, 'text-right')}>Your share</Caption>
          <Caption className={COL.money}>Net</Caption>
          <Caption className={COL.actions} />
        </LedgerHeaderRow>

        {data.expenses.map((e) => (
          <PersonExpenseRow key={e.id} data={data} expense={e} person={person} />
        ))}
      </LedgerCard>

      <PersonCharges
        data={data}
        person={person}
        onAddCharge={onAddCharge}
        onDeleteCharge={onDeleteCharge}
      />

      <h3 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-foreground">
        {person.name}&apos;s settle-up
      </h3>
      <LedgerCard>
        {myTransfers.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            {person.name} is all settled up.
          </p>
        ) : (
          myTransfers.map((s) => {
            const from = personById(data, s.from)
            const to = personById(data, s.to)
            if (!from || !to) return null
            const paying = s.from === person.id
            return (
              <div
                key={`${s.from}-${s.to}`}
                className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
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
                  {formatMoney(s.amount, data.currencyCode)}
                </span>
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onRecordSettlement(s)}
                    className="gap-1"
                    title={`Record that ${from.name} paid ${to.name}`}
                  >
                    <HandCoins className="size-3.5" aria-hidden />
                    Mark paid
                  </Button>
                )}
                <TransferAssist tripId={tripId} data={data} transfer={s} />
              </div>
            )
          })
        )}
      </LedgerCard>

      {myPayments.length > 0 && (
        <>
          <h3 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-foreground">
            {person.name}&apos;s payments
          </h3>
          <PaymentList data={data} payments={myPayments} actions={paymentActions} />
        </>
      )}
    </div>
  )
}

function PersonExpenseRow({
  data,
  expense: e,
  person,
}: {
  data: TripData
  expense: Expense
  person: Person
}) {
  const payer = personById(data, e.paidBy)
  const myShare = shareOf(e, person.id)
  const involved = e.participants.includes(person.id)
  const iPaid = e.paidBy === person.id
  // Effect on this person for this entry.
  const effect = (iPaid ? e.amount : 0) - myShare

  return (
    // A rowgroup, not a row: the same entry renders once per breakpoint.
    <div
      role="rowgroup"
      data-expense-id={e.id}
      className={cn(
        'border-b border-border text-sm last:border-b-0',
        !involved && !iPaid && 'opacity-45',
      )}
    >
      {/* Below sm the captions are hidden, so this row spells out what each
          value is on a second line instead of relying on column position. */}
      <div role="row" className={LEDGER_ROW_STACKED}>
        <Cell className="flex items-center gap-3">
          <span className="flex-1 truncate font-medium text-foreground">
            {e.description}
          </span>
          <BalanceAmount amount={effect} currency={data.currencyCode} />
        </Cell>
        <Cell className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{formatDate(e.date)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">
            {iPaid ? 'You' : payer?.name} paid{' '}
            {formatMoney(e.amount, data.currencyCode)}
          </span>
          <span aria-hidden>·</span>
          <span>
            share {involved ? formatMoney(myShare, data.currencyCode) : '—'}
          </span>
        </Cell>
      </div>

      <div role="row" className={LEDGER_ROW}>
        <Cell className={cn(COL.date, 'font-mono text-xs text-muted-foreground')}>
          {formatDate(e.date)}
        </Cell>
        <Cell className="flex-1 truncate font-medium text-foreground">
          {e.description}
        </Cell>
        <Cell className={cn(COL.payer, 'flex items-center gap-1.5')}>
          {payer && <PersonAvatar person={payer} size="sm" />}
          <span className="hidden truncate text-xs text-muted-foreground lg:inline">
            {iPaid ? 'You' : payer?.name}
          </span>
        </Cell>
        <Cell
          className={cn(
            COL.mid,
            'text-right font-mono tabular-nums text-muted-foreground',
          )}
        >
          {formatMoney(e.amount, data.currencyCode)}
        </Cell>
        <Cell
          className={cn(COL.wide, 'text-right font-mono tabular-nums text-foreground')}
        >
          {involved ? formatMoney(myShare, data.currencyCode) : '—'}
        </Cell>
        <Cell className={COL.money}>
          <BalanceAmount amount={effect} currency={data.currencyCode} />
        </Cell>
        <Cell className={COL.actions} />
      </div>
    </div>
  )
}
