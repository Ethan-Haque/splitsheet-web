import { cn } from '@/lib/utils'

/**
 * Labelled form row: caption above the control, validation message below.
 *
 * The wrapper is a <label> so the caption is implicitly associated with the
 * control inside it. That association is only well-defined for a single
 * control, so fields that group several (a row of toggles, a picker plus a
 * list) pass `as="div"` and label their own controls.
 */
function Field({
  label,
  error,
  as: Wrapper = 'label',
  children,
}: {
  label: string
  error?: string
  as?: 'label' | 'div'
  children: React.ReactNode
}) {
  return (
    <Wrapper className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </Wrapper>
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
  'rounded-md border border-border bg-background text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring'

/**
 * The look every full-width form control shares. Exported for the handful that
 * are not text inputs — a <select> cannot borrow TextInput.
 */
const CONTROL_CLASS = `w-full px-3 py-1.5 ${CONTROL_BASE}`

/**
 * The standard bordered text input. Separate from Field because not all of
 * these sit in a labelled row — the inline add-a-friend and add-a-member
 * inputs carry their own aria-label instead.
 */
function TextInput({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(CONTROL_CLASS, className)} {...props} />
}

export { CONTROL_BASE, CONTROL_CLASS, Field, TextInput }
