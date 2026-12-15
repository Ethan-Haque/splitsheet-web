'use client'

import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { settleViewTransition, withViewTransition } from '@/lib/view-transition'

/** Settling must beat the first paint; see trip-screen.tsx. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Router push/replace that cross-fade from one page to the next (the `page`
 * kind in globals.css). The destination screen ends the hold on the old
 * capture with useSettlePageTransition(), or the helper's timeout does.
 */
export function usePageRouter() {
  const router = useRouter()
  return useMemo(
    () => ({
      push: (url: string) => withViewTransition(url, () => router.push(url), 'page'),
      replace: (url: string) => withViewTransition(url, () => router.replace(url), 'page'),
    }),
    [router],
  )
}

/**
 * Called by a page's screen once it shows what the cross-fade should land on.
 * Pass `ready` false while it is still a loading note.
 */
export function useSettlePageTransition(ready = true): void {
  useBeforePaint(() => {
    if (ready) settleViewTransition()
  }, [ready])
}
