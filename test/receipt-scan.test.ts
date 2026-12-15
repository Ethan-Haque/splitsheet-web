import { describe, expect, it } from 'vitest'
import { itemizeToExact } from '@/lib/itemize'
import { scanToDraft, totalMismatch, type ScannedReceipt } from '@/lib/receipt-scan'

const SCAN: ScannedReceipt = {
  merchant: 'Cafe Luna',
  lines: [
    { name: 'Latte', amount: 4.5 },
    { name: 'Muffin', amount: 3.25 },
  ],
  tax: 0.39,
  tip: 0,
  total: 8.14,
}

describe('scanToDraft', () => {
  it('fills the Items form with every line unassigned', () => {
    expect(scanToDraft(SCAN)).toEqual({
      lines: [
        { name: 'Latte', amount: '4.50', people: [] },
        { name: 'Muffin', amount: '3.25', people: [] },
      ],
      tax: '0.39',
      tip: '',
    })
  })

  it('blocks saving until each scanned line has someone', () => {
    const draft = scanToDraft(SCAN)
    const items = (people: string[][]) => ({
      lines: draft.lines.map((l, i) => ({ name: l.name, amount: Number(l.amount), people: people[i]! })),
      tax: Number(draft.tax),
      tip: 0,
    })
    expect(itemizeToExact(items([[], []]), ['a', 'b'])).toEqual({
      ok: false,
      error: 'Pick who had Latte',
    })
    const done = itemizeToExact(items([['a'], ['a', 'b']]), ['a', 'b'])
    expect(done).toMatchObject({ ok: true, amount: 8.14 })
  })
})

describe('totalMismatch', () => {
  it('stays quiet when the receipt has no total or the cents agree', () => {
    expect(totalMismatch(8.14, null)).toBeNull()
    expect(totalMismatch(4.5 + 3.25 + 0.39, 8.14)).toBeNull()
  })

  it('reports both amounts when they differ', () => {
    expect(totalMismatch(7.75, 8.14)).toEqual({ itemized: 7.75, receipt: 8.14 })
  })
})
