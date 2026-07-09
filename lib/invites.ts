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

/** False when the clipboard is unavailable (e.g. non-secure context). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
