"use server";

import { updateTag } from "next/cache";
import { failure, invalid, type ActionResult } from "@/lib/actions";
import { actorWith } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { UploadedImage } from "@/lib/data/repository";
import { fromLocalParts } from "@/lib/datetime";
import { ANNOUNCEMENT_STATUSES, type AnnouncementStatus } from "@/lib/domain/types";
import { checkImageBytes } from "@/lib/image-validation";
import { announcementFormSchema } from "@/lib/validation/admin";
import { ANNOUNCEMENTS_TAG } from "./queries";

const validId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
};

export async function saveAnnouncementAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const id = str(formData, "id");
  if (id !== undefined && id !== "" && !validId(id)) return { ok: false, error: "Invalid announcement." };

  const parsed = announcementFormSchema.safeParse({
    title: str(formData, "title"),
    description: str(formData, "description"),
    publishMode: str(formData, "publishMode"),
    publishDate: str(formData, "publishDate") || undefined,
    publishTime: str(formData, "publishTime") || undefined,
    expiryDate: str(formData, "expiryDate") || undefined,
    expiryTime: str(formData, "expiryTime") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;

  const now = new Date();
  let publishAt: string | null = null;
  let status: AnnouncementStatus = "draft";
  if (v.publishMode === "now") {
    status = "published";
    publishAt = now.toISOString();
  } else if (v.publishMode === "schedule") {
    status = "published";
    publishAt = fromLocalParts(v.publishDate!, v.publishTime!);
  }
  const expiresAt = v.expiryDate ? fromLocalParts(v.expiryDate, v.expiryTime || "23:59") : null;
  if (expiresAt && Date.parse(expiresAt) <= Date.parse(publishAt ?? now.toISOString())) {
    return { ok: false, error: "The expiry must be after the publish time.", fieldErrors: { expiryDate: "Must be after publishing" } };
  }

  let image: UploadedImage | null | "remove" = null;
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkImageBytes(bytes);
    if (!check.ok) return { ok: false, error: check.error, fieldErrors: { image: check.error } };
    image = { contentType: check.contentType, bytes };
  } else if (str(formData, "removeImage") === "1") {
    image = "remove";
  }

  try {
    const actor = await actorWith("announcements:manage");
    const repo = getRepository();
    const input = { title: v.title, description: v.description, publishAt, expiresAt, status };
    const saved = id
      ? await repo.updateAnnouncement(actor, id, input, image)
      : await repo.createAnnouncement(actor, input, image === "remove" ? null : image);
    updateTag(ANNOUNCEMENTS_TAG);
    const message =
      status === "draft" ? "Saved as draft." : v.publishMode === "schedule" ? "Announcement scheduled." : "Announcement published.";
    return { ok: true, data: { id: saved.id }, message };
  } catch (err) {
    return failure(err);
  }
}

export async function setAnnouncementStatusAction(id: string, status: AnnouncementStatus): Promise<ActionResult> {
  if (!validId(id) || !ANNOUNCEMENT_STATUSES.includes(status)) return { ok: false, error: "Invalid request." };
  try {
    const actor = await actorWith("announcements:manage");
    await getRepository().setAnnouncementStatus(actor, id, status);
    updateTag(ANNOUNCEMENTS_TAG);
    const msg = { published: "Announcement published.", draft: "Announcement unpublished.", archived: "Announcement archived." } as const;
    return { ok: true, message: msg[status] };
  } catch (err) {
    return failure(err);
  }
}
