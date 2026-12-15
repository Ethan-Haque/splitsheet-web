import { allocateCents, toCents } from '@/lib/allocate'

/** Currencies offered for a foreign-currency expense (ECB reference rates cover these). */
export const CURRENCIES = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR',
  'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON',
  'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const

/** Rates are stored to 8 places; rounding to 6 keeps them readable without losing a cent. */
export function roundRate(rate: number): number {
  return Math.round(rate * 1e6) / 1e6
}

/** `amount` of the paid currency in the trip currency, to the cent. Matches the API's check. */
export function convert(amount: number, rate: number): number {
  return Math.round(toCents(amount) * rate) / 100
}

/**
 * Converts per-person amounts (exact or itemized splits) to the trip currency
 * so they still add up to `targetTotal`, the converted bill. Each part keeps
 * its proportion; leftover cents go by largest remainder.
 */
export function convertSplits(
  splits: Record<string, number>,
  targetTotal: number,
): Record<string, number> {
  const weights = Object.fromEntries(Object.entries(splits).map(([id, v]) => [id, toCents(v)]))
  const cents = allocateCents(toCents(targetTotal), weights)
  return Object.fromEntries(Object.entries(cents).map(([id, c]) => [id, c / 100]))
}

/** Undoes `convertSplits` for editing: trip-currency parts back in the paid currency. */
export function unconvertSplits(
  splits: Record<string, number>,
  originalTotal: number,
): Record<string, number> {
  return convertSplits(splits, originalTotal)
}

const RATE_CACHE_KEY = 'splitsheet:fx'
const memory = new Map<string, number>()

function readCache(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(RATE_CACHE_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

/**
 * The ECB reference rate from `from` to `to` on `date` (the latest published
 * one on or before it), or null if it can't be fetched. Only the two codes and
 * the date are sent. Past rates never change, so results are cached for good.
 */
export async function fetchRate(from: string, to: string, date: string): Promise<number | null> {
  if (from === to) return 1
  const today = new Date().toISOString().slice(0, 10)
  const day = date > today ? 'latest' : date
  const key = `${from}-${to}-${day}`
  const hit = memory.get(key) ?? (day === 'latest' ? undefined : readCache()[key])
  if (hit) return hit
  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v1/${day}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    )
    if (!res.ok) return null
    const body = (await res.json()) as { rates?: Record<string, number> }
    const rate = body.rates?.[to]
    if (!rate || !Number.isFinite(rate)) return null
    memory.set(key, rate)
    if (day !== 'latest') {
      try {
        localStorage.setItem(RATE_CACHE_KEY, JSON.stringify({ ...readCache(), [key]: rate }))
      } catch {
        // Storage full or blocked: the in-memory copy is enough.
      }
    }
    return rate
  } catch {
    return null
  }
}
