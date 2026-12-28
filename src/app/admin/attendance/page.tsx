import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, Download, QrCode, Sparkles, Trash2, TrendingUp, Users, UserPen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateRangeFilter } from "@/components/admin/date-range-filter";
import { Pagination, parsePage } from "@/components/admin/pagination";
import { SearchBox } from "@/components/admin/search-box";
import { ServicePicker } from "@/components/admin/service-picker";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { removeAttendanceAction } from "@/features/attendance/actions";
import { AddAttendeeDialog } from "@/features/attendance/add-attendee-dialog";
import { dateBounds } from "@/features/attendance/filters";
import { defaultReportService, reportableServices, serviceLabel } from "@/features/services/format";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime } from "@/lib/datetime";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Attendance" };

const ALL = "all";
const PAGE_SIZE = 50;

export default async function AttendanceAdminPage({ searchParams }: PageProps<"/admin/attendance">) {
  const user = await requireCapability("attendance:view", "/admin/attendance");
  const actor = toActor(user);
  const repo = getRepository();
  const sp = await searchParams;
  const now = new Date();
  const str = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);

  const services = reportableServices(await repo.listServices(actor, { limit: 200 }), now);
  const bounds = dateBounds(str("from"), str("to"));
  const hasDates = Boolean(bounds.from || bounds.before);
  const requested = str("service");
  // Opens on the current service, which is what the team needs at the door.
  // Choosing dates widens the list to every service in that range.
  const selected =
    requested === ALL || (!requested && hasDates)
      ? undefined
      : ((requested ? services.find((s) => s.id === requested) : undefined) ?? defaultReportService(services, now));
  const q = str("q")?.slice(0, 80);
  const page = parsePage(sp.page);

  const filters = { serviceId: selected?.id, ...bounds };
  const [list, stats, summary] = await Promise.all([
    repo.listAttendance(actor, { ...filters, search: q, page, pageSize: PAGE_SIZE }),
    repo.getAttendanceStats(actor, filters),
    selected && can(user.roles, "reports:view") ? repo.getServiceSummary(actor, selected.id) : null,
  ]);
  const canCorrect = can(user.roles, "attendance:correct");
  const canExport = can(user.roles, "attendance:export");

  const exportParams = new URLSearchParams();
  if (selected) exportParams.set("service", selected.id);
  for (const k of ["from", "to", "q"]) if (str(k)) exportParams.set(k, str(k)!);

  const filtered = Boolean(q || hasDates);
  const percentQr = stats.total > 0 ? `${Math.round((stats.qr / stats.total) * 100)}% of check-ins` : "No check-ins yet";
  const servicesInRange = services.filter(
    (s) =>
      Date.parse(s.startsAt) <= now.getTime() &&
      (!bounds.from || s.startsAt >= bounds.from) &&
      (!bounds.before || s.startsAt < bounds.before),
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description={
          selected
            ? `Everyone recorded for ${selected.title}, ${formatDate(selected.startsAt)}. Each person is counted once per service.`
            : "Check-ins across all services, newest first. Each person is counted once per service."
        }
        actions={
          <>
            {canCorrect && selected && <AddAttendeeDialog serviceId={selected.id} />}
            {canExport && stats.total > 0 && (
              <Button asChild variant="outline">
                <a href={`/admin/attendance/export?${exportParams}`} download>
                  <Download data-icon="inline-start" aria-hidden />
                  Export CSV
                </a>
              </Button>
            )}
          </>
        }
      />

      <section aria-label="Attendance figures" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Checked in" value={stats.total} icon={Users} tone="brand" hint={selected ? "At this service" : "In the services shown"} />
        <StatCard label="By QR code" value={stats.qr} icon={QrCode} hint={percentQr} />
        <StatCard label="Added by an admin" value={stats.manual} icon={UserPen} hint="Recorded manually" />
        {selected ? (
          <StatCard
            label="First-time attendees"
            value={summary?.firstTimers ?? "—"}
            icon={Sparkles}
            tone="warning"
            hint="First recorded visit was this service"
          />
        ) : (
          <StatCard
            label="Average per service"
            value={servicesInRange > 0 && services.length < 200 ? Math.round(stats.total / servicesInRange) : "—"}
            icon={TrendingUp}
            tone="success"
            hint={`${servicesInRange} service${servicesInRange === 1 ? "" : "s"} held`}
          />
        )}
      </section>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <ServicePicker
            value={selected?.id ?? ALL}
            options={[{ id: ALL, label: "All services" }, ...services.map((s) => ({ id: s.id, label: serviceLabel(s) }))]}
          />
          <DateRangeFilter />
          {filtered && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/attendance">Clear filters</Link>
            </Button>
          )}
        </div>
        <SearchBox placeholder="Search name, phone or email" />
      </div>

      {list.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={filtered ? "No matching attendance" : "No attendance recorded yet"}
          description={
            filtered
              ? "Try different dates, another service, or a different name."
              : services.length === 0
                ? "Create a service and display its QR code. Check-ins appear here as people scan."
                : "Check-ins appear here as people scan the QR code. You can also add someone manually."
          }
          action={
            !filtered && services.length === 0 && can(user.roles, "services:manage") ? (
              <Button asChild>
                <Link href="/admin/services">
                  <CalendarPlus data-icon="inline-start" aria-hidden />
                  Set up a service
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <p className="border-b px-4 py-3 text-sm text-muted-foreground">
            <strong className="tabular font-semibold text-brand-navy">{list.total}</strong> {q ? "matching " : ""}
            record{list.total === 1 ? "" : "s"}
          </p>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Name</TableHead>
                  {!selected && <TableHead>Service</TableHead>}
                  <TableHead className="hidden sm:table-cell">Phone</TableHead>
                  <TableHead className="hidden lg:table-cell">Email</TableHead>
                  <TableHead>Checked in</TableHead>
                  <TableHead className="hidden sm:table-cell">Method</TableHead>
                  {canCorrect && <TableHead className="pr-4 text-right">Correct</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((r) => (
                  <TableRow key={r.attendanceId}>
                    <TableCell className="pl-4">
                      <Link href={`/admin/members/${r.personId}`} className="font-medium text-brand-navy hover:text-brand hover:underline">
                        {r.name}
                      </Link>
                      {r.firstVisit && (
                        <Badge variant="warning" className="ml-2">
                          First visit
                        </Badge>
                      )}
                    </TableCell>
                    {!selected && (
                      <TableCell>
                        <span className="block max-w-56 truncate">{r.serviceTitle}</span>
                        <span className="text-xs text-muted-foreground">{formatDate(r.serviceStartsAt)}</span>
                      </TableCell>
                    )}
                    <TableCell className="tabular hidden whitespace-nowrap sm:table-cell">{formatPhone(r.phone)}</TableCell>
                    <TableCell className="hidden max-w-56 truncate lg:table-cell">{r.email ?? "—"}</TableCell>
                    <TableCell className="tabular whitespace-nowrap">
                      {formatTime(r.checkedInAt)}
                      <span className="block text-xs text-muted-foreground">{formatDate(r.checkedInAt)}</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={r.method === "qr" ? "info" : "neutral"}>{r.method === "qr" ? "QR" : "Manual"}</Badge>
                    </TableCell>
                    {canCorrect && (
                      <TableCell className="pr-4 text-right">
                        <ActionButton
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove ${r.name}'s attendance`}
                          action={removeAttendanceAction.bind(null, r.attendanceId)}
                          confirm={{
                            title: "Remove this attendance record?",
                            description: `${r.name} will no longer be counted for ${r.serviceTitle}. Use this only to correct a mistake — the change is logged.`,
                            confirmLabel: "Remove",
                            destructive: true,
                          }}
                        >
                          <Trash2 aria-hidden />
                        </ActionButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination basePath="/admin/attendance" params={sp} page={page} pageSize={PAGE_SIZE} total={list.total} />
        </section>
      )}
    </div>
  );
}
