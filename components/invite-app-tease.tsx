import { Check } from 'lucide-react'
import type { InvitePreview } from '@/lib/api'
import { PersonAvatar } from '@/components/person-avatar'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Bar widths per mock row. A fixed list rather than randomness so the server
 * and client render identical markup.
 */
const ROWS = [
  { description: 'w-28', amount: 'w-12' },
  { description: 'w-20', amount: 'w-9' },
  { description: 'w-32', amount: 'w-14' },
  { description: 'w-24', amount: 'w-10' },
  { description: 'w-16', amount: 'w-12' },
  { description: 'w-28', amount: 'w-9' },
  { description: 'w-20', amount: 'w-11' },
] as const

const POINTS = [
  'Log an expense and pick who it covers',
  'Balances update for everyone as you go',
  'Settle up in the fewest possible payments',
]

/**
 * What the invitee is signing up for: the expense ledger with its data
 * redacted. The column captions stay legible — they are what makes the block
 * read as a shared spreadsheet instead of a loading state.
 *
 * The mock rebuilds the ledger's look rather than importing `LedgerCard` and
 * friends from `components/ledger.tsx`. `LedgerHeaderRow` calls
 * `useSheetChrome`, which throws outside a `SheetChromeProvider`, and its
 * sticky-park behaviour means nothing off the trip screen.
 */
export function InviteAppTease({ members }: { members: InvitePreview['members'] }) {
  return (
    <div className="w-full">
      <h2 className="text-sm font-semibold text-foreground">
        Here&apos;s the sheet you&apos;re joining
      </h2>

      <div className="mt-3 overflow-hidden rounded-lg border border-border bg-card" aria-hidden>
        <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          <span className="w-8 shrink-0">Date</span>
          <span className="flex-1">Description</span>
          <span className="w-10 shrink-0">Paid</span>
          <span className="w-14 shrink-0 text-right">Amount</span>
        </div>

        {/* Only the rows dissolve — the total below stays crisp, so the sheet
            reads as a longer one trailing off rather than a cropped image. */}
        <div className="[mask-image:linear-gradient(to_bottom,black_45%,transparent)]">
          {ROWS.map((row, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b border-border/60 px-3 py-2.5"
            >
              <Skeleton className="h-2 w-8 shrink-0" />
              <span className="flex-1">
                <Skeleton className={`h-2.5 ${row.description}`} />
              </span>
              <span className="flex w-10 shrink-0">
                {members.length > 0 ? (
                  <PersonAvatar person={mockPerson(members, i)} size="sm" />
                ) : (
                  <Skeleton className="size-5 rounded-full" />
                )}
              </span>
              <span className="flex w-14 shrink-0 justify-end">
                <Skeleton className={`h-2.5 ${row.amount}`} />
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t-2 border-border bg-muted/60 px-3 py-2.5">
          <span className="flex-1 text-sm font-semibold text-foreground">Total spent</span>
          <Skeleton className="h-3 w-16" />
        </div>
      </div>

      <ul className="mt-4 flex flex-col gap-2">
        {POINTS.map((point) => (
          <li key={point} className="flex items-start gap-2 text-sm text-muted-foreground">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            {point}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Cycles the real members through the mock rows, so it looks like their trip. */
function mockPerson(members: InvitePreview['members'], row: number) {
  const member = members[row % members.length]!
  return { id: `${row}`, name: member.name, color: member.color }
}
