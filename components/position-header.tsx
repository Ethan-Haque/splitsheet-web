'use client'

import { BellDot, HandCoins } from 'lucide-react'
import {
  balanceDirection,
  formatMoney,
  personById,
  round2,
  tripTotal,
  type Transfer,
  type TripData,
} from '@/lib/expense-data'
import { useCurrentUser } from '@/lib/auth-store'
import { useCan } from '@/lib/trip-role'
import { memberIdForUser } from '@/lib/trips-data'
import { Button } from '@/components/ui/button'
import { awaitingMe } from '@/components/payment-row'
import { SheetHeader } from '@/components/ledger'

/**
 * The Overview's header, phrased as the signed-in user's position on the trip:
 * what they owe or are owed, and the one action that moves it. It is the same
 * SheetHeader shell every sheet uses, with a fixed shape: one sentence and at
 * most one action, however many transfers there are. That way the ledger below
 * starts at the same height on every tab.
 */
export function PositionHeader({
  data,
  balances,
  transfers,
  onRecordSettlement,
}: {
  data: TripData
  balances: Record<string, number>
  transfers: Transfer[]
  onRecordSettlement: (t: Transfer) => void
}) {
  const user = useCurrentUser()
  const canEdit = useCan('edit')
  const me = memberIdForUser(data, user.id)
  const net = me ? round2(balances[me] ?? 0) : 0
  const direction = balanceDirection(net)
  const paying = me ? transfers.filter((t) => t.from === me) : []
  const receiving = me ? transfers.filter((t) => t.to === me) : []
  const toConfirm = awaitingMe(data, user.id).length
  const currency = data.currencyCode

  const firstPayee = paying[0] ? personById(data, paying[0].to) : undefined

  let title: React.ReactNode
  if (!me) {
    title = 'Trip overview'
  } else if (direction === 'down') {
    title = (
      <>
        You owe
        {paying.length === 1 && firstPayee ? ` ${firstPayee.name} ` : ' '}
        <span className="font-mono tabular-nums text-destructive">
          {formatMoney(Math.abs(net), currency)}
        </span>
      </>
    )
  } else if (direction === 'up') {
    title = (
      <>
        You&apos;re owed{' '}
        <span className="font-mono tabular-nums text-primary">
          {formatMoney(net, currency)}
        </span>
      </>
    )
  } else {
    title = "You're all settled up"
  }

  const people = data.people.length
  const subtitle = `${people} ${people === 1 ? 'person' : 'people'} · ${formatMoney(
    tripTotal(data),
    currency,
  )} spent`

  return (
    <SheetHeader title={title} subtitle={subtitle}>
      {toConfirm > 0 && (
        <a
          href="#trip-payments"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-amber-500/15"
        >
          <BellDot className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
          {toConfirm} to confirm
        </a>
      )}
      {paying.length > 0 && firstPayee && canEdit ? (
        <div className="flex items-center gap-2">
          {paying.length > 1 && (
            <a
              href="#settle-up"
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              +{paying.length - 1} more
            </a>
          )}
          <Button
            onClick={() => onRecordSettlement(paying[0])}
            className="gap-1.5"
          >
            <HandCoins className="size-4" aria-hidden />
            Pay {firstPayee.name}
          </Button>
        </div>
      ) : receiving.length > 0 ? (
        <a
          href="#settle-up"
          className="text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {receiving.length === 1
            ? `${personById(data, receiving[0].from)?.name ?? 'Someone'} owes you →`
            : `${receiving.length} people owe you →`}
        </a>
      ) : null}
    </SheetHeader>
  )
}
