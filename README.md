# Blossom — Flower Shop (Tashkent)

Vite + React storefront and admin dashboard, deployable to Vercel as a static SPA.

| Route    | Page                          |
| -------- | ----------------------------- |
| `/`      | Customer storefront           |
| `/admin` | Admin dashboard               |

## Local development

Requires Node 18+.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run preview  # serve the production build locally
```

## Backend

Both pages currently run on **in-memory mock data**, so the deployed site works
with no server. To connect the Django API in `blossom_backend.zip`:

1. Deploy the Django backend somewhere with a public HTTPS URL (Vercel's static
   hosting will not run it — use Railway, Render, Fly.io, or a VPS).
2. In [src/BlossomShop.jsx](src/BlossomShop.jsx), set `USE_MOCK_API = false` and
   point `BASE_URL` at that deployed API.
3. Add the Vercel domain to Django's `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`.

See [SETUP.md](SETUP.md) for backend setup, API endpoints, and Telegram bot commands.

## Deployment

Pushed to GitHub and imported at [vercel.com/new](https://vercel.com/new). Vercel
auto-detects Vite; no build settings need changing. [vercel.json](vercel.json)
rewrites all paths to `index.html` so `/admin` survives a page refresh.
