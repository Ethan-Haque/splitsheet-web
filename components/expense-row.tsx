'use client'

import { useState } from 'react'
import { CloudOff, MessageSquare, Pencil, ReceiptText } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatDate,
  formatMoney,
  personById,
  type Expense,
  type Person,
  type TripData,
} from '@/lib/expense-data'
import type { Viewer } from '@/lib/realtime-events'
import { CHART_BG, CHART_RING, PersonAvatar } from '@/components/person-avatar'
import { viewerPerson } from '@/components/presence-avatars'
import { CommentThread } from '@/components/comment-thread'
import { Lightbox } from '@/components/ui/lightbox'
import { assetUrl } from '@/lib/api'
import { useCan } from '@/lib/trip-role'
import { isPendingId } from '@/lib/offline-queue'
import { usePendingAdds } from '@/lib/offline-store'
import { useTrips } from '@/lib/trips-store'
import {
  COL,
  LEDGER_ROW,
  LEDGER_ROW_STACKED,
  Cell,
  RowDeleteButton,
  RowEditButton,
} from '@/components/ledger'

/** Formats a live amount draft, falling back to the raw text mid-keystroke. */
function draftMoney(draft: string, currency: string): string {
  const n = Number.parseFloat(draft)
  return Number.isNaN(n) ? draft || '…' : formatMoney(n, currency)
}

/** "✎ Alice" pill in the editor's member color. */
function EditingChip({ person }: { person: Person }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-white',
        CHART_BG[person.color],
      )}
    >
      <Pencil className="size-2.5" aria-hidden />
      {person.name}
    </span>
  )
}

/**
 * Another member's not-yet-saved expense, rendered live from their presence
 * drafts. Read-only; it becomes a real row when they hit Add.
 */
export function RemoteDraftRow({ data, viewer }: { data: TripData; viewer: Viewer }) {
  const person = viewerPerson(data, viewer)
  const drafts = viewer.editing?.drafts ?? {}
  return (
    <div
      role="row"
      className={cn(
        'flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm ring-1 ring-inset last:border-b-0 sm:px-4',
        CHART_RING[person.color],
      )}
    >
      <Cell className={cn(COL.date, 'hidden font-mono text-xs text-muted-foreground sm:block')}>
        {drafts.date ? formatDate(drafts.date) : ''}
      </Cell>
      <Cell className="flex min-w-0 flex-1 items-center gap-2">
        <span className={cn('truncate', drafts.description ? 'text-foreground' : 'italic text-muted-foreground')}>
          {drafts.description || 'New expense…'}
        </span>
        <EditingChip person={person} />
      </Cell>
      {drafts.paidBy && (
        <Cell className="hidden truncate text-xs text-muted-foreground md:inline">
          Paid {drafts.paidBy}
        </Cell>
      )}
      <Cell className={cn(COL.money, 'font-mono tabular-nums text-muted-foreground')}>
        {drafts.amount !== undefined ? draftMoney(drafts.amount, data.currencyCode) : ''}
      </Cell>
      <Cell className={COL.actions} />
    </div>
  )
}

export function ExpenseRow({
  tripId,
  data,
  expense: e,
  editor,
  commentCount,
  currentUserId,
  canModerate,
  onEdit,
  onDelete,
}: {
  tripId: string
  data: TripData
  expense: Expense
  /** Someone else editing this row right now; their drafts render live. */
  editor?: Viewer
  commentCount: number
  currentUserId: string
  /** The trip owner may delete anyone's comment. */
  canModerate: boolean
  onEdit: () => void
  onDelete: (id: string) => void
}) {
  const [zoom, setZoom] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [showItems, setShowItems] = useState(false)
  const pending = isPendingId(e.id)
  // A row added offline can't be edited or discussed until the server has it.
  const canEdit = useCan('edit') && !pending
  const payer = personById(data, e.paidBy)
  const editorPerson = editor ? viewerPerson(data, editor) : null
  const drafts = editor?.editing?.drafts ?? {}
  const description = drafts.description?.trim() ? drafts.description : e.description
  const date = drafts.date || e.date
  const category = drafts.category ?? e.category
  const payerName = drafts.paidBy ?? payer?.name
  const amountText =
    drafts.amount !== undefined
      ? draftMoney(drafts.amount, data.currencyCode)
      : formatMoney(e.amount, data.currencyCode)
  // A foreign-currency expense shows what was actually paid under the converted amount.
  const originalNote =
    e.original && drafts.amount === undefined ? (
      <span
        className="block text-[10px] leading-tight text-muted-foreground"
        title={`${formatMoney(e.original.amount, e.original.currency)} at 1 ${e.original.currency} = ${e.original.rate} ${data.currencyCode}`}
      >
        <span className="sr-only">paid as </span>
        {formatMoney(e.original.amount, e.original.currency)}
      </span>
    ) : null
  const participantNames = e.participants
    .map((id) => personById(data, id)?.name)
    .filter(Boolean)
    .join(', ')

  const receiptThumb = e.receiptUrl ? (
    <button
      type="button"
      onClick={() => setZoom(true)}
      aria-label={`View receipt for ${e.description}`}
      className="shrink-0 rounded transition hover:opacity-80"
    >
      {/* A user-uploaded image of unknown dimensions — a plain img. */}
      <img
        src={assetUrl(e.receiptUrl)}
        alt=""
        className="size-6 rounded object-cover ring-1 ring-border"
      />
    </button>
  ) : null

  const itemsToggle = e.items ? (
    <button
      type="button"
      onClick={() => setShowItems((v) => !v)}
      aria-label={`Items on ${e.description}`}
      aria-expanded={showItems}
      title="Itemized bill"
      className={cn(
        'flex h-6 shrink-0 items-center rounded-md px-1 text-muted-foreground hover:bg-muted hover:text-foreground max-sm:h-8',
        showItems && 'bg-muted text-foreground',
      )}
    >
      <ReceiptText className="size-3.5 max-sm:size-4" aria-hidden />
    </button>
  ) : null

  const pendingChip = pending ? <PendingChip tempId={e.id} /> : null

  const commentToggle = pending ? null : (
    <button
      type="button"
      onClick={() => setShowComments((v) => !v)}
      aria-label={commentCount > 0 ? `Comments (${commentCount})` : `Comment on ${e.description}`}
      aria-expanded={showComments}
      className={cn(
        'flex h-6 shrink-0 items-center gap-1 rounded-md px-1 text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 max-sm:h-8',
        // Kept visible when a thread exists or is open; otherwise reveals with
        // the row's other actions on hover.
        commentCount > 0 || showComments
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
        showComments && 'bg-muted text-foreground',
      )}
    >
      <MessageSquare className="size-3.5 max-sm:size-4" aria-hidden />
      {commentCount > 0 && (
        <span className="text-[11px] font-medium tabular-nums">{commentCount}</span>
      )}
    </button>
  )

  return (
    // One expense is a rowgroup, not a row: it renders a row per breakpoint
    // (only ever one of them visible) and can unfold a comment thread beneath
    // them.
    <div
      role="rowgroup"
      data-expense-id={e.id}
      data-pending={pending || undefined}
      className={cn(
        'group border-b border-border text-sm transition-colors last:border-b-0 hover:bg-muted/40',
        pending && 'bg-muted/30 text-muted-foreground [&_.text-foreground]:text-muted-foreground',
        editorPerson && cn('ring-1 ring-inset', CHART_RING[editorPerson.color]),
      )}
    >
      {/* Below sm the captions are hidden, so this row carries its own labels
          on a second line instead of matching the column order above. */}
      <div role="row" className={LEDGER_ROW_STACKED}>
        <Cell className="flex items-center gap-3">
          <span className="flex-1 truncate font-medium text-foreground">
            {description}
          </span>
          {receiptThumb}
          {itemsToggle}
          {commentToggle}
          {pendingChip}
          {editorPerson && <EditingChip person={editorPerson} />}
          <span className="text-right font-mono tabular-nums text-foreground">
            {amountText}
            {originalNote}
          </span>
          {canEdit && (
            <>
              <RowEditButton label={`Edit ${e.description}`} onClick={onEdit} />
              <RowDeleteButton
                label={`Delete ${e.description}`}
                onClick={() => onDelete(e.id)}
              />
            </>
          )}
        </Cell>
        <Cell className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{formatDate(date)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{payerName}</span>
          <span aria-hidden>·</span>
          <span>{category}</span>
        </Cell>
      </div>

      <div role="row" className={LEDGER_ROW}>
        <Cell className={cn(COL.date, 'font-mono text-xs text-muted-foreground')}>
          {formatDate(date)}
        </Cell>
        <Cell className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate font-medium text-foreground">
            {description}
          </span>
          {receiptThumb}
          {itemsToggle}
          {commentToggle}
          {pendingChip}
          {editorPerson && <EditingChip person={editorPerson} />}
        </Cell>
        <Cell className={cn(COL.payer, 'flex items-center gap-1.5')}>
          {payer && !drafts.paidBy && <PersonAvatar person={payer} size="sm" />}
          <span className="hidden truncate text-xs text-muted-foreground lg:inline">
            {payerName}
          </span>
        </Cell>
        <Cell className={COL.mid}>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
            {category}
          </span>
        </Cell>
        <Cell className={cn(COL.wide, 'lg:flex lg:-space-x-1')}>
          <span className="sr-only">Split between {participantNames}</span>
          {data.people.map((p) => (
            <PersonAvatar
              key={p.id}
              person={p}
              size="sm"
              faded={!e.participants.includes(p.id)}
              className="ring-2 ring-card"
            />
          ))}
        </Cell>
        <Cell className={cn(COL.money, 'font-mono tabular-nums text-foreground')}>
          {amountText}
          {originalNote}
        </Cell>
        <Cell className={cn(COL.actions, 'flex items-center justify-end gap-1')}>
          {canEdit && (
            <>
              <RowEditButton label={`Edit ${e.description}`} onClick={onEdit} />
              <RowDeleteButton
                label={`Delete ${e.description}`}
                onClick={() => onDelete(e.id)}
              />
            </>
          )}
        </Cell>
      </div>

      {showItems && e.items && <ItemsBreakdown expense={e} data={data} />}

      {showComments && (
        <CommentThread
          tripId={tripId}
          expenseId={e.id}
          currentUserId={currentUserId}
          canModerate={canModerate}
        />
      )}

      {zoom && e.receiptUrl && (
        <Lightbox
          src={assetUrl(e.receiptUrl)}
          alt={`Receipt for ${e.description}`}
          onClose={() => setZoom(false)}
        />
      )}
    </div>
  )
}

/** The bill an itemized expense was split from, line by line. */
function ItemsBreakdown({ expense: e, data }: { expense: Expense; data: TripData }) {
  if (!e.items) return null
  // Items are in the currency the bill was paid in.
  const currency = e.original?.currency ?? data.currencyCode
  const names = (ids: string[]) =>
    ids.map((id) => personById(data, id)?.name ?? 'Someone').join(', ')
  return (
    <div className="border-t border-border/60 bg-muted/30 px-3 py-2 text-xs sm:px-4 sm:pl-28">
      <table className="w-full max-w-lg">
        <caption className="sr-only">Items on {e.description}</caption>
        <tbody>
          {e.items.lines.map((line, i) => (
            <tr key={i}>
              <td className="py-0.5 pr-3 text-foreground">{line.name || `Item ${i + 1}`}</td>
              <td className="py-0.5 pr-3 text-muted-foreground">{names(line.people)}</td>
              <td className="py-0.5 text-right font-mono tabular-nums">
                {formatMoney(line.amount, currency)}
              </td>
            </tr>
          ))}
          {(['tax', 'tip'] as const)
            .filter((k) => e.items![k] > 0)
            .map((k) => (
              <tr key={k} className="text-muted-foreground">
                <td className="py-0.5 pr-3 capitalize">{k}</td>
                <td className="py-0.5 pr-3">by share of the bill</td>
                <td className="py-0.5 text-right font-mono tabular-nums">
                  {formatMoney(e.items![k], currency)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}

/** "Waiting to sync" on a row added offline, or why the server refused it. */
function PendingChip({ tempId }: { tempId: string }) {
  const item = usePendingAdds().find((q) => q.tempId === tempId)
  const { retryPending, discardPending } = useTrips()
  if (item?.error) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px]">
        <span className="text-destructive" role="status">
          Not saved: {item.error}
        </span>
        <button
          type="button"
          onClick={() => retryPending(tempId)}
          className="font-medium text-foreground underline-offset-2 hover:underline"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={() => discardPending(tempId)}
          className="font-medium text-destructive underline-offset-2 hover:underline"
        >
          Discard
        </button>
      </span>
    )
  }
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
      title="Added while offline. It will be saved when you reconnect."
    >
      <CloudOff className="size-3" aria-hidden />
      Waiting to sync
    </span>
  )
}
