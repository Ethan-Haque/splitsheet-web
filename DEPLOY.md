# Deploying the frontend on Coolify

The frontend and the API (`expense-spliiter-backend`) are deployed as two Coolify
applications. They must be served as **subdomains of the same parent domain**
(e.g. `app.example.com` and `api.example.com`) — the API's session cookie uses
`SameSite=Lax`, which browsers only send when both sites share a registrable domain.

## Coolify setup

1. **New Application** → this Git repository, branch to deploy.
2. **Build Pack**: Dockerfile (the `Dockerfile` at the repo root).
3. **Environment variable** (must be marked as a **Build Variable** — it is inlined
   into the JS bundle during `next build` and does nothing at runtime):

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://api.<your-domain>` (no trailing slash) |

4. **Port**: `3000` (the container listens on 3000).
5. **Domain**: `https://app.<your-domain>`.

## After deploying

- Deploy the backend first (see `DEPLOY.md` in `expense-spliiter-backend`) and set its
  `CORS_ORIGIN` to this app's exact origin (`https://app.<your-domain>`) and
  `COOKIE_DOMAIN` to `.<your-domain>` — otherwise login succeeds but the session
  cookie is never sent back and every request returns 401.
- Changing `NEXT_PUBLIC_API_URL` requires a **rebuild**, not just a restart.

## Notes

- `next.config.ts` uses `output: 'standalone'`, so the runtime image contains only the
  traced server files — no `node_modules` install in the final stage.
- Local production build on this machine: `npx next build --webpack` (the default
  Turbopack build needs native SWC binaries that are blocked locally; Docker/CI builds
  on Linux use the default just fine).
