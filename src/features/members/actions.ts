"use server";

import { failure, invalid, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { normalisePhone } from "@/lib/phone";
import { memberEditSchema, mergeProfilesSchema } from "@/lib/validation/admin";

export async function updateMemberAction(memberId: string, raw: unknown): Promise<ActionResult> {
  if (typeof memberId !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(memberId)) return { ok: false, error: "Invalid request." };
  const parsed = memberEditSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const { firstName, lastName, phone, dateOfBirth, gender } = parsed.data;
  try {
    // Same capability the database function checks.
    const actor = await actorWith("members:merge");
    await getRepository().updateMember(actor, memberId, {
      firstName,
      lastName,
      phone: normalisePhone(phone),
      dateOfBirth: dateOfBirth || null,
      gender: gender || null,
    });
    return { ok: true, message: "Member details updated." };
  } catch (err) {
    return failure(err);
  }
}

/** Merges are always explicit admin decisions — never automatic. */
export async function mergeProfilesAction(keepId: string, removeId: string): Promise<ActionResult> {
  const parsed = mergeProfilesSchema.safeParse({ keepId, removeId });
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("members:merge");
    await getRepository().mergeProfiles(actor, parsed.data.keepId, parsed.data.removeId);
    return { ok: true, message: "Records merged. Attendance history has been combined." };
  } catch (err) {
    return failure(err);
  }
}
