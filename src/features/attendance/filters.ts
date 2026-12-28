import type { AttendanceFilters } from "@/lib/data/repository";
import { addMinutes, fromLocalParts } from "@/lib/datetime";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function localMidnight(date: string | null | undefined): string | undefined {
  if (!date || !DATE.test(date)) return undefined;
  try {
    return fromLocalParts(date, "00:00");
  } catch {
    return undefined;
  }
}

/** Turns church-local dates from the address bar into bounds on the service start time ("to" is inclusive). */
export function dateBounds(from: string | null | undefined, to: string | null | undefined): Pick<AttendanceFilters, "from" | "before"> {
  const end = localMidnight(to);
  return { from: localMidnight(from), before: end && addMinutes(end, 24 * 60) };
}
