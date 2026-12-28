"use server";

import { failure, invalid, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { assignRoleSchema, changeRoleSchema } from "@/lib/validation/admin";

/**
 * Role changes happen only here, server-side, by a super administrator.
 * Role values from the client are validated against the fixed enum; users can
 * never grant themselves privileges through profile or sign-up data.
 */
export async function assignRoleAction(raw: unknown): Promise<ActionResult> {
  const parsed = assignRoleSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("roles:manage");
    await getRepository().assignRole(actor, parsed.data.email, parsed.data.role);
    return { ok: true, message: `${ROLE_LABELS[parsed.data.role]} role assigned.` };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Swaps one role for another. The new role is granted before the old one is
 * removed, so a failure part-way never locks the person out.
 */
export async function changeRoleAction(raw: unknown): Promise<ActionResult> {
  const parsed = changeRoleSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { assignmentId, role } = parsed.data;
  try {
    const actor = await actorWith("roles:manage");
    const repo = getRepository();
    const current = (await repo.listRoleAssignments(actor)).find((a) => a.id === assignmentId);
    if (!current?.userEmail) return { ok: false, error: "That role assignment no longer exists. Refresh and try again." };
    if (current.role === "super_admin" && current.userId === actor.id) {
      return { ok: false, error: "You cannot change your own super administrator role." };
    }
    await repo.assignRole(actor, current.userEmail, role);
    const removed = await repo.revokeRole(actor, assignmentId).then(() => null, failure);
    if (removed && !removed.ok) {
      return {
        ok: false,
        error: `${ROLE_LABELS[role]} was added, but ${ROLE_LABELS[current.role]} could not be removed: ${removed.error} Remove it from the list.`,
      };
    }
    return { ok: true, message: `Role changed to ${ROLE_LABELS[role]}.` };
  } catch (err) {
    return failure(err);
  }
}

export async function revokeRoleAction(assignmentId: string): Promise<ActionResult> {
  if (typeof assignmentId !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(assignmentId)) return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("roles:manage");
    await getRepository().revokeRole(actor, assignmentId);
    return { ok: true, message: "Role removed." };
  } catch (err) {
    return failure(err);
  }
}
