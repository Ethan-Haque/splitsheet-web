# Deploying

The frontend and the API ([splitsheet-api](https://github.com/Ethan-Haque/splitsheet-api)) run as two Coolify applications. They need to be on subdomains of the same parent domain, for example `trip.ethanhaque.ca` and `trip-api.ethanhaque.ca`. The session cookie is `SameSite=Lax`, so browsers only send it when both sites share a registrable domain.

## Coolify setup

1. New Application from this repo, branch `master`.
2. Build pack: Dockerfile (the one at the repo root).
3. Add `NEXT_PUBLIC_API_URL` (for example `https://trip-api.ethanhaque.ca`, no trailing slash) and mark it as a Build Variable. It gets inlined during `next build` and does nothing at runtime.
4. Port `3000`.
5. Domain, for example `https://trip.ethanhaque.ca`.

## After deploying

- Deploy the API first (see its own `DEPLOY.md`). Set its `CORS_ORIGIN` to this app's exact origin and its `COOKIE_DOMAIN` to the parent domain (`.ethanhaque.ca`). If either is wrong, login appears to work but every request after it returns 401.
- Changing `NEXT_PUBLIC_API_URL` needs a rebuild, not just a restart.

`next.config.ts` uses `output: 'standalone'`, so the final image only contains the traced server files and no `node_modules` install.
