"use server";

import { failure, invalid, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { FollowUpActivity } from "@/lib/domain/types";
import { assignFollowUpSchema, followUpActivitySchema } from "@/lib/validation/admin";

const id = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);

export async function assignFollowUpAction(caseId: string, assigneeId: string): Promise<ActionResult> {
  const parsed = assignFollowUpSchema.safeParse({ caseId, assigneeId });
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("followup:manage");
    await getRepository().assignFollowUp(actor, parsed.data.caseId, parsed.data.assigneeId);
    return { ok: true, message: "Follow-up assigned." };
  } catch (err) {
    return failure(err);
  }
}

export async function recordActivityAction(raw: unknown): Promise<ActionResult> {
  const parsed = followUpActivitySchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("followup:work");
    await getRepository().recordFollowUpActivity(actor, parsed.data);
    return { ok: true, message: "Follow-up recorded." };
  } catch (err) {
    return failure(err);
  }
}

export async function completeFollowUpAction(caseId: string): Promise<ActionResult> {
  if (!id(caseId)) return { ok: false, error: "Invalid case." };
  try {
    const actor = await actorWith("followup:work");
    await getRepository().completeFollowUp(actor, caseId);
    return { ok: true, message: "Marked as completed." };
  } catch (err) {
    return failure(err);
  }
}

export async function getActivitiesAction(caseId: string): Promise<ActionResult<FollowUpActivity[]>> {
  if (!id(caseId)) return { ok: false, error: "Invalid case." };
  try {
    const actor = await actorWith("followup:work");
    return { ok: true, data: await getRepository().getFollowUpActivities(actor, caseId) };
  } catch (err) {
    return failure(err);
  }
}

export async function openNotPresentCasesAction(serviceId: string, comparisonServiceId: string): Promise<ActionResult> {
  if (!id(serviceId) || !id(comparisonServiceId)) return { ok: false, error: "Invalid service." };
  try {
    const actor = await actorWith("followup:manage");
    const { created } = await getRepository().openNotPresentCases(actor, serviceId, comparisonServiceId);
    return {
      ok: true,
      message: created === 0 ? "Everyone not present already has a follow-up case." : `Opened ${created} follow-up case${created === 1 ? "" : "s"}.`,
    };
  } catch (err) {
    return failure(err);
  }
}
