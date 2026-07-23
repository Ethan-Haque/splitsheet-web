/** Links outlive the sheet; a month is enough for "paste this in our chat". */
export const INVITE_EXPIRY_DAYS = 30

/** Shareable link for an invite code; the code is base64url, so URL-safe. */
export function inviteUrl(code: string): string {
  return `${window.location.origin}/join/${code}`
}

/** Extracts the code from a pasted invite link, `/join/...` path, or bare code. */
export function parseInviteInput(raw: string): string {
  const match = raw.match(/\/join\/([A-Za-z0-9_-]+)/)
  return match ? match[1] : raw.trim()
}

/**
 * How much longer an invite link works, for the join page. Null when the link
 * never expires — there is nothing reassuring to say about that.
 */
export function expiryLabel(expiresAt: string | null, now = Date.now()): string | null {
  if (!expiresAt) return null
  const ms = new Date(expiresAt).getTime() - now
  // Under a day the calendar wording would overpromise — a link with ten hours
  // left is not "tomorrow", and may well not last until tomorrow at all.
  if (ms < 86_400_000) return 'Link expires within a day'
  const days = Math.ceil(ms / 86_400_000)
  if (days === 1) return 'Link expires tomorrow'
  return `Link expires in ${days} days`
}

/** False when the clipboard is unavailable (e.g. non-secure context). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
