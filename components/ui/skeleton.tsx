import { cn } from '@/lib/utils'

/**
 * A redacted stand-in for a line of text. Callers set the size, e.g.
 * `<Skeleton className="h-2 w-16" />`.
 *
 * Deliberately not animated: a pulse promises content that is about to arrive,
 * and the only use so far is the invite page's mock ledger, where nothing ever
 * resolves. Add the pulse as an opt-in prop if a real loading state needs one.
 */
function Skeleton({ className }: { className?: string }) {
  return (
    <span
      className={cn('block rounded-full bg-muted-foreground/15', className)}
      aria-hidden
    />
  )
}

export { Skeleton }
