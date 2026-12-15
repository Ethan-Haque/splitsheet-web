'use client'

import { useEffect } from 'react'

/** Registers public/sw.js in production builds; dev servers stay uncached. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Not installable then, but the app works the same.
    })
  }, [])
  return null
}
