'use client'

import { useState } from 'react'
import { HardDriveUpload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api'
import { useCurrentUser } from '@/lib/auth-store'
import {
  clearLegacyTrips,
  importLegacyTrips,
  loadLegacyTrips,
} from '@/lib/legacy-import'
import { useTrips } from '@/lib/trips-store'
import type { Trip } from '@/lib/trips-data'

/**
 * One-time offer to move trips saved by the old localStorage build into the
 * signed-in account. Shown until the user imports (which clears the key) or
 * dismisses it for the session.
 */
export function LegacyImportPrompt() {
  const user = useCurrentUser()
  const { summariesLoaded: loaded, reloadTrips } = useTrips()
  // Safe to read localStorage in the initializer: the auth gate renders this
  // only after the session check resolves, which is always post-hydration.
  const [legacy, setLegacy] = useState<Trip[] | null>(() => loadLegacyTrips())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!loaded || !legacy) return null
  const count = legacy.length

  async function importNow() {
    if (!legacy || busy) return
    setBusy(true)
    setError(null)
    try {
      await importLegacyTrips(legacy, user.id)
      clearLegacyTrips()
      await reloadTrips()
      setLegacy(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 p-4 sm:p-6">
      <div className="mx-auto flex max-w-xl flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-lg">
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
            <HardDriveUpload className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">
              Import {count} {count === 1 ? 'trip' : 'trips'} saved in this
              browser?
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              They were saved before accounts existed. Importing moves them
              into your account — companions become invitable members.
            </p>
            {error && (
              <p role="alert" className="mt-1 text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => setLegacy(null)}
          >
            Not now
          </Button>
          <Button size="sm" disabled={busy} onClick={importNow}>
            {busy ? 'Importing…' : 'Import trips'}
          </Button>
        </div>
      </div>
    </div>
  )
}
