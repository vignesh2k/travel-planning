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
   └── Google Identity Services + atlas-travel-db Worker → Cloudflare D1 (atlas)
```

- **`web/`** — the whole app. See [web/README.md](web/README.md).
- **`api/`** — the retired FastAPI/Cloud Run backend, kept for reference until v2 is live.
- **`d1/`** — Worker, SQLite schema, migration and verification tools.
- **`supabase/migrations/`** — historical Postgres schema.
- **`docs/superpowers/`** — design specs and implementation plans.

## Access

Google sign-in requires a verified email in `allowed_emails`. Add a new user in the Atlas D1 console. The first login binds their Google subject to the account. Removing the allowlist entry also blocks active sessions.

```sql
insert into allowed_emails(email) values ('friend@example.com');
```

## Local dev

```bash
cd web
npm install
cp .env.local.example .env.local  # fill in keys
npm run dev  # http://localhost:3000
```

## Deploy

Pushes to `main` auto-deploy the web app on Vercel. Deploy changes in `d1/` separately with `wrangler deploy` from that directory. The Worker and Vercel production share the server-only secret `ATLAS_DB_KEY`. Run `node --test d1/worker.test.mjs` with Node 22.13+ to check database operations in memory.

## Data recovery

D1 is authoritative after cutover. Supabase holds a historical snapshot only. Before any rollback, export current D1 and reconcile post-cutover writes. Never run the initial import against a populated database.

The legacy export script runs from the repo root with `node --env-file=web/.env.local d1/export.mjs` using the original Supabase URL and service role key. Backups contain personal data and share links. Keep them private outside the repository. From `d1/`, `node import.mjs /absolute/snapshot/path` compares the snapshot with remote D1 without writing. For an empty recovery database only, check Wrangler's binding, run with `--import` and apply `sessions.sql` separately. Sessions must be re-established by Google sign-in.

## History

Originally a Streamlit app at `travel-planning-hrdbmkamc8gul6xjk2cbrp.streamlit.app`
(retired May 2026 — see `git log --diff-filter=D --name-only` for the cutover).
