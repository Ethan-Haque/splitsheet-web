'use client'

import { createContext, useContext } from 'react'
import type { Role } from '@/lib/expense-data'
import { can, type SheetAction } from '@/lib/permissions'

const TripRoleContext = createContext<Role | null>(null)

/** Provides the signed-in user's role on the open sheet to everything under it. */
export const TripRoleProvider = TripRoleContext.Provider

/**
 * Whether the user may take `action` on the open sheet. Outside a provider
 * (e.g. a component rendered on its own) it allows editing, the pre-roles
 * behaviour, but never managing.
 */
export function useCan(action: SheetAction): boolean {
  const role = useContext(TripRoleContext)
  return can(role ?? 'editor', action)
}
