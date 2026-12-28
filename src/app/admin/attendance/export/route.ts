import { NextResponse, type NextRequest } from "next/server";
import { dateBounds } from "@/features/attendance/filters";
import { can } from "@/lib/auth/permissions";
import { getSessionUser, toActor } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime, toLocalParts } from "@/lib/datetime";
import type { AttendanceEntry } from "@/lib/domain/types";

const BATCH = 500;
const MAX_ROWS = 50_000;

/**
 * Attendance export for one service (?service=) or every service in a date
 * range (?from=&to=). Re-checks the session and the attendance:export
 * capability on every request; responses are never cached.
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || !user.profileComplete || !can(user.roles, "attendance:export")) {
    return NextResponse.json({ error: "Not permitted" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const params = req.nextUrl.searchParams;
  const serviceId = params.get("service") || undefined;
  if (serviceId && !/^[A-Za-z0-9-]{1,64}$/.test(serviceId)) {
    return NextResponse.json({ error: "Invalid service" }, { status: 400 });
  }
  const actor = toActor(user);
  const repo = getRepository();
  const service = serviceId ? await repo.getService(actor, serviceId) : null;
  if (serviceId && !service) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const filters = { serviceId, ...dateBounds(params.get("from"), params.get("to")), search: params.get("q")?.slice(0, 80) };
  const rows: AttendanceEntry[] = [];
  for (let page = 1; ; page++) {
    const { items, total } = await repo.listAttendance(actor, { ...filters, page, pageSize: BATCH });
    if (total > MAX_ROWS) {
      return NextResponse.json({ error: "Too many records for one file. Choose a shorter date range." }, { status: 413 });
    }
    rows.push(...items);
    if (items.length < BATCH) break;
  }

  const csv = toCsv(
    ["Name", "Phone", "Email", "Checked in (WAT)", "Method", "First visit", "Service", "Service date"],
    rows.reverse().map((r) => [
      r.name,
      r.phone ?? "",
      r.email ?? "",
      `${formatDate(r.checkedInAt)} ${formatTime(r.checkedInAt)}`,
      r.method === "qr" ? "QR" : "Manual",
      r.firstVisit ? "Yes" : "No",
      r.serviceTitle,
      toLocalParts(r.serviceStartsAt).date,
    ]),
  );
  const slug = service?.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "service";
  const name = service ? `${toLocalParts(service.startsAt).date}-${slug}` : "all-services";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${name}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
