'use client'

import { createContext, useContext, useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * What a single-control Field tells the TextInput inside it, so the input can
 * point screen readers at the message below it without every caller threading
 * ids through by hand.
 */
const FieldContext = createContext<{
  describedBy?: string
  invalid: boolean
} | null>(null)

/**
 * Labelled form row: caption above the control, validation message below.
 *
 * The wrapper is a <label> so the caption is implicitly associated with the
 * control inside it. That association is only well-defined for a single
 * control, so fields that group several (a row of toggles, a picker plus a
 * list) pass `as="div"` and label their own controls; those also skip the
 * automatic aria wiring, which would otherwise mark every control invalid.
 *
 * `hint` sits under the control and stays put while an error shows beneath
 * it. `children` there may be anything: a requirements checklist, say.
 */
function Field({
  label,
  error,
  hint,
  as: Wrapper = 'label',
  children,
}: {
  label: string
  error?: React.ReactNode
  hint?: React.ReactNode
  as?: 'label' | 'div'
  children: React.ReactNode
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  const caption = (
    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
      {label}
    </span>
  )
  const notes = (
    <>
      {hint && (
        <div id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </div>
      )}
      {error && (
        <span id={errorId} className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  )

  if (Wrapper === 'div') {
    return (
      <div className="flex flex-col gap-1.5">
        {caption}
        {children}
        {notes}
      </div>
    )
  }

  // Hint and error sit outside the <label>: inside it they would become part
  // of the input's accessible name, and be read again via aria-describedby.
  return (
    <FieldContext.Provider value={{ describedBy: describedBy || undefined, invalid: !!error }}>
      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1.5">
          {caption}
          {children}
        </label>
        {notes}
      </div>
    </FieldContext.Provider>
  )
}

/**
 * The bordered-control *look*, with no box metrics of its own. Controls that
 * are not full-width form rows — a search field insetting itself past an icon,
 * the flex-sized comment composer — compose this with their own width, height
 * and padding. Kept separate from CONTROL_CLASS because tailwind-merge does not
 * treat `px-3` as conflicting with `pl-8`, so layering metrics onto a class
 * string that already carries them leaves both in place and relies on Tailwind's
 * CSS ordering to break the tie.
 */
const CONTROL_BASE =
  'rounded-md border border-border bg-background text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring aria-[invalid=true]:border-destructive'

/**
 * The look every full-width form control shares. Exported for the handful that
 * are not text inputs — a <select> cannot borrow TextInput.
 */
const CONTROL_CLASS = `w-full px-3 py-1.5 ${CONTROL_BASE}`

/**
 * The standard bordered text input. Separate from Field because not all of
 * these sit in a labelled row — the inline add-a-friend and add-a-member
 * inputs carry their own aria-label instead. Inside a Field it picks up
 * `aria-invalid` and `aria-describedby` from it unless given its own.
 */
function TextInput({ className, ...props }: React.ComponentProps<'input'>) {
  const field = useContext(FieldContext)
  return (
    <input
      aria-invalid={field?.invalid || undefined}
      aria-describedby={field?.describedBy}
      className={cn(CONTROL_CLASS, className)}
      {...props}
    />
  )
}

export { CONTROL_BASE, CONTROL_CLASS, Field, TextInput }
