"use server";

import { cookies } from "next/headers";
import { failure, invalid, type ActionResult } from "@/lib/actions";
import { getSessionUser, toActor } from "@/lib/auth/session";
import { isPreviewMode } from "@/lib/config";
import { getAuthService, getRepository } from "@/lib/data";
import { hashQrToken, isWellFormedQrToken } from "@/lib/qr/token";
import { safeNextPath, withNext } from "@/lib/safe-redirect";
import {
  emailSchema,
  otpSchema,
  profileCompletionSchema,
  profileUpdateSchema,
  registerSchema,
  signInSchema,
} from "@/lib/validation/auth";
import { PREVIEW_OTP_COOKIE } from "./constants";

type Redirect = { redirectTo: string };

/** Preview only: hand the generated OTP to the verify page without putting it in the URL. */
async function stashPreviewCode(code: string | undefined) {
  if (!code || !isPreviewMode()) return;
  (await cookies()).set(PREVIEW_OTP_COOKIE, code, { httpOnly: true, sameSite: "strict", path: "/verify", maxAge: 600 });
}

export async function registerAction(raw: unknown, next?: string): Promise<ActionResult<Redirect>> {
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { firstName, lastName, email, phone, password } = parsed.data;
    const res = await getAuthService().signUp({ firstName, lastName, email, phone, password });
    if (!res.ok) {
      return {
        ok: false,
        error: res.error === "rate_limited" ? "Too many attempts. Please wait a few minutes and try again." : "We couldn't create your account right now. Please try again.",
      };
    }
    await stashPreviewCode(res.previewCode);
    return { ok: true, data: { redirectTo: withNext(`/verify?email=${encodeURIComponent(email)}`, next) } };
  } catch (err) {
    return failure(err);
  }
}

export async function verifyOtpAction(raw: unknown, next?: string): Promise<ActionResult<Redirect>> {
  const parsed = otpSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const res = await getAuthService().verifyEmailOtp(parsed.data.email, parsed.data.token);
    if (!res.ok) {
      if (res.error === "unavailable") {
        return { ok: false, error: "We couldn't check your code right now. Please try again shortly." };
      }
      return {
        ok: false,
        error: res.error === "rate_limited" ? "Too many attempts. Please wait a few minutes." : "That code is incorrect or has expired. Check the code or request a new one.",
        fieldErrors: { token: "Incorrect or expired code" },
      };
    }
    (await cookies()).delete({ name: PREVIEW_OTP_COOKIE, path: "/verify" });
    const target = res.user.profileComplete ? safeNextPath(next) : withNext("/onboarding", next);
    return { ok: true, data: { redirectTo: target } };
  } catch (err) {
    return failure(err);
  }
}

export async function resendOtpAction(email: string): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };
  try {
    const res = await getAuthService().resendEmailOtp(parsed.data);
    if (!res.ok) return { ok: false, error: "Please wait a few minutes before requesting another code." };
    await stashPreviewCode(res.previewCode);
    return { ok: true, message: "If an unverified account uses this email, a new code is on its way. Already verified? Sign in instead." };
  } catch (err) {
    return failure(err);
  }
}

export async function signInAction(raw: unknown, next?: string): Promise<ActionResult<Redirect>> {
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const auth = getAuthService();
    const res = await auth.signIn(parsed.data.email, parsed.data.password);
    if (!res.ok) {
      if (res.error === "email_not_verified") {
        const resent = await auth.resendEmailOtp(parsed.data.email);
        await stashPreviewCode(resent.previewCode);
        return { ok: true, data: { redirectTo: withNext(`/verify?email=${encodeURIComponent(parsed.data.email)}`, next) } };
      }
      const messages = {
        invalid_credentials: "The email or password is incorrect.",
        rate_limited: "Too many sign-in attempts. Please wait a few minutes and try again.",
        unavailable: "Sign-in is temporarily unavailable. Please try again shortly.",
      } as const;
      return { ok: false, error: messages[res.error] };
    }
    if (!res.user.profileComplete) return { ok: true, data: { redirectTo: withNext("/onboarding", next) } };
    return { ok: true, data: { redirectTo: safeNextPath(next) } };
  } catch (err) {
    return failure(err);
  }
}

export async function signOutAction(): Promise<ActionResult<Redirect>> {
  try {
    await getAuthService().signOut();
    return { ok: true, data: { redirectTo: "/sign-in" } };
  } catch (err) {
    return failure(err);
  }
}

const CHECKIN_PATH = /^\/c\/([A-Za-z0-9_-]{43})(?:[?#].*)?$/;

export async function completeProfileAction(raw: unknown, next?: string): Promise<ActionResult<Redirect>> {
  const parsed = profileCompletionSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const user = await getSessionUser();
    if (!user || !user.emailVerified) return { ok: false, error: "Your session has ended. Please sign in again." };
    const v = parsed.data;
    const firstTimer = v.firstTimer === "yes";
    const repo = getRepository();
    const actor = toActor(user);
    await repo.completeProfile(actor, {
      firstName: v.firstName,
      lastName: v.lastName,
      phone: v.phone,
      dateOfBirth: v.dateOfBirth,
      gender: v.gender,
      firstTimer,
      firstTimerDetails: firstTimer
        ? {
            referralSource: v.referralSource!,
            referralSourceOther: v.referralSource === "other" ? (v.referralSourceOther ?? null) : null,
            preferredContactPeriod: v.preferredContactPeriod!,
          }
        : null,
    });

    // Guest arrived by scanning a service QR: record attendance for that same
    // service now (explicit POST, user intent is clear), then return them to it.
    const target = safeNextPath(next);
    const match = CHECKIN_PATH.exec(target);
    if (match && isWellFormedQrToken(match[1])) {
      await repo.checkIn(actor, hashQrToken(match[1]), new Date());
      return { ok: true, data: { redirectTo: `/c/${match[1]}?welcome=1` } };
    }
    return { ok: true, data: { redirectTo: target } };
  } catch (err) {
    return failure(err);
  }
}

export async function updateProfileAction(raw: unknown): Promise<ActionResult> {
  const parsed = profileUpdateSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const user = await getSessionUser();
    if (!user) return { ok: false, error: "Your session has ended. Please sign in again." };
    await getRepository().updateOwnProfile(toActor(user), parsed.data);
    return { ok: true, message: "Your details have been updated." };
  } catch (err) {
    return failure(err);
  }
}
