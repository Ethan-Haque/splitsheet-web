# Working in this repo

Splitsheet is the Next.js frontend. All persistence lives in the separate
`expense-spliiter-backend` repo (Express 5 + PostgreSQL, cookie sessions) — start it
first or there is nothing to talk to. See `README.md` for setup and architecture.

## Checks

`npm run lint`, `npm test`, and `npm run build` all run in CI and should pass before a
commit. On Windows machines where Application Control blocks the native SWC binaries,
pass `--webpack` to `dev` and `build`; CI and Docker (Linux) use the default toolchain.

## Conventions

- Single quotes, no semicolons, 2-space indent. TypeScript is `strict`; no `any`,
  no `@ts-ignore`, no `eslint-disable`.
- Comments explain *why*, not *what* — skip them when the code already says it.
- Money math belongs in `lib/expense-data.ts` and stays covered by `test/`. Cent
  allocation uses largest-remainder rounding; ties go to the lowest member id, so
  every client shows identical numbers. Change that and the tests should tell you.
- `lib/api.ts` is the only network layer. New endpoints go through its `request<T>`
  helper so error decoding and the 401 bridge stay centralized.
- Shared primitives live in `components/ui/`. Prefer extending one over adding a
  fourth local copy of the same widget.

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->
