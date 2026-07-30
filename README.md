# Blossom — Flower Shop (Tashkent)

Two independent Vite + React apps in one repo, deployed as two separate Vercel
projects.

| App                | Directory | Deployment                     |
| ------------------ | --------- | ------------------------------ |
| Customer storefront | `shop/`   | `blossom-shop-nu.vercel.app`   |
| Admin dashboard     | `admin/`  | separate project               |

They share no code, so each directory is a self-contained app with its own
`package.json`. A push to `main` rebuilds both projects.

## Local development

Requires Node 18+. Install per app:

```bash
cd shop     # or: cd admin
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run preview  # serve the production build locally
```

## Vercel configuration

Both projects point at the same GitHub repo and are told apart by the
**Root Directory** setting:

| Project        | Root Directory | Framework |
| -------------- | -------------- | --------- |
| blossom-shop   | `shop`         | Vite      |
| blossom-admin  | `admin`        | Vite      |

Everything else stays at Vercel's Vite defaults (`npm run build` → `dist`).
No `vercel.json` is needed — each app is a single page served at `/`, so there
are no client-side routes to rewrite.

The admin app sends `noindex, nofollow` so it stays out of search results. It has
no login; add real auth when the backend is wired up.

## Backend

Both apps currently run on **in-memory mock data**, so they work with no server.
To connect the Django API in `blossom_backend.zip`:

1. Deploy the Django backend somewhere with a public HTTPS URL (Vercel's static
   hosting will not run it — use Railway, Render, Fly.io, or a VPS).
2. In [shop/src/BlossomShop.jsx](shop/src/BlossomShop.jsx), set
   `USE_MOCK_API = false` and point `BASE_URL` at that deployed API.
3. Add both Vercel domains to Django's `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`.

See [SETUP.md](SETUP.md) for backend setup, API endpoints, and Telegram bot commands.
