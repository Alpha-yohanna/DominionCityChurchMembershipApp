import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPreviewMode, requireSupabaseConfig } from "@/lib/config";
import { SESSION_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

/**
 * 1. Refreshes the Supabase session cookie (Server Components cannot write
 *    cookies, so an expired access token has to be renewed here).
 * 2. Coarse, fast gate: unauthenticated visitors to protected areas are sent to
 *    sign-in (with a validated `next`). This is a UX optimisation only — every
 *    page and server action re-checks the session and permissions on the server
 *    (src/lib/auth/session.ts), and RLS enforces access in the database.
 */

/** The session cookie, possibly split into numbered chunks; not the "-code-verifier" left by sign-up. */
const SUPABASE_SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

const PROTECTED_PREFIXES = ["/home", "/attendance", "/profile", "/announcements", "/admin", "/onboarding"];

function hasSessionCookie(req: NextRequest): boolean {
  const preview = isPreviewMode();
  return req.cookies
    .getAll()
    .some((c) => (preview ? c.name === "dc_preview_session" : SUPABASE_SESSION_COOKIE.test(c.name)));
}

/** Returns a response carrying any refreshed cookies to both the page and the browser. */
async function refreshSession(req: NextRequest): Promise<NextResponse> {
  let res = NextResponse.next({ request: req });
  const { url, key } = requireSupabaseConfig();
  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          if (value) req.cookies.set(name, value);
          else req.cookies.delete(name);
        }
        res = NextResponse.next({ request: req });
        for (const { name, value, options } of cookiesToSet) res.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const res = !isPreviewMode() && hasSessionCookie(req) ? await refreshSession(req) : NextResponse.next();
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !hasSessionCookie(req)) {
    const url = req.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    const redirect = NextResponse.redirect(url);
    for (const cookie of res.cookies.getAll()) redirect.cookies.set(cookie); // clears an expired session
    return redirect;
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|media/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
