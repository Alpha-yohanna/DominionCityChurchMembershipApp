import { formatDate, formatTime } from "@/lib/datetime";
import { getCheckInWindowState } from "@/lib/domain/rules";
import type { Service } from "@/lib/domain/types";

export function serviceLabel(s: Pick<Service, "title" | "startsAt">): string {
  return `${formatDate(s.startsAt)} · ${formatTime(s.startsAt)} — ${s.title}`;
}

/**
 * Default service for reports: one currently open for check-in (live figures),
 * otherwise the most recent service that has already started.
 */
export function defaultReportService<T extends Pick<Service, "id" | "startsAt" | "status" | "checkinOpensAt" | "checkinClosesAt">>(
  services: T[],
  now: Date,
): T | undefined {
  const live = services.find((s) => getCheckInWindowState(s, now) === "open");
  if (live) return live;
  return [...services]
    .filter((s) => Date.parse(s.startsAt) <= now.getTime())
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
}

/** Services that have accepted, or are accepting, check-ins (incl. ones opened early). */
export function reportableServices<T extends Pick<Service, "status" | "checkinOpensAt" | "checkinClosesAt">>(services: T[], now: Date): T[] {
  return services.filter((s) => s.status !== "cancelled" && getCheckInWindowState(s, now) !== "upcoming");
}
