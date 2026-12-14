'use client'

import { Check, CircleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatDate,
  formatMoney,
  personById,
  type Settlement,
  type TripData,
} from '@/lib/expense-data'
import { useCurrentUser } from '@/lib/auth-store'
import { useCan } from '@/lib/trip-role'
import { Button } from '@/components/ui/button'
import { PersonAvatar } from '@/components/person-avatar'
import { LedgerCard, RowDeleteButton, RowEditButton } from '@/components/ledger'

/** What a payment row can do; the trip screen owns the dialogs and prompts. */
export type PaymentActions = {
  onEdit: (s: Settlement) => void
  onDelete: (id: string) => void
  onConfirm: (id: string) => void
  onDispute: (id: string) => void
}

/** Whether the signed-in user is the one who was paid, and so answers for it. */
export function isPayee(data: TripData, s: Settlement, userId: string): boolean {
  return personById(data, s.to)?.userId === userId
}

/** Payments still waiting on the signed-in user's confirmation. */
export function awaitingMe(data: TripData, userId: string): Settlement[] {
  return data.settlements.filter(
    (s) => s.status === 'pending' && isPayee(data, s, userId),
  )
}

/** Recorded payments as a ledger card; renders nothing when the list is empty. */
export function PaymentList({
  data,
  payments,
  actions,
  id,
}: {
  data: TripData
  payments: Settlement[]
  actions: PaymentActions
  /** Anchor for the "waiting for you" callout to scroll to. */
  id?: string
}) {
  if (payments.length === 0) return null
  return (
    <div id={id} className="scroll-mt-24">
      <LedgerCard>
        {payments.map((s) => (
          <PaymentRow key={s.id} data={data} settlement={s} actions={actions} />
        ))}
      </LedgerCard>
    </div>
  )
}

function PaymentRow({
  data,
  settlement: s,
  actions,
}: {
  data: TripData
  settlement: Settlement
  actions: PaymentActions
}) {
  const userId = useCurrentUser().id
  const canEdit = useCan('edit')
  const from = personById(data, s.from)
  const to = personById(data, s.to)
  if (!from || !to) return null

  const mine = isPayee(data, s, userId)
  const recorder =
    s.recordedBy && s.recordedBy !== s.from ? personById(data, s.recordedBy) : undefined
  const disputed = s.status === 'disputed'

  return (
    <div
      className="group flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-3 text-sm last:border-b-0"
    >
      <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
        {formatDate(s.date)}
      </span>
      <div className="flex items-center gap-2">
        <PersonAvatar person={from} size="sm" />
        <span className="font-medium text-foreground">{from.name}</span>
      </div>
      <span className="text-xs text-muted-foreground">paid</span>
      <div className="flex items-center gap-2">
        <PersonAvatar person={to} size="sm" />
        <span className="font-medium text-foreground">{to.name}</span>
      </div>

      {s.status === 'pending' && (
        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
          {mine ? 'Awaiting you' : `Awaiting ${to.name}`}
        </span>
      )}
      {disputed && (
        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
          <CircleAlert className="size-3" aria-hidden />
          {mine ? 'You said not received' : `${to.name} says not received`}
        </span>
      )}

      {(s.note || recorder) && (
        <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:inline">
          {[s.note, recorder && `recorded by ${recorder.name}`].filter(Boolean).join(' · ')}
        </span>
      )}

      <span
        className={cn(
          'ml-auto font-mono tabular-nums',
          disputed ? 'text-muted-foreground line-through' : 'text-foreground',
        )}
        title={disputed ? 'Disputed: not counted in balances' : undefined}
      >
        {formatMoney(s.amount, data.currencyCode)}
      </span>

      {mine && s.status !== 'confirmed' && (
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          onClick={() => actions.onConfirm(s.id)}
          title={`Confirm that ${from.name} paid you`}
        >
          <Check className="size-3.5" aria-hidden />
          Confirm
        </Button>
      )}
      {mine && s.status !== 'disputed' && (
        <Button
          variant="ghost"
          size="sm"
          // On a settled payment it is a rare correction: keep it out of the
          // way until the row is pointed at, as the row's icon buttons do.
          className={cn(
            s.status === 'confirmed' &&
              'opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100',
          )}
          onClick={() => actions.onDispute(s.id)}
          title={`Tell the group this never arrived from ${from.name}`}
        >
          Not received
        </Button>
      )}

      {canEdit && (
        <>
          <RowEditButton
            label={`Edit payment from ${from.name} to ${to.name}`}
            onClick={() => actions.onEdit(s)}
          />
          <RowDeleteButton
            label={`Delete payment from ${from.name} to ${to.name}`}
            onClick={() => actions.onDelete(s.id)}
          />
        </>
      )}
    </div>
  )
}
