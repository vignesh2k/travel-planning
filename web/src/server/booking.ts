/** Booking.com search links. Pure (no server-only) so node --test can load it. Never trust model URLs. */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Adds `days` to a YYYY-MM-DD date in UTC; null if the input isn't a real calendar date. */
export function addDays(iso: string, days: number): string | null {
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const clampInt = (n: number, lo: number, hi: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;

/**
 * Booking.com search for one hotel in the trip's city. Searching "<hotel>, <city>" reliably
 * surfaces the property first without needing Booking's dest_id. Dates are only set when the
 * trip has a valid start date (check-out = start + days, as in v1).
 */
export function bookingUrl(hotel: string, destination: string, startDate: string | null, days: number, adults: number): string {
  const name = hotel.trim();
  const city = destination.split(",")[0].trim();
  const ss = !city || name.toLowerCase().includes(city.toLowerCase()) ? name : `${name}, ${city}`;
  const params = new URLSearchParams({
    ss,
    group_adults: String(clampInt(adults, 1, 10, 2)),
    no_rooms: "1",
    group_children: "0",
  });
  const nights = clampInt(days, 1, 60, 1);
  const checkout = startDate ? addDays(startDate, nights) : null;
  if (startDate && checkout) {
    params.set("checkin", startDate);
    params.set("checkout", checkout);
  }
  return `https://www.booking.com/searchresults.html?${params.toString()}`;
}
