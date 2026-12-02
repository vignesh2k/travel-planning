<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

# Web Gotchas

- **MapLibre popups have `pointer-events: none` on the root by default.** That means `mouseenter`/`mouseleave` listeners attached to the popup root never fire. Override with `pointer-events: auto !important` in `globals.css` (we already do this for `.atlas-popup`). Without it, hover popups close the moment your cursor leaves the marker dot.
- **Don't set `transform` on a MapLibre marker's root element.** MapLibre uses `transform: translate(...)` on the root to position the marker; setting `transform: scale(...)` on the same element wipes the position and the marker snaps to (0, 0) of the container until the next render tick. Render the visual dot as a CHILD element and animate the child's transform instead. See `web/src/components/PlaceMap.tsx`.
- **Tailwind v4 dropped `cursor: pointer` defaults on buttons.** We restore it via a global rule in `globals.css`. If you add a new interactive element that should look clickable, give it `cursor-pointer` or use `<button>`.
- **Server code lives in `src/server/` and starts with `import "server-only"`.** Never import it from a client component. Pure helpers that need unit tests (e.g. `quick-brief.ts`, `trip-helpers.ts`, `geocode-parse.ts`) skip that import so `node --test` can load them.
- **Muse models always reason.** OpenRouter rejects disabling reasoning; set `reasoning.effort` and leave generous `max_tokens`, or `content` comes back empty.
- **Planner lines must stay flat.** Muse Spark breaks nested JSON on a single NDJSON line; day lines use `morning/afternoon/evening` arrays.
- **Route source updates need a loaded style.** The `day-route` GeoJSON source is registered inside `map.on("load", ...)`. The effect that calls `setData()` on it must guard with `map.isStyleLoaded() && map.getSource("day-route")` — without that guard the first day-switch can fire before the source exists and crash with "Source 'day-route' is not in the map". Fall back to `map.once("idle", apply)` when the style isn't ready.
- **`public/sw.js` is a kill switch** that clears the old v1 offline caches and unregisters itself. Don't add a new SW without a cache-version plan.
<!-- END:nextjs-agent-rules -->
