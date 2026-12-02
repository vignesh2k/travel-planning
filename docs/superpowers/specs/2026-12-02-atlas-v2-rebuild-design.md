# Atlas v2 — rebuild design

## Why
atlas.viggy.dev is down: the FastAPI backend on Cloud Run returns 500/503,
while the Vercel frontend still serves. The user wants the whole thing
reworked to be (a) faster, (b) more responsive, (c) work better, on newer
agentic models, with good animation and a responsive trip-planner feel.

## Decisions (user's)
- **Architecture A — one app.** Retire the Cloud Run FastAPI service. All
  server logic moves into the Next.js app on Vercel (route handlers).
  Supabase (auth, Postgres, RLS, allowlist) stays.
- **Models: Meta Muse via OpenRouter.**
  - Planner agent (tool-calling, streaming): `meta/muse-spark-1.3`
  - Fast jobs (brief parsing, refine chips, small edits): `meta/muse-ember`
  - Kept behind one `models.ts` so slugs change in one place.
- **Core first.** First pass covers: sign in → brief → streamed plan →
  map → refine → logbook → share. Budget, PDF guide, hotels tab, plan
  health, profile, today view are ported in a later pass.

## Goals
- First visible content within ~1–2 s of submitting a brief (streamed
  status + day skeletons), whole plan in well under a minute.
- No second deploy to break; one `git push` ships everything.
- Smooth, purposeful motion: day cards and map pins animate in as the
  agent produces them; transitions between logbook / trip feel continuous.
- Works on phone (bottom sheet over map) and desktop (split panel + map).

## Non-goals (this pass)
- Budget, PDF, hotels, plan-health, profile, today, offline SW.
- Changing the DB schema beyond what's needed. Existing trips must still
  open (same `document` JSON shape: places, itinerary, neighborhoods…).

## How it works
- **Planner** (`web/src/server/plan/`): OpenAI-compatible client pointed
  at OpenRouter. Muse Spark runs with OpenRouter's web-search plugin and
  streams one JSON object per line (day, place, restaurant), so the UI
  receives typed pieces as they're produced instead of one blob at the
  end. The server geocodes each place (Google Maps) the moment its line
  arrives. (Builder's call: a single streamed call instead of a multi-turn
  tool loop. Tool round-trips added 5–15 s each, and line streaming gets
  the first day card on screen far sooner.)
- **Streaming**: route handler returns an SSE / NDJSON stream of typed
  events (`status`, `day`, `place`, `done`, `error`). Client renders each
  event immediately with enter animations.
- **Persistence**: trip row inserted at start (draft), updated when done;
  same `trips` table and `is_saved` semantics.
- **Auth**: Supabase SSR session in route handlers; allowlist enforced
  server-side (service role check) as before.
- **Refine**: Muse Ember (or Spark for big changes) returns a patched
  document; diff animated in.
- **Share**: `/s/[token]` reads via server with service role, limited shape.

## Frontend
- Next 16 + React 19 + Tailwind 4 (existing), MapLibre (existing), add
  `motion` for animation. Reuse existing visual language where it's good;
  rebuild the trip workspace for speed (fewer nested client components,
  server components for logbook/share).

## Left to the builder
Prompt wording, exact event schema, component breakdown, which existing
components are worth keeping vs rewriting.

## Ops the user must do
- Add `OPENROUTER_API_KEY`, `GOOGLE_MAPS_API_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` to Vercel env.
- Point nothing at `api.atlas.viggy.dev` any more; Cloud Run can be
  deleted after cutover.
