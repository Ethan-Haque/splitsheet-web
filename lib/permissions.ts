import type { Person, Role } from '@/lib/expense-data'

/**
 * What a role may do on a sheet. Mirrors the API's checks so the UI hides
 * controls the server would refuse; the server is what actually enforces it.
 *
 * - edit: add, change and delete expenses, charges and payments; import;
 *   add placeholder people
 * - manage: trip settings, people with accounts, roles, invite links,
 *   history rollback, deleting the trip
 */
export type SheetAction = 'edit' | 'manage'

const MIN_ROLE: Record<SheetAction, Role> = { edit: 'editor', manage: 'owner' }
const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 }

export function can(role: Role, action: SheetAction): boolean {
  return RANK[role] >= RANK[MIN_ROLE[action]]
}

/**
 * The user's role on a sheet. A missing membership reads as viewer (the
 * least power), and a member without a role is an editor: that's what every
 * member could do before roles existed.
 */
export function roleOf(people: Pick<Person, 'userId' | 'role'>[], userId: string): Role {
  const me = people.find((p) => p.userId === userId)
  if (!me) return 'viewer'
  return me.role ?? 'editor'
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  editor: 'Can edit',
  viewer: 'View only',
}
