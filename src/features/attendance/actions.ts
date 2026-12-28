"use server";

import { failure, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { MemberListItem } from "@/lib/domain/types";

const validId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);

export async function searchMembersAction(query: string): Promise<ActionResult<MemberListItem[]>> {
  if (typeof query !== "string" || query.trim().length < 2 || query.length > 80) return { ok: true, data: [] };
  try {
    const actor = await actorWith("members:view");
    return { ok: true, data: await getRepository().searchMembers(actor, query, 8) };
  } catch (err) {
    return failure(err);
  }
}

export async function addManualAttendanceAction(serviceId: string, personId: string): Promise<ActionResult> {
  if (!validId(serviceId) || !validId(personId)) return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("attendance:correct");
    await getRepository().recordManualAttendance(actor, serviceId, personId, "manual");
    return { ok: true, message: "Attendance recorded." };
  } catch (err) {
    return failure(err);
  }
}

export async function removeAttendanceAction(attendanceId: string): Promise<ActionResult> {
  if (!validId(attendanceId)) return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("attendance:correct");
    await getRepository().removeAttendance(actor, attendanceId);
    return { ok: true, message: "Attendance record removed." };
  } catch (err) {
    return failure(err);
  }
}
