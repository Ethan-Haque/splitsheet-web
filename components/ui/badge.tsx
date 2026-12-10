import { cn } from '@/lib/utils'

/**
 * A small rounded label next to a name or a heading: "you", "View only",
 * "Can edit". `highlight` marks the one that is about the reader.
 */
export function Badge({
  highlight = false,
  className,
  children,
}: {
  highlight?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px]',
        highlight ? 'bg-primary/10 text-foreground' : 'bg-secondary text-secondary-foreground',
        className,
      )}
    >
      {children}
    </span>
  )
}
