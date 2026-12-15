'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconButton } from '@/components/ui/icon-button'
import { useSheetChrome } from '@/lib/sheet-chrome'
import { useScrolledPast, useStuckAgainstTop } from '@/lib/use-scrolled-past'

/**
 * Scroll offsets that fold SheetHeader into its bar. The gap between them has
 * to clear the height the fold removes. See `useScrolledPast` for why a single
 * threshold cannot hold.
 */
const HEADER_COLLAPSE_AT = 120
const HEADER_EXPAND_AT = 40

/**
 * Shared column slots for the ledger tables. Both sheets must render the same
 * slots in the same order. That is what keeps every column boundary in the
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

/**
 * Pass `label` on the cards that really are tables: the ones with a
 * LedgerHeaderRow naming their columns. That opts the card into ARIA table
 * semantics, so the column a value sits under is announced with it instead of
 * the rows reading as one long run of text. The cards used as plain stacks
 * (settlements, members, the import preview) leave it off and stay generic
 * divs, which is what they are.
 */
export function LedgerCard({
  className,
  label,
  children,
}: {
  className?: string
  label?: string
  children: React.ReactNode
}) {
  return (
    <div
      role={label ? 'table' : undefined}
      aria-label={label}
      className={cn(
        // overflow-x-clip, not overflow-hidden: hidden would make this a scroll
        // container and freeze the sticky header row against the card. Rounding
        // the edge children replaces the corner clipping that came with it.
        // relative anchors LedgerHeaderRow's stuck-state sentinel to the top edge.
        'relative overflow-x-clip rounded-lg border border-border bg-card',
        '[&>*:first-child]:rounded-t-lg [&>*:last-child]:rounded-b-lg',
        className,
      )}
    >
      {children}
    </div>
  )
}

/**
 * The look of a caption strip, shared with the dashboard's tables, which sit
 * outside a sheet and so render a plain (non-sticky) strip with these classes.
 */
export const LEDGER_CAPTION_STRIP =
  'flex items-center gap-3 rounded-t-lg border-b border-border bg-muted/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-4'

/** Column captions; hidden below sm where rows stack into two lines. */
export function LedgerHeaderRow({ children }: { children: React.ReactNode }) {
  const { stuck, setStuck } = useSheetChrome()
  const sentinel = useStuckAgainstTop('--sheet-bar-h', setStuck)

  return (
    <>
      {/* Pinned to LedgerCard's top edge (what its `relative` is for), outside
          the sticky wrapper, since a sentinel within it rides along and never
          crosses. It takes the card's [&>*:first-child]:rounded-t-lg, which is
          fine: the caption strip below carries its own rounding. */}
      <div ref={sentinel} className="absolute inset-x-0 top-0 h-px" aria-hidden />
      {/* Parks beneath the collapsed sheet header rather than at the top of
          <main>: both are sticky in the same scroll container, and the header
          gets there first. Marked presentational so the caption strip below is
          still owned by the table, which ARIA needs for the row to count. */}
      <div role="presentation" className="sticky top-(--sheet-bar-h) z-10 hidden sm:block">
        <div
          role="row"
          data-stuck={stuck ? '' : undefined}
          // Goes opaque for the duration of a sheet cross-fade; globals.css says why.
          data-vt-opaque="captions"
          // Detached, the strip has rows passing beneath it rather than the card,
          // so it goes translucent and lifts off them. backdrop-blur is always on:
          // backdrop-filter cannot animate up from none, and while attached it sits
          // on the opaque card with nothing to sample, so it costs nothing there.
          className={cn(
            LEDGER_CAPTION_STRIP,
            'backdrop-blur-sm',
            'transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none',
            'data-stuck:border-border/80 data-stuck:bg-card/85 data-stuck:shadow-md',
          )}
        >
          {children}
        </div>
      </div>
    </>
  )
}

export function LedgerFooterRow({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="row"
      className="flex items-center gap-3 border-t-2 border-border bg-muted/60 px-3 py-2.5 text-sm sm:px-4"
    >
      {children}
    </div>
  )
}

/**
 * A column caption. Only meaningful inside a LedgerHeaderRow, whose card is
 * labelled — see LedgerCard.
 */
export function Caption({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <span role="columnheader" className={className}>
      {children}
    </span>
  )
}

/** One value in a ledger row. Mirrors Caption so the two stay in step. */
export function Cell({
  className,
  children,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span role="cell" className={className} {...props}>
      {children}
    </span>
  )
}

export function RowDeleteButton(props: { label: string; onClick: () => void }) {
  return <IconButton icon={Trash2} tone="destructive" size="touch" reveal {...props} />
}

export function RowEditButton(props: { label: string; onClick: () => void }) {
  return <IconButton icon={Pencil} size="touch" reveal {...props} />
}

/**
 * Header card at the top of every sheet. Both sheets use the same shell so
 * the ledger below starts at the same height on every tab, which is also what
 * lets the fold state carry across a tab switch exactly rather than
 * approximately, since the fold and the caption strip's park line then sit at
 * the same scroll offsets on every sheet.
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
  // The card only orients someone arriving on the sheet, so it folds to a bar
  // once they start reading the ledger. Sticky, so the stats stay legible the
  // whole way down rather than being scrolled off.
  const { compact, setCompact } = useSheetChrome()
  const ref = useScrolledPast(HEADER_COLLAPSE_AT, HEADER_EXPAND_AT, setCompact)

  return (
    <div
      ref={ref}
      data-compact={compact ? '' : undefined}
      // Goes opaque for the duration of a sheet cross-fade; globals.css says why.
      data-vt-opaque="header"
      // Everything about the fold is gated behind sm:. Below it the header is an
      // ordinary card that scrolls away: there is no caption strip down there to
      // park a bar above (LedgerHeaderRow is hidden sm:block) and the tab bar
      // already names the sheet, so folding only cost a lurch. It also spares us
      // the one transition the browser cannot run: flex-direction, which the
      // phone layout alone changed.
      className={cn(
        'group/header mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4',
        'sm:sticky sm:top-0 sm:z-20 sm:flex-row sm:items-center sm:justify-between',
        // backdrop-blur is always on: backdrop-filter cannot animate up from
        // none, and while the card is opaque it has nothing to sample anyway.
        'backdrop-blur-sm transition-[height,padding,background-color,box-shadow] duration-200 motion-reduce:transition-none',
        'sm:data-compact:h-(--sheet-bar-h) sm:data-compact:px-4 sm:data-compact:py-1',
        'sm:data-compact:bg-card/85 sm:data-compact:shadow-md',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {/* Stays through the fold — callers size it down rather than dropping it,
            so the identity of the sheet survives and the title lane never jumps. */}
        {leading && <span className="shrink-0">{leading}</span>}
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-foreground transition-[font-size] duration-200 sm:group-data-compact/header:text-base motion-reduce:transition-none">
            {title}
          </h2>
          {subtitle && (
            // Driven by the attribute like every other collapse style, so the
            // sm: gate applies to it too.
            <div className="grid grid-rows-[1fr] opacity-100 transition-[grid-template-rows,opacity] duration-200 sm:group-data-compact/header:grid-rows-[0fr] sm:group-data-compact/header:opacity-0 motion-reduce:transition-none">
              <p className="overflow-hidden text-xs text-muted-foreground">
                {subtitle}
              </p>
            </div>
          )}
        </div>
      </div>
      {children && (
        <div className="flex shrink-0 items-center justify-between gap-5 empty:hidden sm:justify-end">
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

/**
 * One figure in a header card's stat strip (a `<dl>` of cells split by rules):
 * a caption over a mono value. The big sibling of `Stat`.
 */
export function StatCell({
  label,
  value,
  className,
}: {
  label: string
  value: React.ReactNode
  className?: string
}) {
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
