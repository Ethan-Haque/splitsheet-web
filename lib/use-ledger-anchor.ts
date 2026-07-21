'use client'

import { useCallback, useLayoutEffect, useRef } from 'react'

type Anchor = { id: string; offset: number }

// The sm breakpoint (Tailwind default 40rem). At sm+ the sheet header folds to a
// shared fixed-height bar and the ledger columns are pixel-aligned, so a
// preserved scrollTop already lands on the same row across a switch; only below
// it does the reading position need restoring.
const isDesktop = () => window.matchMedia('(min-width: 640px)').matches

/**
 * Keeps the ledger row the user is reading pinned across a phone sheet switch.
 *
 * <main> is the only scroll container and survives the swap, so its scrollTop is
 * preserved as-is — which on sm+ keeps the same row in view for free. Below sm
 * the header does not fold and the two sheets stack different content at
 * different heights, so that same scrollTop lands elsewhere. The one thing that
 * corresponds one-to-one between the sheets is the expense rows (both map the
 * same ids), so we pin on those: read which row sits at the top before the swap,
 * then restore its distance from the top once the incoming sheet has laid out.
 */
export function useLedgerAnchor(viewKey: string) {
  const mainRef = useRef<HTMLElement>(null)
  const anchor = useRef<Anchor | null>(null)

  // Read the reading position off the OUTGOING sheet, before navigation swaps
  // the DOM. Call from the tab-select handler; it reads live layout, so it is
  // correct however far the user has scrolled.
  const capture = useCallback(() => {
    const main = mainRef.current
    if (!main || isDesktop()) {
      anchor.current = null
      return
    }
    const top = main.getBoundingClientRect().top
    for (const row of main.querySelectorAll<HTMLElement>('[data-expense-id]')) {
      const r = row.getBoundingClientRect()
      if (r.bottom > top) {
        // First row not yet scrolled off the top edge.
        anchor.current = { id: row.dataset.expenseId!, offset: r.top - top }
        return
      }
    }
    // Scrolled past the ledger into the sheet's own sections: nothing shared to
    // pin, so leave the scroll where it is.
    anchor.current = null
  }, [])

  // Restore once the incoming sheet has committed, before paint — so the
  // correction never flashes.
  useLayoutEffect(() => {
    const main = mainRef.current
    const a = anchor.current
    anchor.current = null
    if (!main || !a || isDesktop()) return
    const row = main.querySelector<HTMLElement>(
      `[data-expense-id="${CSS.escape(a.id)}"]`,
    )
    if (!row) return
    const top = main.getBoundingClientRect().top
    const delta = row.getBoundingClientRect().top - top - a.offset
    if (delta) main.scrollTop = Math.max(0, main.scrollTop + delta)
  }, [viewKey])

  return { mainRef, capture }
}
