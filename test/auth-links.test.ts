import { describe, expect, it } from 'vitest'
import { safeNextPath } from '@/lib/auth-links'

describe('safeNextPath', () => {
  it('keeps same-site paths, query and all', () => {
    expect(safeNextPath('/join/abc123')).toBe('/join/abc123')
    expect(safeNextPath('/trips/1?sheet=people')).toBe('/trips/1?sheet=people')
    expect(safeNextPath('/')).toBe('/')
  })

  it('refuses anything that could leave the site', () => {
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example', 'join/abc']) {
      expect(safeNextPath(next), next).toBeNull()
    }
  })

  it('treats a missing value as no redirect', () => {
    expect(safeNextPath(null)).toBeNull()
    expect(safeNextPath(undefined)).toBeNull()
    expect(safeNextPath('')).toBeNull()
  })
})
