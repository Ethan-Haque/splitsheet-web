import { describe, expect, it } from 'vitest'
import {
  defaultCustomPayment,
  formatTripLength,
  memberIdForUser,
  tripLength,
} from '@/lib/trips-data'
import type { TripData } from '@/lib/expense-data'

const data: TripData = {
  name: 'Trip',
  currency: '$',
  currencyCode: 'USD',
  people: [
    { id: 'a', name: 'Ana', color: 1, userId: 'user-a' },
    { id: 'b', name: 'Ben', color: 2, userId: null },
    { id: 'c', name: 'Cam', color: 3, userId: null },
  ],
  expenses: [],
  charges: [],
  settlements: [],
}

describe('memberIdForUser', () => {
  it('finds the linked member and returns null otherwise', () => {
    expect(memberIdForUser(data, 'user-a')).toBe('a')
    expect(memberIdForUser(data, 'user-z')).toBeNull()
  })
})

describe('defaultCustomPayment', () => {
  it('defaults to the user paying their suggested creditor', () => {
    const transfers = [
      { from: 'a', to: 'c', amount: 12 },
      { from: 'b', to: 'c', amount: 5 },
    ]
    expect(defaultCustomPayment(data, 'user-a', transfers)).toEqual({
      from: 'a',
      to: 'c',
    })
  })

  it('falls back to the first other person without a plan row', () => {
    expect(defaultCustomPayment(data, 'user-a', [])).toEqual({ from: 'a', to: 'b' })
  })

  it('falls back to the first person for an unlinked user', () => {
    expect(defaultCustomPayment(data, 'user-z', [])).toEqual({ from: 'a', to: 'b' })
  })
})

describe('tripLength', () => {
  it('counts nights between the dates', () => {
    expect(tripLength('2026-06-12', '2026-06-16')).toBe(4)
  })

  it('crosses months and a DST change without drifting', () => {
    expect(tripLength('2026-03-01', '2026-03-15')).toBe(14)
    expect(tripLength('2026-10-30', '2026-11-02')).toBe(3)
  })

  it('is 0 for a day trip, a backwards range, or a missing date', () => {
    expect(tripLength('2026-06-12', '2026-06-12')).toBe(0)
    expect(tripLength('2026-06-16', '2026-06-12')).toBe(0)
    expect(tripLength('', '2026-06-12')).toBe(0)
  })
})

describe('formatTripLength', () => {
  it('names day trips and pluralizes nights', () => {
    expect(formatTripLength('2026-06-12', '2026-06-12')).toBe('Day trip')
    expect(formatTripLength('2026-06-12', '2026-06-13')).toBe('1 night')
    expect(formatTripLength('2026-06-12', '2026-06-16')).toBe('4 nights')
  })
})
