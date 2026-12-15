'use client'

import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { budgetStatus, type BudgetStatus } from '@/lib/budget'
import { useTripViewers } from '@/lib/realtime-store'
import { formatMoney, round2 } from '@/lib/expense-data'
import { formatRange, type TripStatus, type TripSummary } from '@/lib/trips-data'
import { Caption, Cell, LEDGER_CAPTION_STRIP, LedgerCard, LedgerFooterRow } from '@/components/ledger'
import { PersonAvatar } from '@/components/person-avatar'

export const STATUS_LABEL: Record<TripStatus, string> = {
  active: 'Active',
  upcoming: 'Upcoming',
  settled: 'Settled',
}

/* Dot color per status; the pill itself stays solid white so the label
   is readable over every cover gradient. */
export const STATUS_DOT: Record<TripStatus, string> = {
  active: 'bg-primary',
  upcoming: 'bg-chart-2',
  settled: 'bg-zinc-400',
}

const MAX_AVATARS = 3

/**
 * Column slots for the trips table, shared by its captions, rows and totals
 * row so every column boundary lines up, the way `COL` does for the ledger.
 */
const TRIP_COL = {
  trip: 'min-w-0 flex-1',
  dates: 'hidden w-36 shrink-0 md:block',
  people: 'hidden w-16 shrink-0 lg:flex',
  spent: 'hidden w-32 shrink-0 text-right md:block',
  balance: 'w-24 shrink-0 text-right sm:w-28',
  gutter: 'hidden w-4 shrink-0 sm:block',
} as const

function signedMoney(n: number, code: string): string {
  return `${n >= 0 ? '+' : '-'}${formatMoney(Math.abs(n), code)}`
}

/**
 * The dashboard's trips as a sheet: a caption strip naming the columns, one
 * ruled row per trip, and a totals row. Totals are only summed when every trip
 * counted shares a currency; amounts in different currencies never add up.
 */
export function TripsTable({
  trips,
  allTrips,
  onOpen,
}: {
  /** The rows on this page. */
  trips: TripSummary[]
  /** Every trip the filter matched, across pages: what the totals row counts. */
  allTrips: TripSummary[]
  onOpen: (id: string) => void
}) {
  const codes = new Set(allTrips.map((t) => t.currencyCode))
  const code = codes.size === 1 ? [...codes][0] : null
  const spent = round2(allTrips.reduce((s, t) => s + t.total, 0))
  const net = round2(allTrips.reduce((s, t) => s + t.myBalance, 0))

  return (
    <LedgerCard label="Your trips" className="overflow-hidden">
      <div role="row" className={cn(LEDGER_CAPTION_STRIP, 'hidden sm:flex')}>
        <Caption className={TRIP_COL.trip}>Trip</Caption>
        <Caption className={TRIP_COL.dates}>Dates</Caption>
        <Caption className={TRIP_COL.people}>People</Caption>
        <Caption className={TRIP_COL.spent}>Spent</Caption>
        <Caption className={TRIP_COL.balance}>Your balance</Caption>
        <span className={TRIP_COL.gutter} aria-hidden />
      </div>

      <div role="rowgroup" className="divide-y divide-border">
        {trips.map((trip) => (
          <TripRow key={trip.id} trip={trip} onOpen={onOpen} />
        ))}
      </div>

      <LedgerFooterRow>
        <Cell className={cn(TRIP_COL.trip, 'text-xs font-medium text-muted-foreground')}>
          {allTrips.length} {allTrips.length === 1 ? 'trip' : 'trips'}
          {!code && ' · mixed currencies'}
        </Cell>
        <span className={TRIP_COL.dates} aria-hidden />
        <span className={TRIP_COL.people} aria-hidden />
        <Cell className={cn(TRIP_COL.spent, 'font-mono font-semibold tabular-nums text-foreground')}>
          {code && formatMoney(spent, code)}
        </Cell>
        <Cell
          className={cn(
            TRIP_COL.balance,
            'font-mono font-semibold tabular-nums',
            net > 0 ? 'text-primary' : net < 0 ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {code && (net === 0 ? '—' : signedMoney(net, code))}
        </Cell>
        <span className={TRIP_COL.gutter} aria-hidden />
      </LedgerFooterRow>
    </LedgerCard>
  )
}

/**
 * One trip in the table. The whole row opens the trip: the name is a button
 * whose hit area is stretched over the row, so the row keeps its table
 * semantics instead of becoming one big button.
 */
function TripRow({ trip, onOpen }: { trip: TripSummary; onOpen: (id: string) => void }) {
  const viewers = useTripViewers(trip.id)
  const balance = trip.myBalance
  const owed = balance >= 0
  const dates = formatRange(trip.startDate, trip.endDate)
  const budget =
    trip.budget != null && trip.budget > 0 ? budgetStatus(trip.total, trip.budget) : null

  return (
    <div
      role="row"
      className="group relative flex min-h-14 items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50 has-[button:focus-visible]:bg-muted/50 has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-inset has-[button:focus-visible]:ring-ring sm:px-4"
    >
      <Cell className={cn(TRIP_COL.trip, 'flex items-center gap-3')}>
        <span className="relative shrink-0">
          <span className={cn('block size-8 rounded-md', trip.cover)} aria-hidden />
          {viewers.length > 0 && (
            <span className="absolute -right-1 -top-1 flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex size-3 rounded-full border-2 border-card bg-primary" />
              <span className="sr-only">
                Viewing now: {viewers.map((v) => v.name).join(', ')}
              </span>
            </span>
          )}
        </span>
        <span className="min-w-0">
          {/* The name gets the line to itself so it truncates as late as possible. */}
          <button
            type="button"
            onClick={() => onOpen(trip.id)}
            className="block max-w-full truncate text-left text-sm font-semibold text-foreground after:absolute after:inset-0 after:content-[''] focus:outline-none"
          >
            {trip.name}
          </button>
          {/* Status leads the meta line. Below md the dates column is gone, so the dates join it too. */}
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT[trip.status])} aria-hidden />
            <span className="shrink-0">{STATUS_LABEL[trip.status]}</span>
            {trip.location && <span className="min-w-0 truncate max-md:max-w-[55%] max-md:shrink-0">{`· ${trip.location}`}</span>}
            {dates && <span className="min-w-0 truncate md:hidden">{`· ${dates}`}</span>}
          </span>
          {budget && (
            <span
              className={cn(
                'mt-0.5 block text-[11px] md:hidden',
                budget.over ? 'font-medium text-destructive' : 'text-muted-foreground',
              )}
            >
              {budget.over
                ? `${formatMoney(-budget.remaining, trip.currencyCode)} over budget`
                : `${Math.round(budget.pct * 100)}% of ${formatMoney(budget.budget, trip.currencyCode)} budget`}
            </span>
          )}
        </span>
      </Cell>

      <Cell className={cn(TRIP_COL.dates, 'truncate text-xs text-muted-foreground')}>{dates}</Cell>

      <Cell className={cn(TRIP_COL.people, '-space-x-1.5')}>
        {trip.people.slice(0, MAX_AVATARS).map((p) => (
          <PersonAvatar key={p.id} person={p} size="sm" className="ring-2 ring-card" />
        ))}
        {trip.people.length > MAX_AVATARS && (
          <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-card">
            +{trip.people.length - MAX_AVATARS}
          </span>
        )}
      </Cell>

      <Cell className={TRIP_COL.spent}>
        {budget ? (
          <BudgetMeter status={budget} currencyCode={trip.currencyCode} />
        ) : (
          <span className="font-mono text-sm tabular-nums text-foreground">
            {formatMoney(trip.total, trip.currencyCode)}
          </span>
        )}
      </Cell>

      <Cell className={cn(TRIP_COL.balance, 'flex flex-col items-end')}>
        <span
          className={cn(
            'font-mono text-sm font-semibold tabular-nums',
            balance === 0 ? 'text-muted-foreground' : owed ? 'text-primary' : 'text-destructive',
          )}
        >
          {balance === 0 ? '—' : signedMoney(balance, trip.currencyCode)}
        </span>
        <span className="text-[11px] text-muted-foreground sm:hidden">
          {balance === 0 ? 'settled' : owed ? 'owed to you' : 'you owe'}
        </span>
      </Cell>

      <ChevronRight
        className={cn(
          TRIP_COL.gutter,
          'size-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground',
        )}
        aria-hidden
      />
    </div>
  )
}

/** Spend against the trip budget, as a slim bar with its figure above. */
function BudgetMeter({ status, currencyCode }: { status: BudgetStatus; currencyCode: string }) {
  return (
    <span className="block">
      <span
        className={cn(
          'block font-mono text-xs tabular-nums',
          status.over ? 'font-medium text-destructive' : 'text-foreground',
        )}
      >
        {status.over
          ? `${formatMoney(-status.remaining, currencyCode)} over`
          : `${formatMoney(status.spent, currencyCode)} / ${formatMoney(status.budget, currencyCode)}`}
      </span>
      <span
        className="mt-1 block h-1 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(status.pct, 1) * 100)}
      >
        <span
          className={cn(
            'block h-full rounded-full',
            status.over ? 'bg-destructive' : status.pct >= 0.85 ? 'bg-amber-500' : 'bg-primary',
          )}
          style={{ width: `${Math.min(status.pct, 1) * 100}%` }}
        />
      </span>
    </span>
  )
}
