# Deploying

The frontend runs on Netlify and the API ([splitsheet-api](https://github.com/Ethan-Haque/splitsheet-api)) runs on Coolify. They need to be on subdomains of the same parent domain, for example `trip.ethanhaque.ca` and `trip-api.ethanhaque.ca`. The session cookie is `SameSite=Lax`, so browsers only send it when both sites share a registrable domain. Login does not work from the default `*.netlify.app` address.

The frontend is built on Netlify's machines, not on the VPS. Running `next build` on the 2 GB VPS maxed out its CPU and took Coolify down with it.

## Netlify setup

1. Add new site → Import from Git → this repo, branch `master`. Netlify reads the build command, publish directory and Node version from `netlify.toml`, and applies its Next.js adapter automatically.
2. Site configuration → Environment variables: add `NEXT_PUBLIC_API_URL`, for example `https://trip-api.ethanhaque.ca`, with no trailing slash. It gets inlined during `next build` and does nothing at runtime, so changing it means triggering a new deploy.
3. Domain management: add `trip.ethanhaque.ca` as a custom domain, and point its DNS at Netlify with a `CNAME` to `<site-name>.netlify.app`. Netlify issues the certificate.
4. Delete the old frontend application in Coolify, after you remove its domain so it doesn't conflict with the new DNS record.

## After deploying

- Deploy the API first (see its own `DEPLOY.md`). Set its `CORS_ORIGIN` to this app's exact origin (`https://trip.ethanhaque.ca`) and its `COOKIE_DOMAIN` to the parent domain (`.ethanhaque.ca`). If either is wrong, login appears to work but every request after it returns 401.
- Netlify deploy previews run on `*.netlify.app`, so they can't log in against the production API.

## Docker (self-hosting)

The root `Dockerfile` still builds a standalone image (`output: 'standalone'` in `next.config.ts`), which you can run anywhere with `NEXT_PUBLIC_API_URL` passed as a build arg. Don't build it on a small VPS.
