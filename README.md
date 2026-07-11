# Splitsheet

Split trip expenses with friends in a spreadsheet-style ledger: one tab per person, weighted/percent/exact splits, live balances, and a settle-up plan with the fewest transfers. Import a card statement CSV, invite companions with a link (even before they have an account), and record payments as people square up.

The UI is this repo. All persistence lives in the separate REST API, [`expense-spliiter-backend`](../expense-spliiter-backend) (Express 5 + PostgreSQL, cookie sessions) — run it first or the app has nothing to talk to.

## Features

- **Trips** with members, statuses (upcoming/active/settled), covers, and a currency picker.
- **Expenses** split equally, by share weights, by percent, or by exact amounts — cent allocation uses largest-remainder rounding so every ledger shows the same numbers.
- **Balances & settle-up**: net balance per person and a greedy minimal-transfer plan; suggested transfers can be recorded as actual payments.
- **Direct charges** (person-to-person IOUs) outside shared expenses.
- **CSV import**: parse a card-statement export, auto-guess categories, review and deduplicate before adding.
- **Friends & invites**: befriend by email, add friends straight onto trips, or mint a `/join/<code>` link — including claim links that hand a ghost member's history to a new account.

## Setup

Prerequisites: Node 20+, and the backend running on `http://localhost:4000`.

```sh
cp .env.example .env.local   # defaults work for local dev
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Base URL of the backend API (no trailing slash). Inlined into the client bundle at **build** time — a runtime-only value has no effect. Defaults to `http://localhost:4000`. |

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | production build and serve |
| `npm run lint` | ESLint |
| `npm test` / `npm run test:watch` | vitest unit tests for the money math and CSV parser |

**Windows note:** on machines where Application Control blocks the native SWC binaries, use `npm run dev -- --webpack` and `npm run build -- --webpack`. CI and Docker builds (Linux) use the default toolchain. If `npm test` ever fails with an esbuild spawn error for the same reason, add `"overrides": { "esbuild": "npm:esbuild-wasm@<matching version>" }` to `package.json` and reinstall — tests also run in CI regardless.

## Architecture

- `app/` — App Router shell: `/` mounts the client app, `/join/[code]` is the invite landing page.
- `components/` — client components; `app-shell.tsx` wires the providers and screen switching, `expense-splitter.tsx` is the per-trip workspace, `components/ui/` holds the button/toast/confirm-dialog primitives.
- `lib/api.ts` — the only network layer: typed `fetch` wrappers against the backend, cookie-session auth, `ApiError` with per-field validation messages.
- `lib/expense-data.ts` — the money math (shares/exact splits, balances, greedy settlements), computed client-side; the backend stores raw data only. Covered by `test/expense-data.test.ts`.
- `lib/csv-import.ts` — statement parsing and category guessing; covered by `test/csv-import.test.ts`.
- `lib/trips-store.tsx`, `lib/auth-store.tsx`, `lib/friends-store.tsx` — React context stores. Trips silently re-fetch every 30s while the tab is visible (and on focus), so shared trips pick up other members' changes.

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) — Dockerfile build (standalone output) for Coolify, with the frontend and API on sibling subdomains of one parent domain so the session cookie stays first-party.
