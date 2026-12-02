# Atlas v2 Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dead FastAPI/Cloud Run backend with Next.js route handlers driving Meta Muse models over OpenRouter, and rebuild the core trip-planning UI (brief → streamed plan → map → refine → logbook → share) to be fast, animated and responsive.

**Architecture:** Server code lives in `web/src/server/` (server-only). A planner streams NDJSON events from Muse Spark (with OpenRouter's web plugin), the server geocodes places as they arrive and forwards typed events to the browser over an NDJSON response. Trips are stored in the existing Supabase `trips` table via the service-role client (anon/authenticated have no table grants). The UI is rebuilt around one `TripWorkspace` client component fed by a `useTripStream` hook, with `motion` for enter/layout animations.

**Tech Stack:** Next 16.2 (App Router, `proxy.ts`), React 19.2, Tailwind 4, MapLibre 5, `motion`, `openai` SDK (OpenRouter base URL), `@supabase/ssr` + `@supabase/supabase-js`, Node 22 `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-atlas-v2-rebuild-design.md`

## Global Constraints

- Planner model `meta/muse-spark-1.3`; fast model `meta/muse-ember`; both defined only in `web/src/server/models.ts`. No `-contributor` variants.
- Server-only env: `OPENROUTER_API_KEY`, `GOOGLE_MAPS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Never prefixed `NEXT_PUBLIC_`, never imported from client components (`import "server-only"` at top of every `src/server/*` module).
- `NEXT_PUBLIC_API_BASE` and every call to `api.atlas.viggy.dev` are removed.
- Stored `trips.document` keeps the existing `TripDocument` shape (`document_markdown`, `places`, `neighborhoods`, `restaurants`, `itinerary`, optional `planning`) so pre-v2 trips open unchanged.
- Every API route requires a signed-in user whose email is in `public.allowed_emails`; else 401/403.
- Read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `16-proxy.md` before writing route handlers; heed `web/AGENTS.md` MapLibre gotchas.
- Respect `prefers-reduced-motion`: all motion is disabled or reduced to opacity fades.
- Tests: `node --test` over `src/**/*.test.ts` (existing style: `node:assert/strict`, `.ts` import suffixes).

## Review Focus

1. Model emits a malformed / partial / fenced NDJSON line mid-stream → that line is skipped, the stream continues, the plan still completes.
2. Brief with no explicit duration ("Lisbon, food and fado") → defaults to 4 days, never 0 or NaN.
3. Client disconnects mid-generation (tab closed / navigation) → server aborts the OpenRouter request; the draft row is left `is_saved=false` and not marked complete.
4. Old trip whose `document.itinerary` is empty but `document_markdown` has `### Day N:` sections → itinerary still renders (markdown fallback parser).
5. Geocode miss or Google error for a place → place is kept with `lat/lng = null`, shown in the list, just not pinned; stream does not stall.

---

## File Structure

```
web/src/server/
  env.ts            server env reader (throws with key name if missing)
  models.ts         model slugs
  openrouter.ts     cached OpenAI client → openrouter.ai
  supabase-admin.ts service-role client
  auth.ts           requireUser(): {id,email} | Response(401/403)
  geocode.ts        geocode(name) with in-memory cache, never throws
  ndjson.ts         createLineSplitter(), parseEventLine()
  plan/
    brief.ts        parseBrief(text) via Ember → {destination, days, style, startDate}
    prompt.ts       planner system/user prompts
    planner.ts      planTrip(input, signal): AsyncGenerator<PlanEvent>
    document.ts     buildDocument(days, places, restaurants) → TripDocument; itineraryFromMarkdown()
  trips.ts          listTrips, getTrip, insertDraft, finalizeTrip, saveTrip, deleteTrip, setShare, getPublicTrip, updateDocument
  refine.ts         refineTrip(doc, instruction) via Spark → TripDocument
web/src/app/api/
  trips/route.ts                POST (stream plan), GET (list)
  trips/[slug]/route.ts         GET, DELETE
  trips/[slug]/save/route.ts    POST
  trips/[slug]/refine/route.ts  POST
  trips/[slug]/share/route.ts   POST, DELETE
web/src/lib/
  types.ts          + PlanEvent union (shared client/server)
  client-api.ts     browser fetchers for the routes above (replaces api.ts)
  use-trip-stream.ts hook: consume NDJSON, reduce into live TripDocument
web/src/components/v2/
  Composer.tsx, Logbook.tsx, TripWorkspace.tsx, DayList.tsx, DayCard.tsx,
  PlaceMap.tsx, RefineBar.tsx, ShareButton.tsx, Sheet.tsx, StatusTicker.tsx
```

Pages rewired: `app/page.tsx`, `app/trip/[slug]/page.tsx`, `app/s/[token]/page.tsx`. Old components not reachable from these pages are deleted in Task 8. `api/` (FastAPI) stays in the repo until cutover is confirmed, then is removed in a follow-up.

---

### Task 1: Server foundation

**Files:**
- Create: `web/src/server/{env,models,openrouter,supabase-admin,auth}.ts`
- Modify: `web/package.json` (add `openai`, `motion`, `server-only`; script `"test": "node --test 'src/**/*.test.ts'"`), `web/.env.local.example`
- Test: `web/src/server/env.test.ts`

**Interfaces:**
- Produces: `serverEnv(): { openrouterKey; googleMapsKey; supabaseUrl; serviceRoleKey }`; `MODELS = { planner: "meta/muse-spark-1.3", fast: "meta/muse-ember" } as const`; `openrouter(): OpenAI`; `supabaseAdmin(): SupabaseClient`; `requireUser(): Promise<{ id: string; email: string } | Response>`.

- [ ] Step 1: Test `serverEnv` throws an error whose message contains `OPENROUTER_API_KEY` when unset, and returns values when set. (Put the pure reader in `env.ts` without `server-only` side effects that break `node --test`; guard via a separate `server-only` import in the modules that use it.)
- [ ] Step 2: Run `npm test` → FAIL.
- [ ] Step 3: Implement the five modules. `requireUser` uses `createClient()` from `lib/supabase/server.ts`, `auth.getUser()`, then `supabaseAdmin().from("allowed_emails").select("email").eq("email", user.email).maybeSingle()`; returns `Response.json({error}, {status: 401|403})` on failure. `openrouter()` sets `defaultHeaders: { "HTTP-Referer": "https://atlas.viggy.dev", "X-Title": "Atlas" }`.
- [ ] Step 4: `npm test` → PASS; `npx tsc --noEmit` clean.
- [ ] Step 5: Commit `feat(web): server foundation for OpenRouter + Supabase admin`.

### Task 2: NDJSON + plan event types

**Files:**
- Create: `web/src/server/ndjson.ts`, Test: `web/src/server/ndjson.test.ts`
- Modify: `web/src/lib/types.ts`

**Interfaces:**
- Produces in `types.ts`:
  ```ts
  export type PlanEvent =
    | { type: "trip"; slug: string; destination: string; days: number; start_date: string | null }
    | { type: "status"; message: string }
    | { type: "day"; day: ItineraryDay }
    | { type: "place"; place: Place }
    | { type: "restaurants"; rows: string[][] }
    | { type: "done"; slug: string }
    | { type: "error"; message: string };
  ```
- Produces in `ndjson.ts`: `createLineSplitter(): (chunk: string) => string[]` (buffers partial lines, `flush()` property returns remainder); `parseModelLine(line: string): ModelLine | null` where `ModelLine = {kind:"day", day} | {kind:"place", place} | {kind:"restaurant", row} | {kind:"status", message}`; coerces unknown categories to `"logistics"` (map `hiking|nature|viewpoint|landmark` → `photography_spot`, `cafe|bar|food` → `restaurant`, `area|district` → `neighbourhood`).

- [ ] Step 1: Tests: splitter joins `'{"a":'` + `'1}\n{"b"'` + `':2}\n'` into exactly two lines; `parseModelLine` returns null for `"```json"`, `""`, `"not json"`, and `'{"kind":"day"}'` (missing fields); maps `{"kind":"place","name":"X","category":"hiking","description":"d"}` to category `photography_spot`; day without `bullets` array → null.
- [ ] Step 2: `npm test` → FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: `npm test` → PASS.
- [ ] Step 5: Commit `feat(web): NDJSON line parsing for planner stream`.

### Task 3: Geocoder + document builder

**Files:**
- Create: `web/src/server/geocode.ts`, `web/src/server/plan/document.ts`
- Test: `web/src/server/plan/document.test.ts`

**Interfaces:**
- Produces: `geocode(name: string): Promise<{lat:number; lng:number} | null>` (Google Geocoding, 5 s `AbortSignal.timeout`, caches hits and confirmed `ZERO_RESULTS`, never throws). `buildDocument(input: { days: ItineraryDay[]; places: Place[]; restaurants: string[][] }): TripDocument` — fills `document_markdown` in the legacy format (`## Vegetarian Restaurants` table + `## N-Day Itinerary` with `### Day N: title` and `**Morning:**` bullets) so old consumers still parse it. `itineraryFromMarkdown(md: string): ItineraryDay[]`. `normalizeDocument(raw: unknown): TripDocument` — fills missing arrays, falls back to `itineraryFromMarkdown` when `itinerary` is empty.

- [ ] Step 1: Tests: `buildDocument` → `itineraryFromMarkdown(doc.document_markdown)` round-trips titles and bullet items for a 2-day input; `normalizeDocument({document_markdown: "### Day 1: Alfama\n**Morning:**\n- Tram 28"})` yields one day titled `Alfama` with Morning item `Tram 28`; `normalizeDocument({})` returns empty arrays, not throws.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: Commit `feat(web): geocoder and trip document builder`.

### Task 4: Planner agent

**Files:**
- Create: `web/src/server/plan/{brief,prompt,planner}.ts`
- Test: `web/src/server/plan/brief.test.ts`

**Interfaces:**
- Consumes: `openrouter()`, `MODELS`, `createLineSplitter`, `parseModelLine`, `geocode`.
- Produces: `quickBrief(text: string): { destination: string | null; days: number | null }` (regex: "5 days in Lisbon", "Lisbon for a week", "weekend in Rome"=2, "a week"=7). `parseBrief(text, signal): Promise<{ destination: string; days: number; style: string; startDate: string | null }>` (Ember, `response_format: {type:"json_object"}`, clamps days to 1..21, default 4). `planTrip(input: { destination; days; style; profile?: string }, signal: AbortSignal): AsyncGenerator<PlanEvent>` — yields `status`, then `day`/`place`/`restaurants` as lines arrive.

Planner approach (decided): one streamed `chat.completions.create({ model: MODELS.planner, stream: true, plugins: [{ id: "web", max_results: 5 }], reasoning: { effort: "low" }, max_tokens: 9000 })`. Prompt asks for NDJSON only, in order: one `status` line, then for each day a `day` line `{kind:"day", number, title, bullets:[{time:"Morning"|"Afternoon"|"Evening", items:[…3]}]}` followed by that day's `place` lines (`name` geocodable "Place, City, Country", max 14 places total), then 4–7 `restaurant` lines `{kind:"restaurant", name, area, must_try}`. Geocoding runs concurrently per place (max 6 in flight); `place` events are yielded when their geocode settles. Kept prompt content from `api/api/llm/research.py` (specific, named, actionable bullets; vegetarian-friendly restaurants) plus the profile addendum.

- [ ] Step 1: Tests for `quickBrief`: `"5 days in Lisbon, food and fado"` → `{destination:"Lisbon", days:5}`; `"weekend in Rome"` → days 2; `"Lisbon, food and fado"` → days null; `"a week in Kyoto"` → 7.
- [ ] Step 2: FAIL. Step 3: implement all three files. Step 4: PASS.
- [ ] Step 5: Live smoke (needs `OPENROUTER_API_KEY` in `.env.local`): `node --env-file=.env.local --experimental-strip-types scripts/smoke-plan.ts "3 days in Porto"` prints ≥3 `day` events and ≥1 `place` with coords. (Script lives in `web/scripts/`, not shipped.)
- [ ] Step 6: Commit `feat(web): Muse Spark streaming planner`.

### Task 5: Trip data layer + API routes

**Files:**
- Create: `web/src/server/trips.ts`, `web/src/server/refine.ts`, `web/src/app/api/trips/**/route.ts` (5 files per File Structure)
- Create: `web/src/lib/client-api.ts`

**Interfaces:**
- Produces (`trips.ts`): `listTrips(userId): Promise<TripSummary[]>` (is_saved = true, newest first, no `document` column); `getTrip(slug, userId): Promise<TripFull | null>` (runs `normalizeDocument`); `insertDraft(userId, meta): Promise<{id; slug}>` (purges that user's unsaved, unshared drafts first; slug via `slugify(destination)-{days}d-{6 random base36}`); `finalizeTrip(id, doc: TripDocument)` (writes document + centroid); `saveTrip`, `deleteTrip`, `setShare(slug, userId, on: boolean): Promise<string | null>`, `getPublicTrip(token): Promise<PublicTrip | null>`, `updateDocument(slug, userId, doc)`.
- `refineTrip(doc: TripDocument, instruction: string, signal): Promise<TripDocument>` — Spark, `response_format: json_object`, returns `{days, places, restaurants}` then geocodes only places whose name is new, then `buildDocument`.
- `POST /api/trips` body `{ text: string; start_date?: string }` → `200 application/x-ndjson`, first event `trip` within the time of `quickBrief` (+ `parseBrief` only if quickBrief misses destination), headers `Cache-Control: no-store`, `X-Accel-Buffering: no`; `export const maxDuration = 300`. Abort upstream on `request.signal`. On completion `finalizeTrip` then `done`; on error `error` event and the draft is deleted.
- `client-api.ts`: `streamPlan(body, signal): AsyncGenerator<PlanEvent>`, `refine(slug, instruction)`, `saveTrip(slug)`, `deleteTrip(slug)`, `share(slug, on)`.

- [ ] Step 1: Test `server/trips.test.ts` for the pure helpers only: `makeSlug("São Miguel, Azores", 5)` matches `/^sao-miguel-azores-5d-[a-z0-9]{6}$/`; `centroid([{lat:1,lng:1},{lat:3,lng:3},{lat:null,lng:null}])` → `{lat:2,lng:2}`.
- [ ] Step 2: FAIL. Step 3: implement data layer, refine, routes, client-api. Step 4: PASS; `npx tsc --noEmit` clean.
- [ ] Step 5: `curl` against `npm run dev` without a session cookie → `POST /api/trips` returns 401.
- [ ] Step 6: Commit `feat(web): trip API routes on Next`.

### Task 6: Streaming hook + workspace UI

**Files:**
- Create: `web/src/lib/use-trip-stream.ts`, `web/src/components/v2/{TripWorkspace,DayList,DayCard,PlaceMap,RefineBar,ShareButton,Sheet,StatusTicker}.tsx`
- Modify: `web/src/app/trip/[slug]/page.tsx`, `web/src/app/globals.css`
- Test: `web/src/lib/use-trip-stream.test.ts` (tests the exported pure reducer)

**Interfaces:**
- Produces: `reducePlan(state: LiveTrip, ev: PlanEvent): LiveTrip` where `LiveTrip = { slug: string | null; destination: string; days: number; status: string; itinerary: ItineraryDay[]; places: Place[]; restaurants: string[][]; phase: "idle"|"streaming"|"done"|"error"; error?: string }`. `useTripStream()` → `{ trip: LiveTrip; start(body): void; cancel(): void }`; on `trip` event calls `history.replaceState` to `/trip/{slug}` (no navigation, no remount).
- `TripWorkspace({ initial?: TripFull; live?: LiveTrip; readOnly?: boolean })`.

UI decisions: desktop ≥1024px = 440px left panel (header, day tabs, day list, refine bar pinned bottom) + full-bleed map; mobile = full-screen map with a draggable `Sheet` (snap points 18% / 55% / 92%, `motion` drag, not `vaul`). Day cards enter with `motion` stagger (y 12→0, opacity, 220 ms, spring), skeleton placeholders for days not yet streamed (count = `days`). Map pins drop in (child element scale 0→1, per AGENTS.md never transform the marker root) and the map `fitBounds` animates as pins accumulate (debounced 400 ms). Selecting a day filters pins + flies map; hovering a bullet that mentions a place name pulses its pin. `StatusTicker` crossfades status messages. Palette/typography stays the existing paper + terracotta tokens with Instrument Serif headings.

- [ ] Step 1: Reducer tests: `day` events out of order (2 then 1) end sorted by `number`; duplicate `place` name replaces rather than appends; `error` sets phase `error` and keeps already-streamed days.
- [ ] Step 2: FAIL. Step 3: implement hook + components + page (server component loads trip via `getTrip`, `notFound()` when null). Step 4: PASS; `npx tsc --noEmit`; `npm run lint`.
- [ ] Step 5: Commit `feat(web): animated streaming trip workspace`.

### Task 7: Home (composer + logbook) and share page

**Files:**
- Create: `web/src/components/v2/{Composer,Logbook}.tsx`
- Modify: `web/src/app/page.tsx`, `web/src/app/s/[token]/page.tsx`, `web/src/app/auth/signin/page.tsx` (only if it imports removed code)

**Interfaces:**
- Consumes: `listTrips`, `getPublicTrip`, `useTripStream`, `TripWorkspace`.

Decisions: Home = serif "Where to?" title, one large composer (textarea, Enter submits, Shift+Enter newline, optional date chip, 4 example chips that fill the box), logbook grid of saved trips below (cards with destination, days, date; `motion` hover lift; delete via menu with confirm). Submitting morphs straight into the workspace on the same page (shared-layout transition of the composer into the panel header, `layoutId="trip-header"`), then URL becomes `/trip/{slug}` via the hook. A "Save to logbook" button appears in the workspace header once `done`. Share page renders `TripWorkspace readOnly`.

- [ ] Step 1: `npm run build` passes.
- [ ] Step 2: Commit `feat(web): new home composer, logbook and share page`.

### Task 8: Remove dead code, docs, end-to-end check

**Files:**
- Delete: `web/src/lib/api.ts`, `web/src/lib/streamingTrip.ts`, components and lib modules no longer imported (verify with `npx tsc --noEmit` + `grep`), `web/src/app/today`, `web/src/app/profile` (ported later), `NEXT_PUBLIC_API_BASE` from `.env.local.example`.
- Modify: `README.md`, `web/README.md` (architecture, env vars, Muse models), `web/AGENTS.md` (new server layout).

- [ ] Step 1: `npm test && npx tsc --noEmit && npm run lint && npm run build` all pass.
- [ ] Step 2: `npm run dev`, sign in in the browser pane, plan "3 days in Porto": first day card visible < 10 s, pins drop, refine "swap day 2 dinner for something cheaper" updates in place, save → appears in logbook, share link opens signed-out.
- [ ] Step 3: Mobile viewport (375×812): sheet drags between snaps, map usable, no horizontal scroll.
- [ ] Step 4: Commit `chore(web): remove FastAPI client code, update docs`.
- [ ] Step 5: Walk the user through Vercel env vars (OPENROUTER_API_KEY, GOOGLE_MAPS_API_KEY, SUPABASE_SERVICE_ROLE_KEY; remove NEXT_PUBLIC_API_BASE) and deploy.
