/**
 * Router navigations apply asynchronously, so a View Transition started around
 * one would capture the new DOM before it exists. These helpers hold the
 * transition open until the navigation's state has rendered: the caller runs
 * the navigation through withViewTransition(), and the screen that observes
 * the new state calls settleViewTransition(). Only one transition can run at a
 * time, which is why the pending resolver lives at module scope.
 */
let settle: (() => void) | null = null
let timer: number | null = null

function release() {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  const done = settle
  settle = null
  done?.()
}

/** Runs a navigation inside a cross-fade where the browser supports it. */
export function withViewTransition(navigate: () => void): void {
  if (
    typeof document === 'undefined' ||
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    navigate()
    return
  }
  release()
  document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        settle = resolve
        // A navigation that lands on the URL we're already on never re-renders,
        // so cap the wait rather than leave the frozen capture on screen.
        timer = window.setTimeout(release, 500)
        navigate()
      }),
  )
}

/** Reports that the navigation's new state has rendered. */
export function settleViewTransition(): void {
  release()
}
