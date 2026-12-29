# Atlas Web

The whole Atlas app — UI and API — as one Next.js 16 project on Vercel.

## How it works

- **Brief → plan.** `POST /api/trips` parses the brief (regex fast-path, then
  Meta **Muse Ember** via OpenRouter), inserts a draft trip, and streams
  **Muse Spark** output (with OpenRouter web search) back as NDJSON
  `PlanEvent`s: `trip`, `status`, `day`, `place`, `restaurants`, `done`, `error`.
- **Places** are geocoded as their line arrives — Google Geocoding if
  `GOOGLE_MAPS_API_KEY` works, otherwise Photon (OpenStreetMap).
- **UI.** `useTripStream` reduces events into a live trip; `TripWorkspace`
  renders day cards and MapLibre pins as they land (`motion` animations,
  bottom sheet on mobile, side panel on desktop).
- **Data.** The Next.js server calls named operations on the Cloudflare Worker in `../d1/`. Google sign-in uses a registered web origin, verified Google ID tokens, and opaque sessions stored as hashes in D1. Use a dedicated client and Worker for isolated development.

```
src/server/      server-only: env, OpenRouter client, auth, geocode, trips, refine
src/server/plan/ brief parsing, prompts, streaming planner, document builder
src/app/api/     route handlers
src/lib/         shared types, client fetchers, reducer + hook
src/components/  UI
```

Model slugs live only in `src/server/models.ts`.

## Getting started

```bash
cd web
npm install
cp .env.local.example .env.local   # fill in the values
npm run dev                        # http://localhost:3000
```

## Checks

```bash
npm test          # node:test unit tests
npm run lint
npm run build
```

Live planner smoke test (uses your OpenRouter key):

```bash
node --env-file=.env.local --conditions=react-server --import tsx scripts/smoke-plan.mts "3 days in Porto"
```

## Deploy

Pushes to `main` deploy through Vercel. Set `OPENROUTER_API_KEY` and `ATLAS_DB_KEY` on the server. `GOOGLE_MAPS_API_KEY` is optional. The production OAuth client authorises https://atlas.viggy.dev.
