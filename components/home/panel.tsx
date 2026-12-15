import { LEDGER_CAPTION_STRIP } from '@/components/ledger'
import { cn } from '@/lib/utils'

/**
 * A dashboard side panel, built like a ledger card: the title sits in a caption
 * strip, and the body below is ruled rows.
 */
export function Panel({
  id,
  title,
  meta,
  children,
}: {
  /** The heading's id, which labels the section. */
  id: string
  title: React.ReactNode
  /** Short figures at the strip's right end, e.g. a count. */
  meta?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className={cn(LEDGER_CAPTION_STRIP, 'justify-between')}>
        <h2 id={id}>{title}</h2>
        {meta && <span className="normal-case tracking-normal tabular-nums">{meta}</span>}
      </div>
      {children}
    </section>
  )
}
