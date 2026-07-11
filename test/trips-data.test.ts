import { describe, expect, it } from 'vitest'
import { defaultCustomPayment, memberIdForUser } from '@/lib/trips-data'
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
