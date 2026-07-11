'use client'

import { formatMoney, personById, type TripData } from '@/lib/expense-data'
import { categoryBreakdown, personBreakdown } from '@/lib/insights'
import { cn } from '@/lib/utils'

/* Series colors (validated for CVD separation and surface contrast):
   categories are a magnitude, so they share ONE hue; the person chart's two
   measures get the fixed blue/orange pair, identity carried by row labels. */
const PAID_BG = 'bg-chart-2'
const SHARE_BG = 'bg-chart-3'

/** Category + paid-vs-share breakdowns for the Overview sheet. */
export function TripInsights({ data }: { data: TripData }) {
  if (data.expenses.length === 0) return null
  const categories = categoryBreakdown(data)
  const people = personBreakdown(data)
  const maxCategory = Math.max(...categories.map((c) => c.total))
  const maxPerson = Math.max(...people.flatMap((p) => [p.paid, p.share]), 0)

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <section
        aria-label="Spending by category"
        className="rounded-lg border border-border bg-card p-4"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          By category
        </h3>
        <dl className="mt-3 flex flex-col gap-2.5">
          {categories.map((c) => (
            <div key={c.category} className="flex items-center gap-3 text-sm">
              <dt className="w-20 shrink-0 truncate text-muted-foreground">
                {c.category}
              </dt>
              <dd className="flex min-w-0 flex-1 items-center gap-2">
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${c.category}: ${formatMoney(c.total, data.currencyCode)}, ${Math.round(c.pct * 100)}% of the trip`}
                  title={`${formatMoney(c.total, data.currencyCode)} · ${Math.round(c.pct * 100)}%`}
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(c.total / maxCategory) * 100}%` }}
                  />
                </div>
                <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-foreground">
                  {formatMoney(c.total, data.currencyCode)}
                </span>
                <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {Math.round(c.pct * 100)}%
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-label="Paid versus share by person"
        className="rounded-lg border border-border bg-card p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Paid vs. share
          </h3>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <LegendChip className={PAID_BG} label="Paid" />
            <LegendChip className={SHARE_BG} label="Share" />
          </div>
        </div>
        <dl className="mt-3 flex flex-col gap-2.5">
          {people.map((p) => {
            const person = personById(data, p.personId)
            if (!person) return null
            return (
              <div key={p.personId} className="flex items-center gap-3 text-sm">
                <dt className="w-20 shrink-0 truncate text-muted-foreground">
                  {person.name}
                </dt>
                <dd className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <MeasureBar
                    colorClass={PAID_BG}
                    label={`${person.name} paid ${formatMoney(p.paid, data.currencyCode)}`}
                    value={p.paid}
                    max={maxPerson}
                    display={formatMoney(p.paid, data.currencyCode)}
                  />
                  <MeasureBar
                    colorClass={SHARE_BG}
                    label={`${person.name}'s share is ${formatMoney(p.share, data.currencyCode)}`}
                    value={p.share}
                    max={maxPerson}
                    display={formatMoney(p.share, data.currencyCode)}
                  />
                </dd>
              </div>
            )
          })}
        </dl>
      </section>
    </div>
  )
}

function LegendChip({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2 rounded-full', className)} aria-hidden />
      {label}
    </span>
  )
}

function MeasureBar({
  colorClass,
  label,
  value,
  max,
  display,
}: {
  colorClass: string
  label: string
  value: number
  max: number
  display: string
}) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={label}
        title={display}
      >
        <div
          className={cn('h-full rounded-full', colorClass)}
          style={{ width: max > 0 ? `${(value / max) * 100}%` : '0%' }}
        />
      </div>
      <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
        {display}
      </span>
    </div>
  )
}
