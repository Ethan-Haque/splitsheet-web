import {
  BALANCE_EPSILON,
  CATEGORIES,
  round2,
  tripTotal,
  type Category,
  type TripData,
} from '@/lib/expense-data'
import { categoryBreakdown } from '@/lib/insights'

export type BudgetStatus = {
  /** Total spent so far, in the trip currency. */
  spent: number
  /** The budget cap. */
  budget: number
  /** budget − spent; negative once overspent. */
  remaining: number
  /** spent ÷ budget, clamped to ≥ 0; exceeds 1 when over budget. */
  pct: number
  /** True once spend passes the cap (beyond cent-rounding noise). */
  over: boolean
}

/** Spend vs. a cap, from plain totals (e.g. a dashboard summary). */
export function budgetStatus(spent: number, budget: number): BudgetStatus {
  const s = round2(spent)
  const b = round2(budget)
  return {
    spent: s,
    budget: b,
    remaining: round2(b - s),
    pct: b > 0 ? Math.max(s / b, 0) : 0,
    over: s > b + BALANCE_EPSILON,
  }
}

/** Overall trip budget vs. total spend. */
export function tripBudgetStatus(data: TripData, budget: number): BudgetStatus {
  return budgetStatus(tripTotal(data), budget)
}

export type CategoryBudgetStatus = BudgetStatus & { category: Category }

/**
 * Per-category caps vs. that category's spend. Only capped categories are
 * returned, largest cap first; categories with no spend still appear so an
 * untouched cap reads as 0%.
 */
export function categoryBudgetStatus(
  data: TripData,
  caps: Partial<Record<Category, number>>,
): CategoryBudgetStatus[] {
  const spentByCategory = new Map<Category, number>(
    categoryBreakdown(data).map((c) => [c.category, c.total]),
  )
  return CATEGORIES.flatMap((category) => {
    const cap = caps[category]
    if (cap === undefined || cap <= 0) return []
    return [{ category, ...budgetStatus(spentByCategory.get(category) ?? 0, cap) }]
  }).sort((a, b) => b.budget - a.budget)
}

export type Pace = 'over' | 'fast' | 'on-track'

/** Fraction of the trip's date range elapsed as of `todayISO`, clamped 0–1. */
export function elapsedFraction(
  startISO: string,
  endISO: string,
  todayISO: string,
): number {
  const start = Date.parse(`${startISO}T00:00:00`)
  const end = Date.parse(`${endISO}T00:00:00`)
  const today = Date.parse(`${todayISO}T00:00:00`)
  if (Number.isNaN(start) || Number.isNaN(end) || Number.isNaN(today)) return 0
  // A zero- or negative-length range is fully elapsed once the day arrives.
  if (end <= start) return today >= end ? 1 : 0
  return Math.min(Math.max((today - start) / (end - start), 0), 1)
}

/**
 * How spend is tracking against the calendar: `over` once the budget is
 * exceeded, `fast` when a larger share of the budget is spent than the trip is
 * elapsed (on course to overspend), else `on-track`. `tolerance` widens the
 * on-track band so a small lead doesn't read as a warning.
 */
export function budgetPace(
  spentPct: number,
  elapsedPct: number,
  tolerance = 0.1,
): Pace {
  if (spentPct > 1) return 'over'
  if (spentPct > elapsedPct + tolerance) return 'fast'
  return 'on-track'
}
