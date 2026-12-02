import "server-only";

export interface FxRate {
  /** Multiply a local amount by this to get GBP. 1 when `ok` is false. */
  rate: number;
  /** ISO date the rate is for. */
  date: string;
  ok: boolean;
}

const TTL_MS = 12 * 60 * 60 * 1000;
const cache = new Map<string, { value: FxRate; at: number }>();
const today = () => new Date().toISOString().slice(0, 10);

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

/** Frankfurter (ECB rates, ~30 currencies). */
async function frankfurter(code: string): Promise<FxRate | null> {
  const body = (await getJson(`https://api.frankfurter.dev/v1/latest?from=${code}&to=GBP`)) as { date?: string; rates?: { GBP?: number } };
  const rate = body.rates?.GBP;
  return typeof rate === "number" && rate > 0 ? { rate, date: body.date ?? today(), ok: true } : null;
}

/** open.er-api.com (keyless, ~160 currencies) — covers what the ECB doesn't (VND, PEN, MAD…). */
async function erApi(code: string): Promise<FxRate | null> {
  const body = (await getJson(`https://open.er-api.com/v6/latest/${code}`)) as { result?: string; time_last_update_unix?: number; rates?: { GBP?: number } };
  const rate = body.rates?.GBP;
  if (body.result !== "success" || typeof rate !== "number" || rate <= 0) return null;
  const date = body.time_last_update_unix ? new Date(body.time_last_update_unix * 1000).toISOString().slice(0, 10) : today();
  return { rate, date, ok: true };
}

/** {currency} → GBP. Cached in memory; never throws — falls back to rate 1 with ok:false. */
export async function gbpRate(currency: string): Promise<FxRate> {
  const code = currency.trim().toUpperCase();
  if (code === "GBP") return { rate: 1, date: today(), ok: true };
  if (!/^[A-Z]{3}$/.test(code)) return { rate: 1, date: today(), ok: false };

  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  for (const source of [frankfurter, erApi]) {
    try {
      const value = await source(code);
      if (value) {
        cache.set(code, { value, at: Date.now() });
        return value;
      }
    } catch (e) {
      console.warn("[fx]", code, e instanceof Error ? e.message : e);
    }
  }
  return { rate: 1, date: today(), ok: false };
}
