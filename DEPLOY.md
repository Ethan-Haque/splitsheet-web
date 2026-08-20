# Deploying the frontend on Coolify

The frontend and the API (`splitsheet-api`) are deployed as two Coolify
applications. They must be served as **subdomains of the same parent domain**
(`trip.ethanhaque.ca` and `trip-api.ethanhaque.ca`) — the API's session cookie uses
`SameSite=Lax`, which browsers only send when both sites share a registrable domain.

## Coolify setup

1. **New Application** → this Git repository, branch `master`.
2. **Build Pack**: Dockerfile (the `Dockerfile` at the repo root).
3. **Environment variable** (must be marked as a **Build Variable** — it is inlined
   into the JS bundle during `next build` and does nothing at runtime):

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://trip-api.ethanhaque.ca` (no trailing slash) |

4. **Port**: `3000` (the container listens on 3000).
5. **Domain**: `https://trip.ethanhaque.ca`.

## After deploying

- Deploy the backend first (see `DEPLOY.md` in `splitsheet-api`) and set its
  `CORS_ORIGIN` to this app's exact origin (`https://trip.ethanhaque.ca`) and
  `COOKIE_DOMAIN` to `.ethanhaque.ca` — otherwise login succeeds but the session
  cookie is never sent back and every request returns 401.
- Changing `NEXT_PUBLIC_API_URL` requires a **rebuild**, not just a restart.

## Notes

- `next.config.ts` uses `output: 'standalone'`, so the runtime image contains only the
  traced server files — no `node_modules` install in the final stage.
- Local production build on this machine: `npx next build --webpack` (the default
  Turbopack build needs native SWC binaries that are blocked locally; Docker/CI builds
  on Linux use the default just fine).
