import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getRepository } from "@/lib/data";

export const ANNOUNCEMENTS_TAG = "announcements";

/**
 * Live announcements are public church information (no member data), so they
 * are cached on the server and shared across members. Admin changes call
 * updateTag(ANNOUNCEMENTS_TAG); scheduled publish/expiry is picked up within
 * the one-minute revalidation window.
 */
export async function getLiveAnnouncements(limit = 12) {
  "use cache";
  cacheTag(ANNOUNCEMENTS_TAG);
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  return getRepository().listLiveAnnouncements(new Date(), limit);
}

export async function getLiveAnnouncement(id: string) {
  "use cache";
  cacheTag(ANNOUNCEMENTS_TAG);
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  return getRepository().getLiveAnnouncement(id, new Date());
}
