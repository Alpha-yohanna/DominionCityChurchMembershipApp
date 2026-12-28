/**
 * Validate a post-auth redirect target. Only same-origin relative paths are
 * allowed, which prevents open-redirect attacks via `?next=` parameters.
 */
export function safeNextPath(next: unknown, fallback = "/home"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  // Must be a single leading slash; reject protocol-relative ("//evil") and "/\evil".
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Reject control characters and backslashes anywhere.
  if (/[\u0000-\u001f\\]/.test(next)) return fallback;
  try {
    const url = new URL(next, "http://local.invalid");
    if (url.origin !== "http://local.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** Append a validated `next` param to an auth route. */
export function withNext(path: string, next: string | null | undefined): string {
  if (!next) return path;
  const safe = safeNextPath(next, "");
  if (!safe) return path;
  return `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(safe)}`;
}
