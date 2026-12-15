'use client'

import { useState } from 'react'
import { TransitionLink as NextLink } from '@/components/transition-link'
import { ArrowUpRight, Check } from 'lucide-react'
import { Panel } from '@/components/home/panel'
import { PersonAvatar } from '@/components/person-avatar'
import { formatMoney } from '@/lib/expense-data'
import type { SettleUp } from '@/lib/home-money'
import { tripPath } from '@/lib/routes'
import { cn } from '@/lib/utils'

/** Lines shown before "Show all". */
const COLLAPSED_LINES = 4

/**
 * Who to pay and who to collect from, across every trip. Each trip chip opens
 * the caller's own sheet in that trip, where the transfer has its "Mark paid"
 * button and the payee's pay details.
 */
export function SettleUpPanel({ lines }: { lines: SettleUp[] }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? lines : lines.slice(0, COLLAPSED_LINES)
  const payCount = lines.filter((l) => l.direction === 'pay').length
  const collectCount = lines.length - payCount

  const meta =
    lines.length > 0
      ? [payCount > 0 && `${payCount} to pay`, collectCount > 0 && `${collectCount} to collect`]
          .filter(Boolean)
          .join(' · ')
      : null

  return (
    <Panel id="settle-up-title" title="Settle up" meta={meta}>
      {lines.length === 0 ? (
        <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
          <span className="flex size-7 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Check className="size-4" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">
            You&apos;re all square. Nothing to pay or collect.
          </p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {shown.map((line) => (
              <SettleUpRow key={line.key} line={line} />
            ))}
          </ul>
          {lines.length > COLLAPSED_LINES && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="w-full border-t-2 border-border bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-4"
            >
              {expanded ? 'Show less' : `Show all ${lines.length}`}
            </button>
          )}
        </>
      )}
    </Panel>
  )
}

function SettleUpRow({ line }: { line: SettleUp }) {
  const pay = line.direction === 'pay'
  return (
    <li className="flex items-start gap-3 px-3 py-2.5 sm:px-4">
      <PersonAvatar person={{ id: line.key, name: line.name, color: line.color }} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-sm text-foreground">
            {pay ? (
              <>
                You owe <span className="font-semibold">{line.name}</span>
              </>
            ) : (
              <>
                <span className="font-semibold">{line.name}</span> owes you
              </>
            )}
          </p>
          <span
            className={cn(
              'shrink-0 font-mono text-sm font-semibold tabular-nums',
              pay ? 'text-destructive' : 'text-primary',
            )}
          >
            {formatMoney(line.amount, line.currencyCode)}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {line.trips.map((trip) => (
            <NextLink
              key={trip.id}
              href={tripPath(trip.id, trip.myMemberId)}
              title={`${pay ? 'Pay' : 'Collect'} in ${trip.name}`}
              className="group inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="truncate">{trip.name}</span>
              {line.trips.length > 1 && (
                <span className="font-mono tabular-nums opacity-80">
                  {formatMoney(trip.amount, line.currencyCode)}
                </span>
              )}
              <ArrowUpRight
                className="size-3 shrink-0 transition-transform group-hover:-translate-y-px group-hover:translate-x-px"
                aria-hidden
              />
            </NextLink>
          ))}
        </div>
      </div>
    </li>
  )
}
