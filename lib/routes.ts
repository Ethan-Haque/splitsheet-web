import type { TripData } from '@/lib/expense-data'

/** URL for a trip's workspace, optionally deep-linking a person's sheet. */
export function tripPath(tripId: string, sheet?: string | null): string {
  const base = `/trips/${encodeURIComponent(tripId)}`
  return sheet ? `${base}?sheet=${encodeURIComponent(sheet)}` : base
}

/** Resolves a raw ?sheet= value to a member id, or null (Overview) when the
    value is missing or stale (e.g. the member was removed). */
export function parseSheetParam(
  data: Pick<TripData, 'people'>,
  raw: string | null,
): string | null {
  if (!raw) return null
  return data.people.some((p) => p.id === raw) ? raw : null
}
