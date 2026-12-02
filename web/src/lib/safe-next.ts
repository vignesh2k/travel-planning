/**
 * Only allow redirects to paths on this site. Rejects protocol-relative
 * ("//x"), backslash tricks ("/\\x"), userinfo ("@x"), absolute URLs and
 * anything that decodes or normalises to one of those.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next) return "/";
  let decoded = next;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return "/";
  }
  for (const candidate of [next, decoded]) {
    if (!candidate.startsWith("/") || /^\/[\\/]/.test(candidate) || /[\u0000-\u001f\\]/.test(candidate)) return "/";
  }
  try {
    const url = new URL(next, "https://atlas.invalid");
    if (url.origin !== "https://atlas.invalid") return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
