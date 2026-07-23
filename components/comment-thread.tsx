'use client'

import { useState } from 'react'
import { Send, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useExpenseComments } from '@/lib/comments-store'
import { useErrorToast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { PersonAvatar } from '@/components/person-avatar'

/** Compact relative time; rendered client-side only, so Date.now() is safe. */
function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * The comment thread for a single expense. Self-contained: loads its own
 * thread, posts, and deletes. The delete affordance shows on the user's own
 * comments, or on any comment for the trip owner.
 */
export function CommentThread({
  tripId,
  expenseId,
  currentUserId,
  canModerate,
}: {
  tripId: string
  expenseId: string
  currentUserId: string
  /** The trip owner may remove anyone's comment. */
  canModerate: boolean
}) {
  const { comments, add, remove } = useExpenseComments(tripId, expenseId)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const toastError = useErrorToast()
  const confirm = useConfirm()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    try {
      await add(body)
      setDraft('')
    } catch (err) {
      toastError(err)
    } finally {
      setSending(false)
    }
  }

  async function onDelete(id: string) {
    const ok = await confirm({
      title: 'Delete comment?',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (ok) await remove(id)
  }

  return (
    <div className="border-t border-border bg-muted/30 px-3 py-3 sm:px-4">
      <div className="flex flex-col gap-3">
        {comments === undefined ? (
          <p className="text-xs text-muted-foreground">Loading comments…</p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No comments yet. Start the conversation.
          </p>
        ) : (
          comments.map((c) => {
            const deletable = canModerate || c.authorUserId === currentUserId
            return (
              <div key={c.id} className="group flex items-start gap-2">
                <PersonAvatar
                  person={{ id: c.authorMemberId ?? c.id, name: c.authorName, color: c.authorColor }}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-medium text-foreground">
                      {c.authorName}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {relativeTime(c.createdAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                    {c.body}
                  </p>
                </div>
                {deletable && (
                  <button
                    type="button"
                    onClick={() => onDelete(c.id)}
                    aria-label="Delete comment"
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity',
                      'opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100',
                    )}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            )
          })
        )}

        <form onSubmit={submit} className="flex items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={2000}
            placeholder="Add a comment…"
            aria-label="Add a comment"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!draft.trim() || sending}
            className="gap-1.5"
          >
            <Send className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Post</span>
          </Button>
        </form>
      </div>
    </div>
  )
}
