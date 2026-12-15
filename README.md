# Splitsheet

Split trip expenses with friends in a spreadsheet-style ledger. Each person gets a tab, expenses can be split equally, by shares, by percent or by exact amounts, and balances update as you go. When the trip is over, a settle-up plan tells everyone who pays whom.

Live at [trip.ethanhaque.ca](https://trip.ethanhaque.ca).

This repo is the Next.js frontend. Data lives in a separate API, [splitsheet-api](https://github.com/Ethan-Haque/splitsheet-api) (Express 5 + PostgreSQL), so you need that running locally first.

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, Vitest, Playwright.

![The trip ledger: one row per expense, with who paid and who it was split between](docs/screenshots/ledger.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Dashboard listing trips with net balances and recent activity"></td>
    <td width="50%"><img src="docs/screenshots/settle-up.png" alt="Balances, category insights, and the settle-up plan"></td>
  </tr>
  <tr>
    <td>Trips dashboard</td>
    <td>Balances, insights and the settle-up plan</td>
  </tr>
</table>

## Features

- Trips with members, a status (upcoming, active, settled), a cover image and a currency
- Equal, share-weighted, percent and exact splits, with cents rounded the same way on every client
- Itemized bills: give each line to the people who had it, with tax and tip spread by what each person ordered
- Expenses paid in another currency, converted at the ECB rate for the day (or one you type) and shown with what was paid
- Per-person balances and a greedy settle-up plan; suggested transfers can be recorded as payments
- Pay details on settle-up rows (say, an e-Transfer address) and once-a-day email reminders to people who owe you
- Direct person-to-person charges outside shared expenses
- Trip and per-category budgets, with progress against the trip dates
- Receipt photos on expenses, and receipt scanning that reads a photo into itemized lines, tax and tip for you to assign (Google Cloud Vision, when the API has a key)
- CSV import from card statements, with category guessing and duplicate detection
- Friends, invite links, and claim links that hand a placeholder member's history to a real account
- Email confirmation on sign-up and password reset
- Owner, editor and viewer roles per trip
- Revision history with undo and restore
- Live updates and presence over server-sent events
- Spending breakdowns by category and person
- CSV export of the ledger and settle-up plan
- Light and dark themes
- Installable as an app; trips you've opened load offline, and expenses added offline sync when you reconnect

## Setup

You need Node 20+ and the API running on `http://localhost:4000`.

```sh
cp .env.example .env.local
npm install
npm run dev        # http://localhost:3100
```

`NEXT_PUBLIC_API_URL` points the app at the API (no trailing slash, defaults to `http://localhost:4000`). It's baked into the bundle at build time, so changing it means rebuilding.

### Scripts

| Script | |
| --- | --- |
| `npm run dev` | dev server |
| `npm run build` / `npm start` | production build and serve |
| `npm run lint` | ESLint |
| `npm test` | unit tests for the split math and CSV parsing |
| `npm run test:e2e` | Playwright smoke test against a deployed app |

CI runs lint, a type-check, the tests and a build on pushes and pull requests.

If you're on Windows and the native SWC binaries are blocked, add `--webpack` to `dev` and `build` (for example `npm run dev -- --webpack`).

### Smoke test

`e2e/smoke.spec.ts` signs in, creates a trip with three people, adds a few expenses and checks the balances and settle-up plan, including after a reload.

```sh
E2E_EMAIL=you@example.com E2E_PASSWORD=... npm run test:e2e
E2E_BASE_URL=http://localhost:3100 E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
```

It needs an existing, confirmed account and skips without one. It isn't part of CI because it leaves a trip behind on whatever it points at.

## Project layout

- `app/`: routes. `(app)` holds the signed-in pages (dashboard, trip workspace, new trip). `/join/[code]`, `/verify-email`, `/forgot-password` and `/reset-password` are public.
- `components/`: UI. `expense-splitter.tsx` is the trip workspace, `ledger.tsx` the spreadsheet view, and `components/ui/` the shared buttons, fields, toasts and dialogs.
- `lib/api.ts`: the API client. All requests go through it.
- `lib/expense-data.ts`: splits, balances and settle-up. The API only stores raw data, so the math runs on the client. Tested in `test/`.
- `lib/csv-import.ts`, `lib/csv-export.ts`: statement import and ledger export.
- `lib/*-store.tsx`: React context stores (auth, trips, friends, comments, theme, realtime). Trip edits are optimistic and get re-fetched while the tab is visible.
- `lib/realtime-store.tsx`, `lib/realtime-events.ts`: the event stream connection and presence. Incoming events are applied to local state, and a client skips the echo of its own edits.

## Deployment

See [DEPLOY.md](./DEPLOY.md).

## License

[MIT](./LICENSE)
