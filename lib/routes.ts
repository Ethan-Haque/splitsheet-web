import type { TripData } from '@/lib/expense-data'

/** Full-screen views that sit above the open sheet rather than replacing it. */
export type TripView = 'settings' | 'people' | 'history'

/** URL for a trip's workspace, optionally deep-linking a person's sheet and an
    open view. The sheet stays in the URL underneath a view so Back restores it. */
export function tripPath(
  tripId: string,
  sheet?: string | null,
  view?: TripView | null,
): string {
  const base = `/trips/${encodeURIComponent(tripId)}`
  const query = [
    sheet ? `sheet=${encodeURIComponent(sheet)}` : null,
    view ? `view=${view}` : null,
  ]
    .filter(Boolean)
    .join('&')
  return query ? `${base}?${query}` : base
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

/** Resolves a raw ?view= value, or null when it is missing or unrecognised. */
export function parseViewParam(raw: string | null): TripView | null {
  return raw === 'settings' || raw === 'people' || raw === 'history' ? raw : null
}
