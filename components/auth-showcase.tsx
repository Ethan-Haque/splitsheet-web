import { ArrowRight, Check } from 'lucide-react'
import { LEDGER_CAPTION_STRIP } from '@/components/ledger'
import { PersonAvatar } from '@/components/person-avatar'
import type { Person } from '@/lib/expense-data'
import { cn } from '@/lib/utils'

/** What the app does, in three lines. Shared with the invite page's tease. */
export const PRODUCT_POINTS = [
  'Log an expense and pick who it covers',
  'Balances update for everyone as you go',
  'Settle up in the fewest possible payments',
] as const

const PRIYA: Person = { id: 'p', name: 'Priya', color: 1 }
const SAM: Person = { id: 's', name: 'Sam', color: 2 }
const JORDAN: Person = { id: 'j', name: 'Jordan', color: 3 }
const ALEX: Person = { id: 'a', name: 'Alex', color: 4 }

/**
 * A made-up trip whose figures add up: $960.00 between four is $240.00 each,
 * which leaves Priya owed $180.00 and Jordan square, so it settles in two
 * payments. Static, so server and client render identical markup.
 */
const ROWS = [
  { description: 'Cabin, two nights', paidBy: PRIYA, amount: '420.00' },
  { description: 'Groceries', paidBy: SAM, amount: '86.40' },
  { description: 'Gondola tickets', paidBy: JORDAN, amount: '240.00' },
  { description: 'Dinner in town', paidBy: ALEX, amount: '151.60' },
  { description: 'Gas', paidBy: SAM, amount: '62.00' },
] as const

const TRANSFERS = [
  { from: SAM, to: PRIYA, amount: '91.60' },
  { from: ALEX, to: PRIYA, amount: '88.40' },
] as const

/** Row-header column, like a spreadsheet's numbered rows. */
const NUM = 'w-5 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground'
const MONEY = 'w-20 shrink-0 text-right font-mono text-sm tabular-nums'

/**
 * The signed-out pages' second column: a finished trip sheet, so a visitor
 * sees what they're signing up for before they sign up.
 *
 * Built from plain spans rather than LedgerCard and friends: those carry
 * table roles (and LedgerHeaderRow needs a SheetChromeProvider), and this is
 * a picture, hidden from assistive tech. The headline and points carry the
 * same message in text.
 */
export function AuthShowcase() {
  return (
    <div className="w-full">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">
        Shared trip expenses
      </p>
      <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground text-balance">
        Split your next trip without the spreadsheet math.
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Everyone logs what they pay; Splitsheet works out who owes whom.
      </p>

      <div
        aria-hidden
        className="mt-6 overflow-hidden rounded-lg border border-border bg-card shadow-sm"
      >
        <div className="flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">Banff long weekend</p>
            <p className="text-xs text-muted-foreground">4 people · CAD</p>
          </div>
          <span className="flex -space-x-1">
            {[PRIYA, SAM, JORDAN, ALEX].map((p) => (
              <PersonAvatar key={p.id} person={p} size="sm" className="ring-2 ring-card" />
            ))}
          </span>
        </div>

        <div className={cn(LEDGER_CAPTION_STRIP, 'rounded-none border-t')}>
          <span className={cn(NUM, 'text-[11px] font-medium')}>#</span>
          <span className="min-w-0 flex-1">Description</span>
          <span className="w-20 shrink-0">Paid by</span>
          <span className="w-20 shrink-0 text-right">Amount</span>
        </div>

        <div className="divide-y divide-border">
          {ROWS.map((row, i) => (
            <div key={row.description} className="flex items-center gap-3 px-3 py-2 sm:px-4">
              <span className={NUM}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {row.description}
              </span>
              <span className="flex w-20 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <PersonAvatar person={row.paidBy} size="sm" />
                {row.paidBy.name}
              </span>
              <span className={cn(MONEY, 'text-foreground')}>${row.amount}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t-2 border-border bg-muted/60 px-3 py-2.5 sm:px-4">
          <span className={NUM} />
          <span className="flex-1 text-sm font-semibold text-foreground">Total spent</span>
          <span className="text-xs text-muted-foreground">$240.00 each</span>
          <span className={cn(MONEY, 'font-semibold text-foreground')}>$960.00</span>
        </div>

        <div className={cn(LEDGER_CAPTION_STRIP, 'justify-between rounded-none border-t')}>
          <span>Settle up</span>
          <span className="normal-case tracking-normal">2 payments</span>
        </div>
        <div className="divide-y divide-border">
          {TRANSFERS.map((t) => (
            <div key={t.from.id} className="flex items-center gap-2 px-3 py-2 sm:px-4">
              <PersonAvatar person={t.from} size="sm" />
              <span className="text-sm text-foreground">{t.from.name}</span>
              <ArrowRight className="size-3.5 text-muted-foreground" />
              <PersonAvatar person={t.to} size="sm" />
              <span className="flex-1 text-sm text-foreground">{t.to.name}</span>
              <span className={cn(MONEY, 'font-medium text-primary')}>${t.amount}</span>
            </div>
          ))}
        </div>
      </div>

      <ProductPoints className="mt-5" />
    </div>
  )
}

export function ProductPoints({ className }: { className?: string }) {
  return (
    <ul className={cn('flex flex-col gap-2', className)}>
      {PRODUCT_POINTS.map((point) => (
        <li key={point} className="flex items-start gap-2 text-sm text-muted-foreground">
          <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          {point}
        </li>
      ))}
    </ul>
  )
}

/**
 * The showcase's message for phones, where the sheet itself is hidden: two
 * lines above the form, so a first visit still says what this is.
 */
export function AuthIntro() {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-primary">
        Shared trip expenses
      </p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-foreground text-balance">
        Split your next trip without the spreadsheet math.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Everyone logs what they pay; Splitsheet works out who owes whom.
      </p>
    </div>
  )
}
