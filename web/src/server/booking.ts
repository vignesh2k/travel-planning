/** Booking.com search links. Pure (no server-only) so node --test can load it. Never trust model URLs. */

import { addDays, MAX_STAY_ADULTS, stayNights } from "../lib/stay.ts";

const clampInt = (n: number, lo: number, hi: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;

/**
 * Booking.com search for one hotel in the trip's city. Searching "<hotel>, <city>" reliably
 * surfaces the property first without needing Booking's dest_id. Dates are only set when the
 * trip has a valid start date (check-out = start + days, as in v1).
 */
export function bookingUrl(hotel: string, destination: string, startDate: string | null, days: number, adults: number, rooms = 1): string {
  const name = hotel.trim();
  const city = destination.split(",")[0].trim();
  const ss = !city || name.toLowerCase().includes(city.toLowerCase()) ? name : `${name}, ${city}`;
  const party = clampInt(adults, 1, MAX_STAY_ADULTS, 2);
  const params = new URLSearchParams({
    ss,
    group_adults: String(party),
    no_rooms: String(clampInt(rooms, 1, party, 1)),
    group_children: "0",
  });
  const nights = stayNights(days);
  const checkout = startDate ? addDays(startDate, nights) : null;
  if (startDate && checkout) {
    params.set("checkin", startDate);
    params.set("checkout", checkout);
  }
  return `https://www.booking.com/searchresults.html?${params.toString()}`;
}
