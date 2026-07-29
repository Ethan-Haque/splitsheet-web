import { cn } from '@/lib/utils'

/**
 * A rounded on/off chip — used wherever a set of people is picked by tapping
 * them (who an expense splits between, who comes on a new trip).
 *
 * `aria-pressed` rather than a checkbox: these are buttons that take effect
 * immediately, not fields collected on submit.
 */
export function TogglePill({
  pressed,
  onClick,
  title,
  className,
  children,
}: {
  pressed: boolean
  onClick: () => void
  title?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        pressed
          ? 'border-transparent bg-primary/10 text-foreground'
          : 'border-input text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  )
}
