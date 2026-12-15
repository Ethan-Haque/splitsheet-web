'use client'

import { useEffect, useRef } from 'react'
import { LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { round2 } from '@/lib/expense-data'
import { useCurrentUser } from '@/lib/auth-store'
import type { Trip } from '@/lib/trips-data'
import { BalanceAmount } from '@/components/balance-amount'
import { PersonAvatar } from '@/components/person-avatar'

export function SheetTabs({
  data,
  balances,
  activePersonId,
  onSelect,
}: {
  data: Trip
  balances: Record<string, number>
  activePersonId: string | null
  onSelect: (personId: string | null) => void
}) {
  const userId = useCurrentUser().id
  const navRef = useRef<HTMLElement>(null)

  // The signed-in user's own sheet leads, right after the Overview: it is the
  // one they open most, and on a phone it would otherwise scroll off the end.
  const people = [...data.people].sort(
    (a, b) => Number(b.userId === userId) - Number(a.userId === userId),
  )

  // Keep the open tab in view when it changes from outside the bar (a deep
  // link, or a person picked elsewhere on the page).
  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activePersonId])

  return (
    <nav
      ref={navRef}
      aria-label="Sheets"
      // The bottom padding is the iOS home-indicator inset, so the last row of
      // tabs is not sitting under the bar. It resolves to 0 everywhere else,
      // and needs viewport-fit=cover to be non-zero at all — set in app/layout.
      className="flex items-end gap-1 overflow-x-auto border-t border-border bg-muted/60 px-4 pb-[env(safe-area-inset-bottom)] pt-1.5 [scrollbar-width:none] sm:px-6"
    >
      <TabButton
        active={activePersonId === null}
        cover={data.cover}
        onClick={() => onSelect(null)}
      >
        <LayoutGrid className="size-3.5 text-muted-foreground" aria-hidden />
        Overview
      </TabButton>

      {people.map((p) => {
        const isMe = !!p.userId && p.userId === userId
        return (
          <TabButton
            key={p.id}
            active={activePersonId === p.id}
            cover={data.cover}
            onClick={() => onSelect(p.id)}
          >
            <PersonAvatar person={p} size="sm" />
            {isMe ? (
              <>
                You<span className="sr-only"> ({p.name})</span>
              </>
            ) : (
              p.name
            )}
            <BalanceAmount
              amount={round2(balances[p.id] ?? 0)}
              currency={data.currencyCode}
              className="text-[10px]"
            />
          </TabButton>
        )
      })}
    </nav>
  )
}

function TabButton({
  active,
  cover,
  onClick,
  children,
}: {
  active: boolean
  /** The trip's cover gradient, drawn as the open tab's accent. */
  cover: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-t-md border border-b-0 px-3 text-xs font-medium transition-colors sm:min-h-0 sm:py-1.5',
        // The active tab drops its bottom border to merge with the card below.
        active
          ? 'border-border bg-card text-foreground'
          : 'border-transparent text-muted-foreground hover:bg-card/60 hover:text-foreground',
      )}
    >
      {/* The accent is an overlay, not a border: a real top border would change
          the tab's height and shift the row every time the selection moved. */}
      {active && (
        <span className={cn('absolute inset-x-0 top-0 h-0.5', cover)} aria-hidden />
      )}
      {children}
    </button>
  )
}
