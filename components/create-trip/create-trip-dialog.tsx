'use client'

import { useLayoutEffect, useRef } from 'react'
import { CreateTripFlow, CREATE_PANEL_VT } from '@/components/create-trip/create-trip-flow'

/**
 * New trip as a modal over the dashboard. The dashboard owns when it is open
 * and runs the morph in and out (see `useCreateTripDialog`); this is the frame:
 * a native modal <dialog>, so focus is trapped and the page behind is inert.
 * Below sm it docks to the bottom as a sheet.
 */
export function CreateTripDialog({
  onCreated,
  onClose,
}: {
  onCreated: (tripId: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const dismissRef = useRef<(() => void) | null>(null)
  // A press that starts inside the panel and ends on the backdrop (a text
  // selection dragged out) must not close it.
  const pressedBackdrop = useRef(false)

  // Layout effect, not a passive one: the open morph flushes this render
  // synchronously and captures right after, so the dialog has to be showing by
  // then. The cleanup closes it so StrictMode's remount can open it again.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="create-trip-title"
      onCancel={(e) => {
        // Escape: run our own (animated) close rather than the native snap.
        e.preventDefault()
        ;(dismissRef.current ?? onClose)()
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current
      }}
      onClick={(e) => {
        if (e.target === ref.current && pressedBackdrop.current) (dismissRef.current ?? onClose)()
      }}
      style={{ viewTransitionName: CREATE_PANEL_VT }}
      className={[
        'flex-col overflow-hidden border border-border bg-card p-0 open:flex text-card-foreground shadow-2xl',
        'backdrop:bg-black/45 backdrop:backdrop-blur-[2px]',
        // Centred card from sm up; a bottom sheet below it.
        'm-auto w-[calc(100vw-2rem)] max-w-lg rounded-xl max-h-[min(44rem,calc(100dvh-4rem))]',
        'max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:max-h-[92dvh]',
        'max-sm:pb-[env(safe-area-inset-bottom)]',
      ].join(' ')}
    >
      {/* Fills the dialog, so a click on the dialog element itself is the backdrop. */}
      <div className="flex min-h-0 flex-1 flex-col">
        <CreateTripFlow
          panelRef={ref}
          onCreated={onCreated}
          onCancel={onClose}
          dismissRef={dismissRef}
        />
      </div>
    </dialog>
  )
}
