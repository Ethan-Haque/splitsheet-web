'use client'

import { formatMoney, type Category, type TripData } from '@/lib/expense-data'
import {
  budgetPace,
  categoryBudgetStatus,
  elapsedFraction,
  tripBudgetStatus,
  type BudgetStatus,
  type Pace,
} from '@/lib/budget'
import { cn } from '@/lib/utils'

const PACE_LABEL: Record<Pace, string> = {
  over: 'Over budget',
  fast: 'Ahead of pace',
  'on-track': 'On track',
}

const PACE_CLASS: Record<Pace, string> = {
  over: 'bg-destructive/10 text-destructive',
  fast: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  'on-track': 'bg-primary/10 text-foreground',
}

/**
 * Trip and per-category budget tracking for the Overview sheet. Renders nothing
 * unless at least one budget is set. `startDate`/`endDate` drive the pace chip,
 * which compares spend against how much of the trip has elapsed.
 */
export function BudgetProgress({
  data,
  budget,
  categoryBudgets,
  startDate,
  endDate,
}: {
  data: TripData
  budget?: number | null
  categoryBudgets?: Partial<Record<Category, number>>
  startDate: string
  endDate: string
}) {
  const overall = budget && budget > 0 ? tripBudgetStatus(data, budget) : null
  const categories = categoryBudgets ? categoryBudgetStatus(data, categoryBudgets) : []
  if (!overall && categories.length === 0) return null

  const today = new Date().toISOString().slice(0, 10)
  const pace = overall
    ? budgetPace(overall.pct, elapsedFraction(startDate, endDate, today))
    : null

  return (
    <section
      aria-label="Budget"
      className="rounded-lg border border-border bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Budget
        </h3>
        {pace && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-medium',
              PACE_CLASS[pace],
            )}
          >
            {PACE_LABEL[pace]}
          </span>
        )}
      </div>

      {overall && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-mono tabular-nums text-foreground">
              {formatMoney(overall.spent, data.currencyCode)}
              <span className="text-muted-foreground">
                {' '}
                / {formatMoney(overall.budget, data.currencyCode)}
              </span>
            </span>
            <span
              className={cn(
                'text-xs tabular-nums',
                overall.over ? 'font-medium text-destructive' : 'text-muted-foreground',
              )}
            >
              {overall.over
                ? `${formatMoney(-overall.remaining, data.currencyCode)} over`
                : `${formatMoney(overall.remaining, data.currencyCode)} left`}
            </span>
          </div>
          <BudgetBar status={overall} className="mt-2 h-2.5" />
        </div>
      )}

      {categories.length > 0 && (
        <dl className="mt-4 flex flex-col gap-2.5">
          {categories.map((c) => (
            <div key={c.category} className="flex items-center gap-3 text-sm">
              <dt className="w-20 shrink-0 truncate text-muted-foreground">
                {c.category}
              </dt>
              <dd className="flex min-w-0 flex-1 items-center gap-2">
                <BudgetBar
                  status={c}
                  className="h-2 flex-1"
                  label={`${c.category}: ${formatMoney(c.spent, data.currencyCode)} of ${formatMoney(c.budget, data.currencyCode)}`}
                />
                <span
                  className={cn(
                    'w-28 shrink-0 text-right font-mono text-xs tabular-nums',
                    c.over ? 'text-destructive' : 'text-muted-foreground',
                  )}
                >
                  {formatMoney(c.spent, data.currencyCode)} /{' '}
                  {formatMoney(c.budget, data.currencyCode)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/** A track whose fill caps at 100% width but turns destructive when overspent. */
function BudgetBar({
  status,
  className,
  label,
}: {
  status: BudgetStatus
  className?: string
  label?: string
}) {
  return (
    <div
      className={cn('overflow-hidden rounded-full bg-muted', className)}
      role="img"
      aria-label={label ?? `${Math.round(status.pct * 100)}% of budget spent`}
      title={`${Math.round(status.pct * 100)}%`}
    >
      <div
        className={cn(
          'h-full rounded-full',
          status.over ? 'bg-destructive' : 'bg-primary',
        )}
        style={{ width: `${Math.min(status.pct, 1) * 100}%` }}
      />
    </div>
  )
}
