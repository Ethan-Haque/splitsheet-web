/**
 * localStorage key for the persisted theme choice, shared by the ThemeProvider
 * and the pre-paint script in `app/layout.tsx`.
 *
 * It lives in its own module, with no `'use client'` directive, for a reason.
 * The root layout is a Server Component, and every export of a `'use client'`
 * module reaches the server as a client-reference proxy rather than its real
 * value. Interpolating that proxy into the script template stringified it to
 * `function(){throw Error("Attempted to call THEME_STORAGE_KEY() from the
 * server ... It's not possible ...")}` — whose apostrophe closed the quoted
 * string and turned the whole pre-paint script into a syntax error, so the
 * theme was never applied before first paint.
 */
export const THEME_STORAGE_KEY = 'theme'
