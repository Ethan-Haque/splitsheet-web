import { afterEach, describe, expect, it, vi } from 'vitest'
import { convert, convertSplits, fetchRate, roundRate, unconvertSplits } from '@/lib/currency'
import { formatMoney } from '@/lib/expense-data'

function sumCents(splits: Record<string, number>): number {
  return Object.values(splits).reduce((s, v) => s + Math.round(v * 100), 0)
}

describe('convert', () => {
  it('rounds the converted amount to the cent the way the API checks it', () => {
    expect(convert(40, 1.453)).toBe(58.12)
    expect(convert(10.01, 0.5)).toBe(5.01) // 500.5 cents rounds up
    expect(convert(1, 1)).toBe(1)
  })

  it('keeps rates readable at six places', () => {
    expect(roundRate(1.62031234567)).toBe(1.620312)
  })
})

describe('convertSplits', () => {
  it('rescales exact parts so they still add up to the converted total', () => {
    const paid = { a: 10, b: 10, c: 20 } // 40 EUR
    const total = convert(40, 1.453) // 58.12
    const out = convertSplits(paid, total)
    expect(sumCents(out)).toBe(5812)
    expect(out.c).toBe(29.06)
    expect([out.a, out.b].sort()).toEqual([14.53, 14.53])
  })

  it('hands leftover cents out deterministically', () => {
    const out = convertSplits({ a: 1, b: 1, c: 1 }, 10)
    expect(out).toEqual({ a: 3.34, b: 3.33, c: 3.33 })
  })

  it('round-trips for editing within a cent per person', () => {
    const paid = { a: 12.34, b: 27.66 }
    const back = unconvertSplits(convertSplits(paid, convert(40, 1.453)), 40)
    expect(sumCents(back)).toBe(4000)
    expect(Math.abs(back.a - 12.34)).toBeLessThanOrEqual(0.01)
  })
})

describe('formatMoney with a zero-decimal currency', () => {
  it('shows yen without cents', () => {
    expect(formatMoney(1500, 'JPY')).toBe('¥1,500')
  })
})

describe('fetchRate', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is 1 for the same currency without a request', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect(await fetchRate('CAD', 'CAD', '2026-07-02')).toBe(1)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reads the rate, caches it, and returns null on failure', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    })
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => ({ rates: { CAD: 1.6203 } }) }))
    vi.stubGlobal('fetch', fetchSpy)
    expect(await fetchRate('EUR', 'CAD', '2026-07-02')).toBe(1.6203)
    expect(await fetchRate('EUR', 'CAD', '2026-07-02')).toBe(1.6203)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String((fetchSpy.mock.calls[0] as unknown[])[0])).toContain('/2026-07-02?from=EUR&to=CAD')

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    expect(await fetchRate('GBP', 'CAD', '2026-07-02')).toBeNull()
  })
})
