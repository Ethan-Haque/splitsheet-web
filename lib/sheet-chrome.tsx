'use client'

import { createContext, useContext, useState } from 'react'

/**
 * Whether the sheet's sticky chrome is in its scrolled-down form.
 *
 * This describes <main>'s scroll position, not the sheet inside it, so it
 * cannot live in a component the tab switch unmounts. Held here, the value is
 * already correct when the incoming sheet's header and caption strip are
 * inserted — so they are *inserted* carrying data-compact/data-stuck, have no
 * before-change style, and their transitions do not run. Owned by the sheet,
 * every switch instead re-derived the value a beat late and replayed the fold
 * and the strip's fade over the top of the arriving ledger.
 *
 * Carrying the value across a switch is exact rather than approximate: every
 * sheet uses the same SheetHeader shell, so the fold and the strip's park line
 * sit at the same scroll offsets on all of them.
 */
type SheetChromeValue = {
  /** The sheet header has folded into its bar. */
  compact: boolean
  setCompact: React.Dispatch<React.SetStateAction<boolean>>
  /** The ledger's caption strip has detached from its card. */
  stuck: boolean
  setStuck: React.Dispatch<React.SetStateAction<boolean>>
}

const SheetChromeContext = createContext<SheetChromeValue | null>(null)

export function SheetChromeProvider({ children }: { children: React.ReactNode }) {
  const [compact, setCompact] = useState(false)
  const [stuck, setStuck] = useState(false)

  return (
    <SheetChromeContext.Provider value={{ compact, setCompact, stuck, setStuck }}>
      {children}
    </SheetChromeContext.Provider>
  )
}

export function useSheetChrome(): SheetChromeValue {
  const ctx = useContext(SheetChromeContext)
  if (!ctx) throw new Error('useSheetChrome must be used within a SheetChromeProvider')
  return ctx
}
