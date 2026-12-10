/**
 * Where an emailed link may send the browser afterwards. Only same-site paths:
 * `//host` and `/\host` both resolve to another origin, so either would turn
 * the verify link into an open redirect.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/')) return null
  if (next[1] === '/' || next[1] === '\\') return null
  return next
}
