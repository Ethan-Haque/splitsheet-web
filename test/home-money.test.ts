import { describe, expect, it } from 'vitest'
import { canPlanSettleUps, mySettleUps, totalsByCurrency } from '@/lib/home-money'
import type { Person } from '@/lib/expense-data'
import type { TripSummary } from '@/lib/trips-data'

const me: Person = { id: 'me', name: 'Me', color: 1, userId: 'user-me' }

function trip(
  id: string,
  people: Person[],
  balances: Record<string, number> | undefined,
  currencyCode = 'USD',
): TripSummary {
  return {
    id,
    name: `Trip ${id}`,
    location: '',
    startDate: '2026-06-01',
    endDate: '2026-06-05',
    cover: '',
    status: 'active',
    currency: '$',
    currencyCode,
    updatedAt: '2026-06-01T00:00:00Z',
    people,
    total: 0,
    entries: 0,
    myMemberId: people.find((p) => p.userId === me.userId)?.id ?? null,
    myBalance: balances?.[people.find((p) => p.userId === me.userId)?.id ?? ''] ?? 0,
    balances,
  }
}

describe('totalsByCurrency', () => {
  it('never adds amounts in different currencies together', () => {
    const rows = totalsByCurrency([
      { ...trip('1', [me], {}), myBalance: 40 },
      { ...trip('2', [me], {}), myBalance: -15 },
      { ...trip('3', [me], {}, 'EUR'), myBalance: -100 },
    ])
    expect(rows).toEqual([
      { currencyCode: 'EUR', owed: 0, owe: 100, net: -100 },
      { currencyCode: 'USD', owed: 40, owe: 15, net: 25 },
    ])
  })

  it('keeps a zero row for currencies where the caller is square', () => {
    expect(totalsByCurrency([trip('1', [me], { me: 0 })])).toEqual([
      { currencyCode: 'USD', owed: 0, owe: 0, net: 0 },
    ])
  })
})

describe('mySettleUps', () => {
  const sam1: Person = { id: 's1', name: 'Sam', color: 2, userId: 'user-sam' }
  const sam2: Person = { id: 's2', name: 'Sam', color: 3, userId: 'user-sam' }

  it('merges a linked friend across trips in the same currency', () => {
    const lines = mySettleUps([
      trip('1', [me, sam1], { me: -20, s1: 20 }),
      trip('2', [me, sam2], { me: -12.5, s2: 12.5 }),
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      direction: 'pay',
      name: 'Sam',
      currencyCode: 'USD',
      amount: 32.5,
    })
    expect(lines[0]!.trips.map((t) => [t.id, t.myMemberId, t.amount])).toEqual([
      ['1', 'me', 20],
      ['2', 'me', 12.5],
    ])
  })

  it('keeps currencies and directions apart', () => {
    const lines = mySettleUps([
      trip('1', [me, sam1], { me: -20, s1: 20 }),
      trip('2', [me, sam2], { me: 30, s2: -30 }),
      trip('3', [me, sam1], { me: -5, s1: 5 }, 'EUR'),
    ])
    expect(lines.map((l) => [l.direction, l.currencyCode, l.amount])).toEqual([
      ['pay', 'USD', 20],
      ['pay', 'EUR', 5],
      ['collect', 'USD', 30],
    ])
  })

  it('never merges ghost members from different trips', () => {
    const ghost1: Person = { id: 'g1', name: 'Sam', color: 2, userId: null }
    const ghost2: Person = { id: 'g2', name: 'Sam', color: 2, userId: null }
    const lines = mySettleUps([
      trip('1', [me, ghost1], { me: 10, g1: -10 }),
      trip('2', [me, ghost2], { me: 10, g2: -10 }),
    ])
    expect(lines).toHaveLength(2)
    expect(lines.every((l) => l.direction === 'collect' && l.amount === 10)).toBe(true)
  })

  it('only keeps transfers that involve the caller', () => {
    const ana: Person = { id: 'a', name: 'Ana', color: 4, userId: 'user-ana' }
    const ben: Person = { id: 'b', name: 'Ben', color: 5, userId: null }
    // Ben owes Ana 50 and Me 10: the Ben → Ana transfer is not ours.
    const lines = mySettleUps([trip('1', [me, ana, ben], { me: 10, a: 50, b: -60 })])
    expect(lines).toEqual([
      expect.objectContaining({ direction: 'collect', name: 'Ben', amount: 10 }),
    ])
  })

  it('skips trips without balances and trips that are settled', () => {
    expect(mySettleUps([trip('1', [me, sam1], undefined)])).toEqual([])
    expect(mySettleUps([trip('1', [me, sam1], { me: 0, s1: 0 })])).toEqual([])
  })
})

describe('canPlanSettleUps', () => {
  it('needs at least one trip with balances', () => {
    expect(canPlanSettleUps([trip('1', [me], undefined)])).toBe(false)
    expect(canPlanSettleUps([trip('1', [me], undefined), trip('2', [me], {})])).toBe(true)
  })
})
