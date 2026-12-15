'use client'

import { useState } from 'react'
import { BellRing, Copy } from 'lucide-react'
import { ApiError } from '@/lib/api'
import { useCurrentUser } from '@/lib/auth-store'
import { formatMoney, type Transfer, type TripData } from '@/lib/expense-data'
import { sinceLabel, useSettleInfo } from '@/lib/settle-info'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { useErrorToast, useToast } from '@/components/ui/toast'

/**
 * The part of a settle-up row that depends on who's looking: the payer sees
 * how the payee wants to be paid, and the payee can nudge the payer.
 */
export function TransferAssist({
  tripId,
  data,
  transfer: t,
}: {
  tripId: string
  data: TripData
  transfer: Transfer
}) {
  const userId = useCurrentUser().id
  const { info, markReminded } = useSettleInfo(tripId)
  const toast = useToast()
  const toastError = useErrorToast()
  const [sending, setSending] = useState(false)

  const me = data.people.find((p) => p.userId === userId)
  const from = data.people.find((p) => p.id === t.from)
  const to = data.people.find((p) => p.id === t.to)
  if (!me || !from || !to) return null
  const amountText = formatMoney(t.amount, data.currencyCode)

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast(`Copied ${what}`)
    } catch {
      toast('Couldn’t copy. Select the text instead.', { variant: 'destructive' })
    }
  }

  if (me.id === t.from) {
    const payInfo = info?.payInfo[t.to]
    if (!payInfo) return null
    return (
      <div className="flex w-full flex-wrap items-center gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
        <span className="text-muted-foreground">Pay {to.name}:</span>
        <span className="min-w-0 break-all font-medium text-foreground">{payInfo}</span>
        <span className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => copy(payInfo, 'pay details')}>
            <Copy className="size-3.5" aria-hidden />
            Copy details
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => copy(t.amount.toFixed(2), 'amount')}
            aria-label={`Copy amount ${amountText}`}
          >
            <Copy className="size-3.5" aria-hidden />
            {amountText}
          </Button>
        </span>
      </div>
    )
  }

  if (me.id === t.to && from.userId) {
    const remindedAt = info?.reminded[t.from]
    async function remind() {
      setSending(true)
      try {
        const res = await api.remindMember(tripId, { toMemberId: t.from, amount: t.amount })
        markReminded(t.from, res.remindedAt)
        toast(`Reminded ${from!.name}`)
      } catch (err) {
        if (err instanceof ApiError && err.status === 429) {
          markReminded(t.from, new Date().toISOString())
        }
        toastError(err)
      } finally {
        setSending(false)
      }
    }
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={remind}
        disabled={sending || !!remindedAt}
        title={
          remindedAt
            ? 'You can send one reminder a day'
            : `Email ${from.name} a reminder that they owe you ${amountText}`
        }
      >
        <BellRing className="size-3.5" aria-hidden />
        {remindedAt ? `Reminded ${sinceLabel(remindedAt)}` : sending ? 'Sending…' : 'Remind'}
      </Button>
    )
  }

  return null
}
