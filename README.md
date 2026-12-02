# Atlas

A polished AI travel planner for the author and a small group of friends.
Live at **https://atlas.viggy.dev**.

Tell it about a trip in plain English — destination, days, what you love —
and it streams back a researched itinerary, neighbourhood-grouped hotels
with prefilled Booking links, and a map you can click through.

## Architecture

```
atlas.viggy.dev (Vercel, Next.js 16)
   ├── UI: React 19, MapLibre, motion
   ├── API routes: /api/trips…  ──▶ OpenRouter (Meta Muse Spark + Ember, web search)
   │                            ──▶ Google Geocoding / Photon (OSM)
   └── Supabase: Google OAuth + Postgres (trips, allowed_emails, user_profiles)
```

- **`web/`** — the whole app. See [web/README.md](web/README.md).
- **`api/`** — the retired FastAPI/Cloud Run backend, kept for reference until v2 is live.
- **`supabase/migrations/`** — Postgres schema with row-level security.
- **`docs/superpowers/`** — design specs and implementation plans.

## Access

Sign-in is gated by an allowlist (`public.allowed_emails`) — Google OAuth
only. To add a new user, insert their email in the Supabase SQL editor:

```sql
insert into public.allowed_emails(email) values ('friend@example.com');
```

## Local dev

```bash
cd web
npm install
cp .env.local.example .env.local  # fill in keys
npm run dev  # http://localhost:3000
```

## Deploy

Pushes to `main` auto-deploy on Vercel.

## History

Originally a Streamlit app at `travel-planning-hrdbmkamc8gul6xjk2cbrp.streamlit.app`
(retired May 2026 — see `git log --diff-filter=D --name-only` for the cutover).
