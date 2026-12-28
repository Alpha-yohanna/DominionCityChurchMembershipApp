"use server";

import { failure, invalid, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { fromLocalParts } from "@/lib/datetime";
import { SERVICE_STATUSES, type ServiceStatus } from "@/lib/domain/types";
import { generateServicesSchema, scheduleFormSchema, serviceFormSchema } from "@/lib/validation/admin";

const validId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);

function toServiceInput(v: ReturnType<typeof serviceFormSchema.parse>) {
  return {
    title: v.title,
    serviceType: v.serviceType,
    startsAt: fromLocalParts(v.date, v.startTime),
    endsAt: fromLocalParts(v.date, v.endTime),
    checkinOpensAt: fromLocalParts(v.date, v.checkinOpensTime),
    checkinClosesAt: fromLocalParts(v.date, v.checkinClosesTime),
  };
}

export async function createServiceAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = serviceFormSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("services:manage");
    const svc = await getRepository().createService(actor, toServiceInput(parsed.data));
    return { ok: true, data: { id: svc.id }, message: "Service created." };
  } catch (err) {
    return failure(err);
  }
}

export async function updateServiceAction(id: string, raw: unknown): Promise<ActionResult<{ id: string }>> {
  if (!validId(id)) return { ok: false, error: "Invalid service." };
  const parsed = serviceFormSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("services:manage");
    await getRepository().updateService(actor, id, toServiceInput(parsed.data));
    return { ok: true, data: { id }, message: "Service updated." };
  } catch (err) {
    return failure(err);
  }
}

const STATUS_MESSAGES: Record<ServiceStatus, string> = {
  open: "Check-in is now open.",
  closed: "Check-in closed.",
  scheduled: "Check-in will follow the scheduled window.",
  cancelled: "Service cancelled.",
};

export async function setServiceStatusAction(id: string, status: ServiceStatus): Promise<ActionResult> {
  if (!validId(id) || !SERVICE_STATUSES.includes(status)) return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("services:manage");
    await getRepository().setServiceStatus(actor, id, status);
    return { ok: true, message: STATUS_MESSAGES[status] };
  } catch (err) {
    return failure(err);
  }
}

export async function issueQrAction(serviceId: string): Promise<ActionResult> {
  if (!validId(serviceId)) return { ok: false, error: "Invalid service." };
  try {
    const actor = await actorWith("services:manage");
    await getRepository().issueQrToken(actor, serviceId);
    return { ok: true, message: "New QR code generated. Any previous code no longer works." };
  } catch (err) {
    return failure(err);
  }
}

export async function revokeQrAction(serviceId: string): Promise<ActionResult> {
  if (!validId(serviceId)) return { ok: false, error: "Invalid service." };
  try {
    const actor = await actorWith("services:manage");
    await getRepository().revokeQrToken(actor, serviceId);
    return { ok: true, message: "QR code revoked. It can no longer be used to check in." };
  } catch (err) {
    return failure(err);
  }
}

export async function createScheduleAction(raw: unknown): Promise<ActionResult> {
  const parsed = scheduleFormSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const actor = await actorWith("services:manage");
    await getRepository().createSchedule(actor, parsed.data);
    return { ok: true, message: "Recurring schedule added." };
  } catch (err) {
    return failure(err);
  }
}

export async function setScheduleActiveAction(id: string, active: boolean): Promise<ActionResult> {
  if (!validId(id) || typeof active !== "boolean") return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("services:manage");
    await getRepository().setScheduleActive(actor, id, active);
    return { ok: true, message: active ? "Schedule resumed." : "Schedule paused." };
  } catch (err) {
    return failure(err);
  }
}

export async function generateServicesAction(weeks: number): Promise<ActionResult> {
  const parsed = generateServicesSchema.safeParse({ weeks });
  if (!parsed.success) return { ok: false, error: "Choose between 1 and 12 weeks." };
  try {
    const actor = await actorWith("services:manage");
    const { created } = await getRepository().generateServicesFromSchedules(actor, parsed.data.weeks, new Date());
    return {
      ok: true,
      message: created === 0 ? "All upcoming services already exist." : `Created ${created} upcoming service${created === 1 ? "" : "s"}.`,
    };
  } catch (err) {
    return failure(err);
  }
}
