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

export { Field }
