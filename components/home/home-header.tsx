'use client'

import { useState } from 'react'
import { LogOut, Search, Table2, X } from 'lucide-react'
import { AccountSheet } from '@/components/account-sheet'
import { ThemeToggle } from '@/components/theme-toggle'
import { CONTROL_BASE } from '@/components/ui/field'
import { useAuth, useCurrentUser } from '@/lib/auth-store'
import { cn } from '@/lib/utils'

/**
 * The dashboard's top bar. Below sm the search field folds into an icon so the
 * bar holds one row, and sign-out moves into the account sheet.
 */
export function HomeHeader({
  query,
  onQueryChange,
  showSearch = true,
}: {
  query: string
  onQueryChange: (q: string) => void
  /** Off on first run, when there are no trips to search. */
  showSearch?: boolean
}) {
  const user = useCurrentUser()
  const { logout } = useAuth()
  const [accountOpen, setAccountOpen] = useState(false)
  // A typed query keeps the mobile field open, so the filter it applies stays visible.
  const [searchOpen, setSearchOpen] = useState(false)
  const showMobileSearch = searchOpen || query !== ''

  const searchInput = (autoFocus: boolean) => (
    <div className="relative w-full">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onQueryChange('')
            setSearchOpen(false)
          }
        }}
        placeholder="Search trips"
        aria-label="Search trips"
        className={cn(CONTROL_BASE, 'w-full py-1.5 pl-8 pr-3')}
      />
    </div>
  )

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6">
        <div className="mr-auto flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Table2 className="size-5" aria-hidden />
          </span>
          <span className="text-base font-semibold tracking-tight text-foreground">
            Splitsheet
          </span>
        </div>

        {showSearch && (
          <div className="hidden w-full max-w-xs sm:block">{searchInput(false)}</div>
        )}

        {showSearch && (
        <button
          type="button"
          onClick={() => {
            if (showMobileSearch) onQueryChange('')
            setSearchOpen(!showMobileSearch)
          }}
          aria-label={showMobileSearch ? 'Close search' : 'Search trips'}
          aria-expanded={showMobileSearch}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:hidden"
        >
          {showMobileSearch ? (
            <X className="size-4" aria-hidden />
          ) : (
            <Search className="size-4" aria-hidden />
          )}
        </button>
        )}

        <ThemeToggle />
        <button
          type="button"
          onClick={() => setAccountOpen(true)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-chart-1 text-sm font-semibold text-white transition hover:opacity-90"
          title={`${user.displayName}: account and pay details`}
          aria-label={`Account (signed in as ${user.displayName})`}
        >
          {user.displayName.slice(0, 1).toUpperCase()}
        </button>
        {accountOpen && <AccountSheet onClose={() => setAccountOpen(false)} />}
        <button
          type="button"
          onClick={() => logout().catch(() => {})}
          aria-label="Sign out"
          title="Sign out"
          className="hidden size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
        >
          <LogOut className="size-4" aria-hidden />
        </button>
      </div>

      {showSearch && showMobileSearch && (
        <div className="border-t border-border px-4 py-2 sm:hidden">{searchInput(searchOpen)}</div>
      )}
    </header>
  )
}
