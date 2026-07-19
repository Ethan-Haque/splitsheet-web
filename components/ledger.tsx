'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Shared column slots for the ledger tables. Both sheets must render the same
 * slots in the same order — that is what keeps every column boundary in the
 * same place, so switching tabs never reflows the rows the user is reading.
 */
export const COL = {
  date: 'w-12 shrink-0',
  payer: 'w-20 shrink-0 lg:w-28',
  mid: 'hidden w-24 shrink-0 md:block', // Overview: category · person: amount
  wide: 'hidden w-28 shrink-0 lg:block', // Overview: split · person: own share
  money: 'w-24 shrink-0 text-right',
  gutter: 'w-6 shrink-0',
  actions: 'w-13 shrink-0',
} as const

/**
 * The single-line row on sm+. Shared so both sheets get the same padding and
 * height: the min-height clears the Overview's ringed split avatars, which are
 * taller than a line of text, and would otherwise make its rows the taller of
 * the two.
 */
export const LEDGER_ROW = 'hidden min-h-11 items-center gap-3 px-3 py-2.5 sm:flex sm:px-4'

/**
 * The stacked two-line row below sm. Its min-height matches the Overview's,
 * whose row-action buttons are sized for touch and set the taller rhythm.
 */
export const LEDGER_ROW_STACKED =
  'flex min-h-17.5 flex-col justify-center gap-0.5 px-3 py-2.5 sm:hidden'

export function LedgerCard({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        // overflow-x-clip, not overflow-hidden: hidden would make this a scroll
        // container and freeze the sticky header row against the card. Rounding
        // the edge children replaces the corner clipping that came with it.
        'overflow-x-clip rounded-lg border border-border bg-card',
        '[&>*:first-child]:rounded-t-lg [&>*:last-child]:rounded-b-lg',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Column captions; hidden below sm where rows stack into two lines. */
export function LedgerHeaderRow({ children }: { children: React.ReactNode }) {
  return (
    // Sticks to <main>, the screen's only scroll container, so the captions land
    // flush under the toolbar. bg-card backs the translucent strip: once it
    // detaches it has rows passing beneath it, not the card, to composite over.
    <div className="sticky top-0 z-10 hidden bg-card sm:block">
      <div className="flex items-center gap-3 rounded-t-lg border-b border-border bg-muted/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-4">
        {children}
      </div>
    </div>
  )
}

export function LedgerFooterRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t-2 border-border bg-muted/60 px-3 py-2.5 text-sm sm:px-4">
      {children}
    </div>
  )
}

export function RowDeleteButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 max-sm:size-8"
    >
      <Trash2 className="size-3.5 max-sm:size-4" aria-hidden />
    </button>
  )
}

export function RowEditButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 max-sm:size-8"
    >
      <Pencil className="size-3.5 max-sm:size-4" aria-hidden />
    </button>
  )
}

/**
 * Header card at the top of every sheet. Both sheets use the same shell so
 * the ledger below starts at the same height on every tab.
 */
export function SheetHeader({
  leading,
  title,
  subtitle,
  children,
}: {
  leading?: React.ReactNode
  title: React.ReactNode
  subtitle?: string
  children?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-foreground">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {children && (
        <div className="flex shrink-0 items-center justify-between gap-5 sm:justify-end">
          {children}
        </div>
      )}
    </div>
  )
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-right">
      <div className="font-mono text-sm font-medium tabular-nums text-foreground">
        {value}
      </div>
      <div className="whitespace-nowrap text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </div>
  )
}
