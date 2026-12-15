import { Caption, Cell, LEDGER_CAPTION_STRIP } from '@/components/ledger'
import { formatMoney } from '@/lib/expense-data'
import type { CurrencyTotals } from '@/lib/home-money'
import { cn } from '@/lib/utils'

function signed(n: number, code: string): string {
  if (n === 0) return formatMoney(0, code)
  return `${n > 0 ? '+' : '-'}${formatMoney(Math.abs(n), code)}`
}

function tone(n: number): string {
  return n > 0 ? 'text-primary' : n < 0 ? 'text-destructive' : 'text-foreground'
}

/** Columns of the per-currency table, shared by its captions and rows. */
const CUR_COL = {
  code: 'flex-1',
  money: 'w-24 shrink-0 text-right sm:w-28',
} as const

/**
 * The dashboard's lead, built like a sheet header: who and how many trips on
 * the left, the money as stats on the right. Amounts in different currencies
 * can't be summed, so with more than one currency the stats give way to a small
 * table with a row per currency.
 */
export function MoneySummary({
  displayName,
  tripCount,
  totals,
  actions,
}: {
  displayName: string
  tripCount: number
  totals: CurrencyTotals[]
  /** Primary actions, shown in the card from sm up. */
  actions: React.ReactNode
}) {
  const single = totals.length <= 1
  const only = totals[0] ?? { currencyCode: 'USD', owed: 0, owe: 0, net: 0 }

  return (
    <section aria-label="Balance summary" className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {`${tripCount} ${tripCount === 1 ? 'trip' : 'trips'} · here's where your money stands`}
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-2 sm:flex">{actions}</div>
      </div>

      {single ? (
        <dl className="grid grid-cols-3 divide-x divide-border border-t border-border">
          <MoneyStat label="You're owed" value={formatMoney(only.owed, only.currencyCode)} className="text-primary" />
          <MoneyStat label="You owe" value={formatMoney(only.owe, only.currencyCode)} className="text-destructive" />
          <MoneyStat label="Net balance" value={signed(only.net, only.currencyCode)} className={tone(only.net)} />
        </dl>
      ) : (
        <div role="table" aria-label="Balances by currency" className="border-t border-border">
          <div role="row" className={cn(LEDGER_CAPTION_STRIP, 'rounded-none')}>
            <Caption className={CUR_COL.code}>Currency</Caption>
            <Caption className={cn(CUR_COL.money, 'hidden sm:block')}>Owed</Caption>
            <Caption className={cn(CUR_COL.money, 'hidden sm:block')}>Owe</Caption>
            <Caption className={CUR_COL.money}>Net</Caption>
          </div>
          <div className="divide-y divide-border">
            {totals.map((t) => (
              <div key={t.currencyCode} role="row" className="flex items-center gap-3 px-3 py-2.5 text-sm sm:px-4">
                <Cell className={cn(CUR_COL.code, 'font-mono text-xs font-semibold text-muted-foreground')}>
                  {t.currencyCode}
                </Cell>
                <Cell className={cn(CUR_COL.money, 'hidden font-mono tabular-nums text-primary sm:block')}>
                  {formatMoney(t.owed, t.currencyCode)}
                </Cell>
                <Cell className={cn(CUR_COL.money, 'hidden font-mono tabular-nums text-destructive sm:block')}>
                  {formatMoney(t.owe, t.currencyCode)}
                </Cell>
                <Cell className={cn(CUR_COL.money, 'font-mono font-semibold tabular-nums', tone(t.net))}>
                  {signed(t.net, t.currencyCode)}
                </Cell>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

/** One figure in the summary's stat strip: mono value over a caption, like `Stat`. */
function MoneyStat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-0 px-3 py-3 sm:px-4">
      <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className={cn('mt-0.5 truncate font-mono text-base font-semibold tabular-nums sm:text-xl', className)}>
        {value}
      </dd>
    </div>
  )
}
