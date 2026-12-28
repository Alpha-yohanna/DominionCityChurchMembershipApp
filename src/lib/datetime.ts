import { CHURCH_TIMEZONE } from "@/lib/domain/labels";

/**
 * All service times are entered and displayed in church local time
 * (Africa/Lagos, UTC+01:00, no daylight saving) and stored as UTC ISO strings.
 */
const LAGOS_OFFSET = "+01:00";

const dateFmt = new Intl.DateTimeFormat("en-NG", {
  timeZone: CHURCH_TIMEZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const longDateFmt = new Intl.DateTimeFormat("en-NG", {
  timeZone: CHURCH_TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const shortDateFmt = new Intl.DateTimeFormat("en-NG", {
  timeZone: CHURCH_TIMEZONE,
  day: "numeric",
  month: "short",
});
const timeFmt = new Intl.DateTimeFormat("en-NG", {
  timeZone: CHURCH_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: CHURCH_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFmt.format(new Date(iso)) : "—";
}
export function formatLongDate(iso: string): string {
  return longDateFmt.format(new Date(iso));
}
export function formatShortDate(iso: string): string {
  return shortDateFmt.format(new Date(iso));
}
export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso)).toUpperCase();
}
export function formatDateTime(iso: string | null | undefined): string {
  return iso ? `${formatDate(iso)}, ${formatTime(iso)}` : "—";
}
export function formatTimeRange(startIso: string, endIso: string): string {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
}

/** Split an ISO instant into church-local "YYYY-MM-DD" and "HH:MM" (for form inputs). */
export function toLocalParts(iso: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    partsFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Combine church-local date ("YYYY-MM-DD") and time ("HH:MM") into a UTC ISO string. */
export function fromLocalParts(date: string, time: string): string {
  const d = new Date(`${date}T${time}:00${LAGOS_OFFSET}`);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date or time");
  return d.toISOString();
}

/** Church-local weekday (0 = Sunday) of an instant. */
export function localWeekday(iso: string): number {
  const { date } = toLocalParts(iso);
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}

/** Friendly relative label for the member home ("Today", "Tomorrow", or the date). */
export function relativeDayLabel(iso: string, now: Date): string {
  const target = toLocalParts(iso).date;
  const today = toLocalParts(now.toISOString()).date;
  const tomorrow = toLocalParts(addMinutes(now.toISOString(), 24 * 60)).date;
  if (target === today) return "Today";
  if (target === tomorrow) return "Tomorrow";
  return formatDate(iso);
}

export function greetingFor(now: Date): string {
  const hour = Number(toLocalParts(now.toISOString()).time.slice(0, 2));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
