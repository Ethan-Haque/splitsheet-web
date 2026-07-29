'use client'

import { LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { round2, type TripData } from '@/lib/expense-data'
import { BalanceAmount } from '@/components/balance-amount'
import { CHART_BG } from '@/components/person-avatar'

export function SheetTabs({
  data,
  balances,
  activePersonId,
  onSelect,
}: {
  data: TripData
  balances: Record<string, number>
  activePersonId: string | null
  onSelect: (personId: string | null) => void
}) {
  return (
    <nav
      aria-label="Sheets"
      // The bottom padding is the iOS home-indicator inset, so the last row of
      // tabs is not sitting under the bar. It resolves to 0 everywhere else,
      // and needs viewport-fit=cover to be non-zero at all — set in app/layout.
      className="flex items-end gap-1 overflow-x-auto border-t border-border bg-muted/60 px-4 pb-[env(safe-area-inset-bottom)] pt-1.5 sm:px-6"
    >
      <TabButton active={activePersonId === null} onClick={() => onSelect(null)}>
        <LayoutGrid className="size-3.5 text-primary" aria-hidden />
        Overview
      </TabButton>

      {data.people.map((p) => (
        <TabButton
          key={p.id}
          active={activePersonId === p.id}
          onClick={() => onSelect(p.id)}
        >
          <span
            className={cn('size-2 rounded-full', CHART_BG[p.color])}
            aria-hidden
          />
          {p.name}
          <BalanceAmount
            amount={round2(balances[p.id] ?? 0)}
            currency={data.currencyCode}
            className="text-[10px]"
          />
        </TabButton>
      ))}
    </nav>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md border border-b-0 px-3 py-2 text-xs font-medium transition-colors sm:py-1.5',
        // The active tab drops its bottom border to merge with the card below,
        // and the inset shadow draws the accent line on top — a real top border
        // would change the tab's height and shift the row every time the
        // selection moved.
        active
          ? 'border-border bg-card text-foreground shadow-[0_-1px_0_0_var(--color-primary)]'
          : 'border-transparent text-muted-foreground hover:bg-card/60 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}
