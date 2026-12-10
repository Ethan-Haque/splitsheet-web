# Splitsheet

Split trip expenses with friends in a spreadsheet-style ledger: one tab per person, weighted/percent/exact splits, live balances, and a greedy settle-up plan that clears everyone in near-minimal transfers. Import a card statement CSV, invite companions with a link (even before they have an account), and record payments as people square up.

The UI is this repo. All persistence lives in a separate REST API, [`splitsheet-api`](https://github.com/Ethan-Haque/splitsheet-api) (Express 5 + PostgreSQL, cookie sessions). Run it first or the app has nothing to talk to.

Built with Next.js 16 (App Router), React 19, TypeScript in `strict` mode, Tailwind v4, and vitest.

![The trip ledger: one row per expense, with who paid and who it was split between](docs/screenshots/ledger.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Dashboard listing trips with net balances and recent activity"></td>
    <td width="50%"><img src="docs/screenshots/settle-up.png" alt="Balances, category insights, and the settle-up plan"></td>
  </tr>
  <tr>
    <td>Trips dashboard: net position across every trip.</td>
    <td>Balances, insights, and the greedy settle-up plan.</td>
  </tr>
</table>

## Features

- **Trips** with members, statuses (upcoming/active/settled), covers, and a currency picker.
- **Expenses** split equally, by share weights, by percent, or by exact amounts. Cent allocation uses largest-remainder rounding, so every ledger shows the same numbers.
- **Balances & settle-up**: net balance per person and a greedy settle-up plan; suggested transfers can be recorded as actual payments. True minimization of the transfer count is NP-hard, so the plan is near-minimal rather than provably optimal — see the note on `computeSettlements`.
- **Direct charges** (person-to-person IOUs) outside shared expenses.
- **Budgets**: an overall trip target and optional per-category caps, with progress bars, a remaining/over figure, and an on-track / ahead-of-pace / over-budget read against the trip dates.
- **Receipts**: attach a photo to any expense; thumbnail in the ledger, full-size lightbox on click.
- **CSV import**: parse a card-statement export, auto-guess categories, review and deduplicate before adding.
- **Friends & invites**: befriend by email, add friends straight onto trips (they get an email saying so), or mint a `/join/<code>` link, including claim links that hand a ghost member's history to a new account. Adding someone by an email with no account sends them their invite link directly.
- **Accounts by email**: sign-up is confirmed by an emailed link, and a forgotten password is reset the same way.
- **Roles**: owner, editor, or view-only per sheet. New invite links default to view-only, the owner can change anyone's access from People, and can list and revoke live links. A role change reaches the other person's open tab immediately.
- **Revision history**: every change is recorded with field-level diffs. The owner can undo one change or restore the whole sheet to an earlier point, and each undo or restore is itself undoable.
- **Realtime**: a server-sent event stream pushes other members' edits into the open trip and shows who else is viewing it, so two people editing the same ledger see each other's changes without reloading.
- **Insights**: spending broken down by category and by person.
- **CSV export** of the ledger and of the settle-up plan.
- **Light/dark theme**, applied before first paint so there's no flash on load.

## Setup

Prerequisites: Node 20+, and the backend running on `http://localhost:4000`.

```sh
cp .env.example .env.local   # defaults work for local dev
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Base URL of the backend API (no trailing slash). Inlined into the client bundle at **build** time, so a runtime-only value has no effect. Defaults to `http://localhost:4000`. |

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | production build and serve |
| `npm run lint` | ESLint |
| `npm test` / `npm run test:watch` | vitest unit tests for the money math and CSV parser |
| `npm run test:e2e` | Playwright smoke test against a **deployed** app — see below |

**Windows note:** on machines where Application Control blocks the native SWC binaries, use `npm run dev -- --webpack` and `npm run build -- --webpack`. CI and Docker builds (Linux) use the default toolchain. If `npm test` ever fails with an esbuild spawn error for the same reason, add `"overrides": { "esbuild": "npm:esbuild-wasm@<matching version>" }` to `package.json` and reinstall. Tests run in CI regardless.

### End-to-end smoke test

`e2e/smoke.spec.ts` drives a **deployed** app through a real browser: sign in, create a trip with three people, enter three expenses (including a 2:1:1 share split), then check the balances, the settle-up plan, and that all of it survives a reload.

```sh
E2E_EMAIL=you@example.com E2E_PASSWORD=… npm run test:e2e        # https://trip.ethanhaque.ca
E2E_BASE_URL=http://localhost:3000 E2E_EMAIL=… E2E_PASSWORD=… npm run test:e2e
```

It needs an **already-confirmed** account (`E2E_NAME` is its display name, default `Smoke Owner`) and skips without one: new accounts can't sign in until their emailed link is followed, and registering throwaway addresses would send real mail. It is deliberately **not** in CI — a run writes to whatever it points at and leaves the trip behind.

## Architecture

- `app/` — App Router. The `(app)` group holds the authenticated shell: `/` is the trips dashboard, `/trips/[tripId]` a trip workspace, `/trips/new` the create form. `/join/[code]` is the public invite landing page. `/verify-email`, `/forgot-password` and `/reset-password` are the targets of emailed links; like `/join` they sit outside the auth gate.
- `components/` — client components; `expense-splitter.tsx` is the per-trip workspace, `ledger.tsx` the spreadsheet surface, `components/ui/` the button/field/toast/confirm-dialog primitives.
- `lib/api.ts` — the only network layer: typed `fetch` wrappers against the backend, cookie-session auth, `ApiError` with per-field validation messages and the server's machine-readable `code`.
- Email (sent by the API through Maileroo): registering emails a confirmation link and signs in only once it's followed; a login refused as `email_unverified` offers to resend it. Typing an unknown email when adding people emails them a claim link, and the share card can resend it. Emailed links carry a `next` path (checked by `lib/auth-links.ts`) so an invitee lands back on their `/join` page.
- `lib/expense-data.ts` — the money math (shares/exact splits, balances, greedy near-minimal settlements), computed client-side; the backend stores raw data only. Covered by `test/expense-data.test.ts`.
- `lib/csv-import.ts` / `lib/csv-export.ts` — statement parsing with category guessing, and ledger/settle-up export; both covered by tests.
- `lib/trips-store.tsx`, `lib/auth-store.tsx`, `lib/friends-store.tsx`, `lib/theme-store.tsx` — React context stores. Trips apply mutations optimistically and re-fetch while the tab is visible, so shared trips converge even if the event stream drops.
- `lib/realtime-store.tsx` / `lib/realtime-events.ts` — the `EventSource` connection, presence tracking, and reducer that folds server events into local state. Mutations are tagged with a client id so a client ignores the echo of its own change.

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) for the Dockerfile build (standalone output) on Coolify, with the frontend and API on sibling subdomains of one parent domain so the session cookie stays first-party.

## License

[MIT](./LICENSE)
