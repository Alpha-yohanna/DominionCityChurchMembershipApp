import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { requireSupabaseConfig } from "@/lib/config";
import { SESSION_COOKIE_OPTIONS } from "./cookies";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Uses the public key + the user's session cookie, so every query runs under
 * Row Level Security as that user. The service-role key is never used.
 * `cache` shares one client per render, so a page verifies the session once.
 */
export const createSupabaseServerClient = cache(async () => {
  const cookieStore = await cookies();
  // supabase-js reads the clock to check token expiry, which must not happen
  // while Next.js is prerendering (cookies() can resolve during a prefetch).
  await io();
  const { url, key } = requireSupabaseConfig();
  return createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session cookie on the next request.
        }
      },
    },
  });
});

/**
 * Signed-out client for public data. Reads no cookies, so it is safe inside
 * "use cache" and can never leak one user's data into a shared cache.
 */
export function createSupabasePublicClient() {
  const { url, key } = requireSupabaseConfig();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
