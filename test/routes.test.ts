import { describe, expect, it } from 'vitest'
import { parseSheetParam, parseViewParam, tripPath } from '@/lib/routes'

const people = [
  { id: 'm1', name: 'Ana', color: 1 as const },
  { id: 'm2', name: 'Ben', color: 2 as const },
]

describe('tripPath', () => {
  it('builds the base trip URL', () => {
    expect(tripPath('abc')).toBe('/trips/abc')
  })

  it('adds the sheet param when a member is given', () => {
    expect(tripPath('abc', 'm1')).toBe('/trips/abc?sheet=m1')
  })

  it('omits the sheet param for null (Overview)', () => {
    expect(tripPath('abc', null)).toBe('/trips/abc')
  })

  it('URL-encodes ids defensively', () => {
    expect(tripPath('a/b', 'c d')).toBe('/trips/a%2Fb?sheet=c%20d')
  })

  it('keeps the sheet param underneath an open view', () => {
    expect(tripPath('abc', 'm1', 'settings')).toBe(
      '/trips/abc?sheet=m1&view=settings',
    )
  })

  it('adds the view param on its own from the Overview', () => {
    expect(tripPath('abc', null, 'people')).toBe('/trips/abc?view=people')
  })
})

describe('parseViewParam', () => {
  it('returns the known views', () => {
    expect(parseViewParam('settings')).toBe('settings')
    expect(parseViewParam('people')).toBe('people')
    expect(parseViewParam('history')).toBe('history')
  })

  it('falls back to no view for anything else', () => {
    expect(parseViewParam('bogus')).toBeNull()
    expect(parseViewParam(null)).toBeNull()
    expect(parseViewParam('')).toBeNull()
  })
})

describe('parseSheetParam', () => {
  it('returns the id when it names a member', () => {
    expect(parseSheetParam({ people }, 'm2')).toBe('m2')
  })

  it('falls back to Overview for a stale member id', () => {
    expect(parseSheetParam({ people }, 'gone')).toBeNull()
  })

  it('falls back to Overview when the param is absent', () => {
    expect(parseSheetParam({ people }, null)).toBeNull()
    expect(parseSheetParam({ people }, '')).toBeNull()
  })
})
