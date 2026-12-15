import { Link, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Caption, Cell, LEDGER_CAPTION_STRIP, LedgerCard, LedgerFooterRow } from '@/components/ledger'
import { cn } from '@/lib/utils'

const STEPS = [
  {
    title: 'Start a trip',
    body: 'Name it, pick a currency, and set a budget if you like.',
  },
  {
    title: 'Bring your crew',
    body: 'Share an invite link, or add friends by email to pull them in.',
  },
  {
    title: 'Log what you spend',
    body: 'Split each bill evenly, by shares, or item by item. Balances update live.',
  },
] as const

/** Row-header column, like a spreadsheet's numbered rows. */
const NUM = 'w-6 shrink-0 text-right font-mono tabular-nums'

/**
 * First run: no trips yet, so there's no money to show. The page is an empty
 * sheet: the welcome on top, and the three steps as numbered rows in a table
 * that the trips will fill.
 */
export function WelcomeEmpty({
  displayName,
  onCreateTrip,
  onJoin,
}: {
  displayName: string
  onCreateTrip: (e: React.MouseEvent<HTMLElement>) => void
  onJoin: () => void
}) {
  return (
    <section aria-labelledby="welcome-title" className="flex flex-col gap-4">
      <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">
          Welcome, {displayName}
        </p>
        <h1
          id="welcome-title"
          className="mt-1.5 text-xl font-semibold tracking-tight text-foreground text-balance sm:text-2xl"
        >
          Split your next trip without the spreadsheet math.
        </h1>
        <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
          Everyone logs what they pay; Splitsheet works out who owes whom, in the
          fewest payments.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={onCreateTrip} className="h-9 gap-1.5 px-3.5">
            <Plus className="size-4" aria-hidden />
            New trip
          </Button>
          <Button variant="outline" onClick={onJoin} className="h-9 gap-1.5 px-3.5">
            <Link className="size-4" aria-hidden />
            Join with link
          </Button>
        </div>
      </div>

      <LedgerCard label="How it works" className="overflow-hidden">
        <div role="row" className={LEDGER_CAPTION_STRIP}>
          <Caption className={NUM}>#</Caption>
          <Caption className="w-40 shrink-0">Step</Caption>
          <Caption className="hidden min-w-0 flex-1 sm:block">What happens</Caption>
        </div>
        <div role="rowgroup" className="divide-y divide-border">
          {STEPS.map((step, i) => (
            <div
              key={step.title}
              role="row"
              className="flex flex-col gap-0.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-4"
            >
              <span className="flex items-center gap-3 sm:contents">
                <Cell className={cn(NUM, 'text-xs text-muted-foreground')}>{i + 1}</Cell>
                <Cell className="text-sm font-medium text-foreground sm:w-40 sm:shrink-0">
                  {step.title}
                </Cell>
              </span>
              <Cell className="pl-9 text-xs text-muted-foreground sm:min-w-0 sm:flex-1 sm:pl-0 sm:text-sm">
                {step.body}
              </Cell>
            </div>
          ))}
        </div>
        <LedgerFooterRow>
          <span className={NUM} aria-hidden />
          <Cell className="text-xs text-muted-foreground">Your trips will appear here.</Cell>
        </LedgerFooterRow>
      </LedgerCard>
    </section>
  )
}
