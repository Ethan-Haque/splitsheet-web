/**
 * Router navigations apply asynchronously, so a View Transition started around
 * one would capture the new DOM before it exists. These helpers hold the
 * transition open until the navigation's state has rendered: the caller runs
 * the navigation through withViewTransition(), and the screen that observes
 * the new state calls settleViewTransition(). Only one transition can run at a
 * time, which is why the pending state lives at module scope.
 */
let active: ViewTransition | null = null
let settle: (() => void) | null = null
let timer: number | null = null

/** Ends the DOM-update phase, letting the capture animate out normally. */
function resolvePending() {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  const done = settle
  settle = null
  done?.()
}

/**
 * Clears the way for a new transition. Resolving alone is not enough: a
 * transition still playing its animation holds a frozen capture over the page,
 * and starting the next one underneath it strands that frame on screen. Tab
 * switches are a replace() and cost nothing, so they do get spammed.
 */
function preempt() {
  resolvePending()
  const running = active
  active = null
  running?.skipTransition()
}

/**
 * Runs a navigation inside a cross-fade where the browser supports it. `url` is
 * the destination as pathname+search, or null when it is not known up front
 * (history traversal); passing it lets a navigation that goes nowhere skip the
 * transition rather than sit under a frozen capture until the timeout.
 */
export function withViewTransition(
  url: string | null,
  navigate: () => void,
  /** Sets `data-vt-kind` for the transition's lifetime, for CSS to time it by. */
  kind?: string,
): void {
  if (
    typeof document === 'undefined' ||
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    url === window.location.pathname + window.location.search
  ) {
    navigate()
    return
  }
  preempt()
  // Flags the transition for CSS that has to hold across *both* captures — see
  // the opaque sheet chrome in globals.css. Set before startViewTransition
  // returns, so the old-state capture already sees it, and cleared only once
  // the animation is over. :active-view-transition would say this natively, but
  // whether it matches during the old capture rests on spec detail; an
  // attribute we set ourselves is true by construction.
  document.documentElement.setAttribute('data-view-transition', '')
  setKind(kind)
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        settle = resolve
        // Nothing guarantees a re-render — a redirect, or a route that resolves
        // to the same view — so cap the wait rather than leave the capture up.
        timer = window.setTimeout(resolvePending, 500)
        navigate()
      }),
  )
  active = transition
  const clear = () => {
    // Guarded: skipTransition() resolves the preempted transition a microtask
    // after its replacement has already started, and clearing then would strip
    // the attribute out from under the new one.
    if (active !== transition) return
    active = null
    document.documentElement.removeAttribute('data-view-transition')
    setKind(undefined)
  }
  transition.finished.then(clear, clear)
}

function setKind(kind: string | undefined) {
  if (kind) document.documentElement.setAttribute('data-vt-kind', kind)
  else document.documentElement.removeAttribute('data-vt-kind')
}

function canTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    !!document.startViewTransition &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * A View Transition around a synchronous DOM change (wrap React updates in
 * flushSync), for in-page morphs such as a button growing into a dialog.
 * `before` runs ahead of the old capture (name the element to morph from) and
 * `after` once the animation is over (take that name off again). Without View
 * Transitions, or under reduced motion, all three simply run in order.
 */
export function withSyncViewTransition({
  before,
  update,
  after,
  kind,
}: {
  before?: () => void
  update: () => void
  after?: () => void
  kind?: string
}): void {
  if (!canTransition()) {
    before?.()
    update()
    after?.()
    return
  }
  preempt()
  before?.()
  document.documentElement.setAttribute('data-view-transition', '')
  setKind(kind)
  const transition = document.startViewTransition(update)
  active = transition
  const clear = () => {
    after?.()
    if (active !== transition) return
    active = null
    document.documentElement.removeAttribute('data-view-transition')
    setKind(undefined)
  }
  transition.finished.then(clear, clear)
}

/** Reports that the navigation's new state has rendered. */
export function settleViewTransition(): void {
  resolvePending()
}
