import type {
  Announcement,
  AnnouncementVisibility,
  CheckInWindowState,
  FollowUpOutcome,
  FollowUpStatus,
  Service,
} from "./types";

/**
 * Effective check-in state of a service at `now`.
 * - cancelled / closed are terminal and always win.
 * - "open" (manual) allows check-in before the window opens, until it closes.
 * - "scheduled" follows the configured window.
 */
export function getCheckInWindowState(
  service: Pick<Service, "status" | "checkinOpensAt" | "checkinClosesAt">,
  now: Date,
): CheckInWindowState {
  if (service.status === "cancelled") return "cancelled";
  if (service.status === "closed") return "closed";
  const t = now.getTime();
  const opens = Date.parse(service.checkinOpensAt);
  const closes = Date.parse(service.checkinClosesAt);
  if (t >= closes) return "closed";
  if (service.status === "open") return "open";
  if (t < opens) return "upcoming";
  return "open";
}

export function getAnnouncementVisibility(
  a: Pick<Announcement, "status" | "publishAt" | "expiresAt">,
  now: Date,
): AnnouncementVisibility {
  if (a.status === "archived") return "archived";
  if (a.status === "draft") return "draft";
  const t = now.getTime();
  if (a.expiresAt && Date.parse(a.expiresAt) <= t) return "expired";
  if (a.publishAt && Date.parse(a.publishAt) > t) return "scheduled";
  return "live";
}

/** Members may only see announcements that are live right now. */
export function isAnnouncementLive(
  a: Pick<Announcement, "status" | "publishAt" | "expiresAt">,
  now: Date,
): boolean {
  return getAnnouncementVisibility(a, now) === "live";
}

const TERMINAL_STATUSES: FollowUpStatus[] = ["completed", "no_further_contact"];

export function isFollowUpOpen(status: FollowUpStatus): boolean {
  return !TERMINAL_STATUSES.includes(status);
}

/**
 * Status a case moves to after an activity is recorded.
 * Explicit completion is a separate action; recording an outcome never
 * silently closes a case except when the person asked for no further contact.
 */
export function nextStatusAfterActivity(
  current: FollowUpStatus,
  outcome: FollowUpOutcome,
): FollowUpStatus {
  if (!isFollowUpOpen(current)) return current;
  switch (outcome) {
    case "no_further_contact_requested":
      return "no_further_contact";
    case "reached":
      return "contacted";
    case "no_answer":
    case "call_back_requested":
    case "wrong_number":
      return current === "contacted" ? "contacted" : "contact_attempted";
    case "note_only":
      return current;
  }
}

export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}

export function initials(p: { firstName: string; lastName: string }): string {
  return `${p.firstName.charAt(0)}${p.lastName.charAt(0)}`.toUpperCase();
}
