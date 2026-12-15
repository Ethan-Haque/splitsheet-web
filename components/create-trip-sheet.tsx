'use client'

import { useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'
import { ThemeToggle } from '@/components/theme-toggle'
import { CreateTripFlow, CREATE_PANEL_VT } from '@/components/create-trip/create-trip-flow'

/**
 * /trips/new opened directly (a bookmark, a reload, a shared link). From the
 * dashboard the same flow opens as a dialog instead; here it is a card under
 * the app bar, so the page still reads as Splitsheet.
 */
export function CreateTripSheet({
  onCreated,
  onCancel,
}: {
  onCreated: (tripId: string) => void
  onCancel: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Back to dashboard"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          <div className="mr-auto">
            <BrandMark />
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="px-4 py-6 sm:py-12">
        <section
          ref={panelRef}
          aria-labelledby="create-trip-title"
          style={{ viewTransitionName: CREATE_PANEL_VT }}
          className="mx-auto flex max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          <CreateTripFlow panelRef={panelRef} onCreated={onCreated} onCancel={onCancel} />
        </section>
      </main>
    </div>
  )
}
