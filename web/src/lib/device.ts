/** Server-side first guess at the layout; the client corrects it with matchMedia after mount. */
export function looksLikePhone(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  if (/iPad|Tablet/i.test(userAgent)) return false;
  return /iPhone|iPod|Android.+Mobile|Mobile Safari|Windows Phone/i.test(userAgent);
}
