import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: { button: 'size-6', icon: 'size-3.5' },
  /** Grows to a tap target below sm, where these sit in ledger rows. */
  touch: { button: 'size-6 max-sm:size-8', icon: 'size-3.5 max-sm:size-4' },
} as const

/**
 * A square icon-only button, optionally revealed by hovering its row.
 *
 * `reveal` keeps the control out of the way until the row is pointed at, and is
 * deliberately undone on coarse pointers: a touch device has no hover, so a
 * button that waits for one is simply unreachable. Focus restores it too, so it
 * stays tabbable either way.
 *
 * `label` is required rather than optional — the icon is decorative, so without
 * one the button reaches the accessibility tree unnamed.
 */
export function IconButton({
  icon: Icon,
  label,
  onClick,
  tone = 'neutral',
  size = 'sm',
  reveal = false,
  className,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  tone?: 'neutral' | 'destructive'
  size?: keyof typeof SIZES
  reveal?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity',
        SIZES[size].button,
        tone === 'destructive'
          ? 'hover:bg-destructive/10 hover:text-destructive'
          : 'hover:bg-muted hover:text-foreground',
        reveal &&
          'opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100',
        className,
      )}
    >
      <Icon className={SIZES[size].icon} aria-hidden />
    </button>
  )
}
