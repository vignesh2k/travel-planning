// Dev-only: node --env-file=.env.local --conditions=react-server --import tsx scripts/smoke-plan.mts "3 days in Porto"
import { parseBrief } from "../src/server/plan/brief";
import { planTrip } from "../src/server/plan/planner";
import { quickBrief } from "../src/server/plan/quick-brief";

const text = process.argv[2] ?? "3 days in Porto";
const t0 = Date.now();
const ms = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const ctrl = new AbortController();
const quick = quickBrief(text);
const brief = await parseBrief(text, ctrl.signal);
console.log(ms(), "quick", quick, "brief", brief);
for await (const ev of planTrip({ destination: quick.destination ?? brief.destination, days: quick.days ?? brief.days, style: brief.style }, ctrl.signal)) {
  const info = ev.type === "day" ? `${ev.day.number} ${ev.day.title} (${ev.day.bullets.length} groups)`
    : ev.type === "place" ? `${ev.place.name} ${ev.place.lat?.toFixed(3)},${ev.place.lng?.toFixed(3)}`
    : ev.type === "status" ? ev.message : ev.type === "restaurants" ? `${ev.rows.length} rows` : "";
  console.log(ms(), ev.type, info);
}
