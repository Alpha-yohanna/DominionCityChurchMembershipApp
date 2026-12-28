import "server-only";
import type { AuthError, SupabaseClient } from "@supabase/supabase-js";
import { DataAccessError, type AuthService } from "@/lib/data/repository";
import type { AdminRole, SessionUser } from "@/lib/domain/types";
import { normalisePhone } from "@/lib/phone";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unwrap } from "./errors";

/**
 * Supabase Auth: email + password with a 6-digit email code. Brute-force and
 * email-sending limits are enforced by Supabase Auth itself, because its
 * endpoints can also be called directly with the public key.
 */

const isRateLimited = (e: AuthError) => e.status === 429;

function logUnexpected(step: string, e: AuthError) {
  console.error(`[auth] ${step} failed:`, e.code ?? e.name, e.status ?? "");
}

/** Name, profile state and roles always come from the database, never from the token's metadata. */
async function loadSessionUser(supabase: SupabaseClient, userId: string): Promise<SessionUser | null> {
  const row = unwrap(
    await supabase
      .from("people")
      .select("id, email, first_name, last_name, profile_complete, admin_roles!admin_roles_user_id_fkey(role)")
      .eq("auth_user_id", userId)
      .maybeSingle(),
  );
  if (!row) return null;
  return {
    id: row.id,
    email: row.email ?? "",
    firstName: row.first_name,
    lastName: row.last_name,
    emailVerified: true, // a person row only exists once the email is confirmed
    profileComplete: row.profile_complete,
    roles: (row.admin_roles as Array<{ role: AdminRole }>).map((r) => r.role),
  };
}

async function requireSessionUser(supabase: SupabaseClient, userId: string): Promise<SessionUser> {
  const user = await loadSessionUser(supabase, userId);
  if (!user) throw new DataAccessError("unavailable", "No person record for this account. Have the database migrations been applied?");
  return user;
}

export const supabaseAuth: AuthService = {
  async getSessionUser() {
    const supabase = await createSupabaseServerClient();
    // getClaims() verifies the token; getSession() alone would trust the cookie.
    const { data } = await supabase.auth.getClaims();
    return data?.claims.sub ? loadSessionUser(supabase, data.claims.sub) : null;
  },

  async signUp(input) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { first_name: input.firstName, last_name: input.lastName, phone: normalisePhone(input.phone) } },
    });
    // Enumeration-safe: an existing address gets the same answer as a new one.
    if (!error || error.code === "user_already_exists" || error.code === "email_exists") return { ok: true, email: input.email };
    if (isRateLimited(error)) return { ok: false, error: "rate_limited" };
    if (error.code === "weak_password") {
      throw new DataAccessError("invalid", "That password is too easy to guess. Please choose a stronger one.");
    }
    logUnexpected("sign-up", error);
    return { ok: false, error: "unavailable" };
  },

  async verifyEmailOtp(email, token) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      if (isRateLimited(error)) return { ok: false, error: "rate_limited" };
      if (error.status && error.status < 500) return { ok: false, error: "invalid_or_expired" };
      logUnexpected("code verification", error);
      return { ok: false, error: "unavailable" };
    }
    if (!data.user) return { ok: false, error: "invalid_or_expired" };
    return { ok: true, user: await requireSessionUser(supabase, data.user.id) };
  },

  async resendEmailOtp(email) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error && !isRateLimited(error)) logUnexpected("code resend", error);
    return { ok: !error };
  },

  async signIn(email, password) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (isRateLimited(error)) return { ok: false, error: "rate_limited" };
      if (error.code === "email_not_confirmed") return { ok: false, error: "email_not_verified" };
      if (error.status && error.status < 500) return { ok: false, error: "invalid_credentials" };
      logUnexpected("sign-in", error);
      return { ok: false, error: "unavailable" };
    }
    return { ok: true, user: await requireSessionUser(supabase, data.user.id) };
  },

  async signOut() {
    const supabase = await createSupabaseServerClient();
    // This device only, matching the button's meaning. Cookies are cleared even if the API call fails.
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) logUnexpected("sign-out", error);
  },
};
