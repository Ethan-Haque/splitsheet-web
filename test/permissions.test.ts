import { describe, expect, it } from 'vitest'
import { can, roleOf } from '@/lib/permissions'

describe('can', () => {
  it('ranks viewer < editor < owner', () => {
    expect(can('viewer', 'edit')).toBe(false)
    expect(can('viewer', 'manage')).toBe(false)
    expect(can('editor', 'edit')).toBe(true)
    expect(can('editor', 'manage')).toBe(false)
    expect(can('owner', 'edit')).toBe(true)
    expect(can('owner', 'manage')).toBe(true)
  })
})

describe('roleOf', () => {
  const people = [
    { userId: 'u1', role: 'owner' as const },
    { userId: 'u2', role: 'viewer' as const },
    { userId: 'u3' },
    { userId: null, role: 'editor' as const },
  ]

  it('reads the member row for the user', () => {
    expect(roleOf(people, 'u1')).toBe('owner')
    expect(roleOf(people, 'u2')).toBe('viewer')
  })

  it('treats a member without a role as an editor', () => {
    expect(roleOf(people, 'u3')).toBe('editor')
  })

  it('treats someone not on the sheet as a viewer', () => {
    expect(roleOf(people, 'nobody')).toBe('viewer')
  })
})
