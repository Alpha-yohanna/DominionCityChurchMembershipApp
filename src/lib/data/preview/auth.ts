import "server-only";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { AuthService, SignInResult, SignUpResult, VerifyOtpResult } from "@/lib/data/repository";
import type { SessionUser } from "@/lib/domain/types";
import { normalisePhone } from "@/lib/phone";
import { getPreviewSessionSecret } from "@/lib/server-config";
import { getPreviewStore, hashPassword, newUserRecord, type PreviewStore } from "./store";
import { hitRateLimit } from "./rate-limit";

/**
 * PREVIEW MODE ONLY — mirrors Supabase Auth semantics (email + password,
 * 6-digit email OTP verification, long-lived session cookie) so the UI is
 * built against the real flow. No email is sent: the OTP is returned to the
 * UI and shown with a clear "preview" label instead.
 */

export const PREVIEW_SESSION_COOKIE = "dc_preview_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days — "trusted session", no weekly re-login
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function sign(value: string): string {
  return createHmac("sha256", getPreviewSessionSecret()).update(value).digest("base64url");
}

function encodeSession(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

function decodeSession(raw: string | undefined): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot <= 0) return null;
  const userId = raw.slice(0, dot);
  const sig = Buffer.from(raw.slice(dot + 1));
  const expected = Buffer.from(sign(userId));
  return sig.length === expected.length && timingSafeEqual(sig, expected) ? userId : null;
}

function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

export function toSessionUser(store: PreviewStore, userId: string): SessionUser | null {
  const user = store.users.get(userId);
  const person = store.persons.get(userId);
  if (!user || !person) return null;
  return {
    id: user.id,
    email: user.email,
    firstName: person.firstName,
    lastName: person.lastName,
    emailVerified: user.emailVerified,
    profileComplete: person.profileComplete,
    roles: store.roles.filter((r) => r.userId === user.id).map((r) => r.role),
  };
}

async function setSessionCookie(userId: string) {
  const jar = await cookies();
  jar.set(PREVIEW_SESSION_COOKIE, encodeSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

function issueOtp(store: PreviewStore, userId: string): string {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const user = store.users.get(userId)!;
  user.otp = { hash: sha256(code), expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 };
  return code;
}

function findUserByEmail(store: PreviewStore, email: string) {
  for (const u of store.users.values()) if (u.email === email) return u;
  return null;
}

export const previewAuth: AuthService = {
  async getSessionUser() {
    const jar = await cookies();
    const userId = decodeSession(jar.get(PREVIEW_SESSION_COOKIE)?.value);
    if (!userId) return null;
    return toSessionUser(getPreviewStore(), userId);
  },

  async signUp(input): Promise<SignUpResult> {
    const store = getPreviewStore();
    if (!hitRateLimit(store, `signup:${input.email}`, 5, 15 * 60_000)) {
      return { ok: false, error: "rate_limited" };
    }
    const existing = findUserByEmail(store, input.email);
    if (existing) {
      // Enumeration-safe: respond exactly as for a new address. Unverified
      // accounts get a fresh code; verified ones get nothing new.
      if (!existing.emailVerified) {
        return { ok: true, email: input.email, previewCode: issueOtp(store, existing.id) };
      }
      return { ok: true, email: input.email };
    }
    const user = newUserRecord(input.email, input.password);
    store.users.set(user.id, user);
    store.persons.set(user.id, {
      id: user.id,
      authUserId: user.id,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: normalisePhone(input.phone),
      dateOfBirth: null,
      gender: null,
      firstTimerFlag: false,
      firstSeenAt: null,
      profileComplete: false,
      mergedIntoId: null,
      createdAt: new Date().toISOString(),
    });
    return { ok: true, email: input.email, previewCode: issueOtp(store, user.id) };
  },

  async verifyEmailOtp(email, token): Promise<VerifyOtpResult> {
    const store = getPreviewStore();
    if (!hitRateLimit(store, `otp:${email}`, 10, 15 * 60_000)) return { ok: false, error: "rate_limited" };
    const user = findUserByEmail(store, email);
    if (!user || !user.otp) return { ok: false, error: "invalid_or_expired" };
    if (user.otp.expiresAt < Date.now() || user.otp.attempts >= OTP_MAX_ATTEMPTS) {
      user.otp = null;
      return { ok: false, error: "invalid_or_expired" };
    }
    user.otp.attempts++;
    const a = Buffer.from(sha256(token), "hex");
    const b = Buffer.from(user.otp.hash, "hex");
    if (!timingSafeEqual(a, b)) return { ok: false, error: "invalid_or_expired" };
    user.otp = null;
    user.emailVerified = true;
    await setSessionCookie(user.id);
    return { ok: true, user: toSessionUser(store, user.id)! };
  },

  async resendEmailOtp(email) {
    const store = getPreviewStore();
    if (!hitRateLimit(store, `resend:${email}`, 3, 10 * 60_000)) return { ok: false };
    const user = findUserByEmail(store, email);
    // Same response whether or not the address exists.
    if (!user || user.emailVerified) return { ok: true };
    return { ok: true, previewCode: issueOtp(store, user.id) };
  },

  async signIn(email, password): Promise<SignInResult> {
    const store = getPreviewStore();
    if (!hitRateLimit(store, `signin:${email}`, 10, 10 * 60_000)) return { ok: false, error: "rate_limited" };
    const user = findUserByEmail(store, email);
    if (!user) return { ok: false, error: "invalid_credentials" };
    const a = Buffer.from(hashPassword(password, user.salt), "hex");
    const b = Buffer.from(user.passwordHash, "hex");
    if (!timingSafeEqual(a, b)) return { ok: false, error: "invalid_credentials" };
    if (!user.emailVerified) return { ok: false, error: "email_not_verified" };
    await setSessionCookie(user.id);
    return { ok: true, user: toSessionUser(store, user.id)! };
  },

  async signOut() {
    const jar = await cookies();
    jar.delete(PREVIEW_SESSION_COOKIE);
  },
};
