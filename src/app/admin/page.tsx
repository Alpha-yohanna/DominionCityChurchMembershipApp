import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  CalendarRange,
  HeartHandshake,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AttendanceTrendChart } from "@/components/admin/attendance-trend-chart";
import { ServicePicker } from "@/components/admin/service-picker";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { openNotPresentCasesAction } from "@/features/follow-up/actions";
import { defaultReportService, reportableServices, serviceLabel } from "@/features/services/format";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { NEW_MEMBER_DAYS } from "@/lib/data/repository";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";
import type { ServiceSummary } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Overview" };

const RECENT = 6;

function Metric({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="bg-card p-4 last:col-span-2 lg:last:col-span-1">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="tabular mt-1 font-heading text-2xl font-semibold text-brand-navy">{value}</dd>
      <dd className="mt-1 text-xs text-muted-foreground">{hint}</dd>
    </div>
  );
}

function ServiceMetrics({ summary }: { summary: ServiceSummary }) {
  const comp = summary.comparisonService;
  const cameBack = summary.comparisonAttendees - summary.notPresentFromComparison;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-5">
      <Metric label="Attendees" value={summary.uniqueAttendees} hint="One check-in per person" />
      <Metric label="First-time" value={summary.firstTimers} hint="First recorded visit" />
      <Metric label="Returning" value={summary.returningAttendees} hint="Attended before" />
      <Metric
        label="Not present"
        value={comp ? summary.notPresentFromComparison : "—"}
        hint={comp ? `Attended ${formatDate(comp.startsAt)}` : "No earlier service"}
      />
      <Metric
        label="Return rate"
        value={summary.returnRate === null ? "—" : `${Math.round(summary.returnRate * 100)}%`}
        hint={summary.returnRate === null ? "Needs an earlier service" : `${cameBack} of ${summary.comparisonAttendees} came back`}
      />
    </dl>
  );
}

export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  const user = await requireCapability("reports:view", "/admin");
  const actor = toActor(user);
  const repo = getRepository();
  const sp = await searchParams;
  const now = new Date();
  const canSeeMembers = can(user.roles, "members:view");
  const canSeeAttendance = can(user.roles, "attendance:view");
  const canManageFollowUp = can(user.roles, "followup:manage");
  const canManageServices = can(user.roles, "services:manage");

  const services = reportableServices(await repo.listServices(actor, { limit: 80 }), now);
  const latest = defaultReportService(services, now);
  const selected = (typeof sp.service === "string" && services.find((s) => s.id === sp.service)) || latest;

  const [totals, followUp, summary, latestSummary, trend, recentAttendance, recentMembers] = await Promise.all([
    repo.getDashboardTotals(actor, now),
    canManageFollowUp ? repo.getFollowUpCounts(actor) : null,
    selected ? repo.getServiceSummary(actor, selected.id) : null,
    latest && latest.id !== selected?.id ? repo.getServiceSummary(actor, latest.id) : null,
    selected ? repo.getAttendanceTrend(actor, 8, selected.serviceType) : [],
    canSeeAttendance ? repo.listAttendance(actor, { page: 1, pageSize: RECENT }) : null,
    canSeeMembers ? repo.listMembers(actor, { sort: "newest", page: 1, pageSize: RECENT }, now) : null,
  ]);
  const latestFigures = latestSummary ?? summary;
  const comp = summary?.comparisonService;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Membership, attendance and follow-up at Dominion City Ado Road."
        actions={
          canManageServices && (
            <Button asChild>
              <Link href="/admin/services">
                <CalendarPlus data-icon="inline-start" aria-hidden />
                Manage services
              </Link>
            </Button>
          )
        }
      />

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        {totals.registeredMembers !== null && (
          <StatCard label="Registered members" value={totals.registeredMembers} icon={UsersRound} tone="brand" hint="With a verified account" href="/admin/members" />
        )}
        {totals.newMembers !== null && (
          <StatCard
            label="New members"
            value={totals.newMembers}
            icon={UserPlus}
            tone="success"
            hint={`Joined in the last ${NEW_MEMBER_DAYS} days`}
            href="/admin/members?category=new"
          />
        )}
        {totals.totalAttendance !== null && (
          <StatCard label="Total attendance" value={totals.totalAttendance} icon={CalendarCheck} hint="All check-ins to date" href="/admin/attendance?service=all" />
        )}
        <StatCard
          label="Latest service attendance"
          value={latestFigures ? latestFigures.uniqueAttendees : "—"}
          icon={Users}
          tone="brand"
          hint={latest ? `${latest.title}, ${formatDate(latest.startsAt)}` : "No service has taken place yet"}
          href={latest && canSeeAttendance ? `/admin/attendance?service=${latest.id}` : undefined}
        />
        <StatCard
          label="Active services"
          value={totals.activeServices}
          icon={CalendarRange}
          hint={totals.openForCheckIn > 0 ? `${totals.openForCheckIn} open for check-in now` : "Upcoming or open for check-in"}
          href={canManageServices ? "/admin/services" : undefined}
        />
        {followUp ? (
          <StatCard
            label="Follow-up records"
            value={followUp.total}
            icon={HeartHandshake}
            tone="warning"
            hint={`${followUp.open} open · ${followUp.unassigned} unassigned`}
            href="/admin/follow-up"
          />
        ) : (
          latestFigures && (
            <StatCard label="Follow-up pending" value={latestFigures.followUpPending} icon={HeartHandshake} hint="Open cases not yet assigned" />
          )
        )}
      </section>

      {selected && summary ? (
        <section aria-labelledby="service-report" className="space-y-5 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 id="service-report" className="font-semibold text-brand-navy">
                Service report: {selected.title}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDate(selected.startsAt)} · {SERVICE_TYPE_LABELS[selected.serviceType]}
                {comp && ` · compared with ${formatDate(comp.startsAt)}`}
              </p>
            </div>
            <ServicePicker value={selected.id} options={services.map((s) => ({ id: s.id, label: serviceLabel(s) }))} />
          </div>
          <ServiceMetrics summary={summary} />

          {canManageFollowUp && (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/follow-up?context=first_visit&service=${selected.id}`}>
                  First-time attendees ({summary.firstTimers}) <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/follow-up?context=not_present&service=${selected.id}`}>
                  Not-present cases <ArrowRight aria-hidden />
                </Link>
              </Button>
              {comp && summary.notPresentFromComparison > 0 && (
                <ActionButton
                  size="sm"
                  action={openNotPresentCasesAction.bind(null, selected.id, comp.id)}
                  confirm={{
                    title: "Open follow-up cases?",
                    description: `This creates a follow-up case for each of the ${summary.notPresentFromComparison} people who attended ${formatDate(comp.startsAt)} but have not checked in to this service. People who already have a case are skipped.`,
                    confirmLabel: "Open cases",
                  }}
                >
                  Open follow-up for {summary.notPresentFromComparison} not present
                </ActionButton>
              )}
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-brand-navy">Attendance trend</h3>
            {trend.some((p) => p.attendees > 0) ? (
              <>
                <p className="mb-3 text-xs text-muted-foreground">
                  {SERVICE_TYPE_LABELS[selected.serviceType]}, most recent {trend.length}
                </p>
                <div className="mx-auto max-w-4xl">
                  <AttendanceTrendChart points={trend} />
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">A chart appears here once people have checked in to a service.</p>
            )}
          </div>
          <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
            These figures describe attendance only. They are not a measure of anyone&apos;s faith or commitment — use them to reach
            out with care.
          </p>
        </section>
      ) : (
        <EmptyState
          icon={CalendarRange}
          title="No service has taken place yet"
          description="Attendance reports and the trend chart appear here after your first service opens for check-in."
          action={
            canManageServices && (
              <Button asChild>
                <Link href="/admin/services">
                  <CalendarPlus data-icon="inline-start" aria-hidden />
                  {totals.activeServices > 0 ? "View upcoming services" : "Create your first service"}
                </Link>
              </Button>
            )
          }
        />
      )}

      {(recentAttendance || recentMembers) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {recentAttendance && (
            <RecentList title="Recent attendance" href="/admin/attendance?service=all" empty="Check-ins appear here as people scan the QR code.">
              {recentAttendance.items.map((a) => (
                <RecentRow
                  key={a.attendanceId}
                  href={`/admin/members/${a.personId}`}
                  name={a.name}
                  detail={a.serviceTitle}
                  when={formatDateTime(a.checkedInAt)}
                  badge={a.firstVisit ? <Badge variant="warning">First visit</Badge> : null}
                />
              ))}
            </RecentList>
          )}
          {recentMembers && (
            <RecentList title="Recent registrations" href="/admin/members?sort=newest" empty="People appear here once they register and verify their email.">
              {recentMembers.items.map((m) => (
                <RecentRow
                  key={m.id}
                  href={`/admin/members/${m.id}`}
                  name={m.name}
                  detail={m.email ?? "No email"}
                  when={formatDateTime(m.createdAt)}
                />
              ))}
            </RecentList>
          )}
        </div>
      )}
    </div>
  );
}

function RecentList({ title, href, empty, children }: { title: string; href: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-sm font-semibold text-brand-navy">{title}</h2>
        <Link href={href} className="text-xs font-semibold text-brand hover:underline">
          View all
        </Link>
      </div>
      {children.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">{children}</ul>
      )}
    </section>
  );
}

function RecentRow({ href, name, detail, when, badge }: { href: string; name: string; detail: string; when: string; badge?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-sm font-medium text-brand-navy">
            <span className="truncate">{name}</span>
            {badge && <span className="hidden sm:inline-flex">{badge}</span>}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        <span className="tabular shrink-0 text-right text-xs text-muted-foreground">{when}</span>
      </Link>
    </li>
  );
}
