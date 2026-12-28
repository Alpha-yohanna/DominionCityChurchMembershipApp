"use server";

import { getSessionUser, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { CheckInResult } from "@/lib/domain/types";
import { hashQrToken, isWellFormedQrToken } from "@/lib/qr/token";

export type CheckInActionResult =
  | CheckInResult
  | { outcome: "auth_required" }
  | { outcome: "error" };

/**
 * Records attendance for the signed-in member. Safe to retry: the data layer
 * enforces one record per (person, service) and reports "already_checked_in"
 * with the original time on repeats.
 */
export async function checkInAction(token: string): Promise<CheckInActionResult> {
  if (typeof token !== "string" || !isWellFormedQrToken(token)) return { outcome: "invalid_token" };
  try {
    const user = await getSessionUser();
    if (!user || !user.emailVerified) return { outcome: "auth_required" };
    if (!user.profileComplete) return { outcome: "profile_incomplete" };
    return await getRepository().checkIn(toActor(user), hashQrToken(token), new Date());
  } catch (err) {
    console.error("[checkin] failed:", err);
    return { outcome: "error" };
  }
}
