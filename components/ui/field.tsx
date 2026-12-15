'use client'

import { createContext, useContext, useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * What a single-control Field tells the TextInput inside it, so the input can
 * point screen readers at the message below it without every caller threading
 * ids through by hand.
 */
const FieldContext = createContext<{
  /** The caption's id. Naming the input by it alone keeps a button inside the
      label (a show-password toggle) out of the input's accessible name. */
  labelledBy?: string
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
  const labelId = `${id}-label`
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  const caption = (
    <span
      id={Wrapper === 'label' ? labelId : undefined}
      className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
    >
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
    <FieldContext.Provider value={{ labelledBy: labelId, describedBy: describedBy || undefined, invalid: !!error }}>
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
      aria-labelledby={field?.labelledBy}
      aria-invalid={field?.invalid || undefined}
      aria-describedby={field?.describedBy}
      className={cn(CONTROL_CLASS, className)}
      {...props}
    />
  )
}

/**
 * A password TextInput with a show/hide button at its right end. The button
 * sits inside the Field's <label>, which is why TextInput names itself by the
 * caption alone (aria-labelledby): otherwise "Show password" would be read as
 * part of the input's name. The button stays in the tab order after the input,
 * and pressing it leaves focus where it was.
 */
function PasswordInput({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <span className="relative block">
      <TextInput {...props} type={visible ? 'text' : 'password'} className={cn('pr-10', className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        // A fixed name with aria-pressed, not a name that flips: screen readers
        // announce "Show password, toggle button, pressed" when it's on.
        aria-pressed={visible}
        aria-label="Show password"
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </span>
  )
}

export { CONTROL_BASE, CONTROL_CLASS, Field, PasswordInput, TextInput }
