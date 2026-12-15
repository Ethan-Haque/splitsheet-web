import { describe, expect, it } from 'vitest'
import { allocateCents } from '@/lib/allocate'
import { itemizeToExact } from '@/lib/itemize'

function cents(splits: Record<string, number>): number {
  return Object.values(splits).reduce((s, v) => s + Math.round(v * 100), 0)
}

describe('allocateCents', () => {
  it('splits exactly, giving leftover cents by largest remainder then id', () => {
    expect(allocateCents(100, { b: 1, a: 1, c: 1 })).toEqual({ a: 34, b: 33, c: 33 })
    expect(allocateCents(10, { a: 1, b: 2 })).toEqual({ a: 3, b: 7 })
  })

  it('gives nothing to zero weights', () => {
    expect(allocateCents(5, { a: 0, b: 1 })).toEqual({ a: 0, b: 5 })
    expect(allocateCents(5, { a: 0 })).toEqual({ a: 0 })
  })
})

describe('itemizeToExact', () => {
  const order = ['ann', 'bob', 'cat']

  it('adds each person’s own and shared lines', () => {
    const r = itemizeToExact(
      {
        lines: [
          { name: 'Pasta', amount: 20, people: ['ann'] },
          { name: 'Steak', amount: 30, people: ['bob'] },
          { name: 'Wine', amount: 30, people: ['ann', 'bob', 'cat'] },
        ],
        tax: 0,
        tip: 0,
      },
      order,
    )
    expect(r).toEqual({
      ok: true,
      amount: 80,
      participants: ['ann', 'bob', 'cat'],
      splits: { ann: 30, bob: 40, cat: 10 },
    })
  })

  it('spreads tax and tip in proportion to what each person ordered', () => {
    const r = itemizeToExact(
      {
        lines: [
          { name: 'Small', amount: 10, people: ['ann'] },
          { name: 'Big', amount: 30, people: ['bob'] },
        ],
        tax: 4,
        tip: 6,
      },
      order,
    )
    if (!r.ok) throw new Error(r.error)
    expect(r.amount).toBe(50)
    expect(r.splits).toEqual({ ann: 12.5, bob: 37.5 })
  })

  it('never loses or invents a cent on uneven thirds', () => {
    const r = itemizeToExact(
      {
        lines: [{ name: 'Pizza', amount: 10, people: ['ann', 'bob', 'cat'] }],
        tax: 1.3,
        tip: 0.01,
      },
      order,
    )
    if (!r.ok) throw new Error(r.error)
    expect(r.amount).toBe(11.31)
    expect(cents(r.splits)).toBe(1131)
    expect(Object.values(r.splits)).toEqual([3.77, 3.77, 3.77])
  })

  it('leaves out anyone with no lines', () => {
    const r = itemizeToExact(
      { lines: [{ name: 'Tea', amount: 3, people: ['cat'] }], tax: 0, tip: 0 },
      order,
    )
    expect(r.ok && r.participants).toEqual(['cat'])
  })

  it('refuses an item nobody had, and an empty bill', () => {
    const unclaimed = itemizeToExact(
      { lines: [{ name: 'Fries', amount: 5, people: [] }], tax: 0, tip: 0 },
      order,
    )
    expect(unclaimed).toEqual({ ok: false, error: 'Pick who had Fries' })
    expect(itemizeToExact({ lines: [], tax: 0, tip: 0 }, order).ok).toBe(false)
  })
})
