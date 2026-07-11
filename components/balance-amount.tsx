import { cn } from '@/lib/utils'
import { balanceDirection, formatMoney } from '@/lib/expense-data'

const DIRECTION_TEXT = {
  up: 'text-primary',
  down: 'text-destructive',
  even: 'text-muted-foreground',
} as const

/** A signed, direction-colored money amount: green up, red down, muted even. */
export function BalanceAmount({
  amount,
  currency,
  className,
}: {
  amount: number
  /** ISO 4217 code (e.g. 'JPY'); defaults to USD. */
  currency?: string
  className?: string
}) {
  const direction = balanceDirection(amount)
  return (
    <span
      className={cn(
        'font-mono tabular-nums',
        DIRECTION_TEXT[direction],
        className,
      )}
    >
      {direction === 'up' ? '+' : ''}
      {formatMoney(amount, currency)}
    </span>
  )
}
