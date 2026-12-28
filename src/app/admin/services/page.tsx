import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, CalendarRange, ChevronRight, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { WindowStateBadge } from "@/components/shared/status-badges";
import { ServiceFormDialog } from "@/features/services/service-form-dialog";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatTimeRange } from "@/lib/datetime";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";
import { getCheckInWindowState } from "@/lib/domain/rules";
import type { Service } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Services & QR" };

function ServiceRows({ services, now }: { services: Service[]; now: Date }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
      {services.map((s) => (
        <li key={s.id}>
          <Link
            href={`/admin/services/${s.id}`}
            className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
          >
            <div className="w-14 shrink-0 text-center">
              <p className="text-[0.68rem] font-semibold tracking-wide text-brand uppercase">
                {formatDate(s.startsAt).split(",")[0]}
              </p>
              <p className="tabular font-heading text-xl leading-tight font-semibold text-brand-navy">
                {new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", day: "numeric" }).format(new Date(s.startsAt))}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-brand-navy">{s.title}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(s.startsAt)} · {formatTimeRange(s.startsAt, s.endsAt)}
              </p>
            </div>
            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <Badge variant="neutral">{SERVICE_TYPE_LABELS[s.serviceType]}</Badge>
              {s.scheduleId && (
                <Badge variant="outline">
                  <Repeat aria-hidden /> Recurring
                </Badge>
              )}
            </div>
            <WindowStateBadge state={getCheckInWindowState(s, now)} />
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const RECENT_PAST = 12;

export default async function ServicesPage({ searchParams }: PageProps<"/admin/services">) {
  const user = await requireCapability("services:manage", "/admin/services");
  const now = new Date();
  const showAllPast = (await searchParams).past === "all";
  const all = await getRepository().listServices(toActor(user), { limit: showAllPast ? 1000 : 200 });
  const upcoming = all.filter((s) => Date.parse(s.checkinClosesAt) > now.getTime()).reverse();
  const allPast = all.filter((s) => Date.parse(s.checkinClosesAt) <= now.getTime());
  const past = showAllPast ? allPast : allPast.slice(0, RECENT_PAST);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Services & QR codes"
        description="Create services, control check-in, and generate the QR code members scan at the venue."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/services/schedules">
                <Repeat data-icon="inline-start" aria-hidden />
                Recurring schedules
              </Link>
            </Button>
            <ServiceFormDialog
              trigger={
                <Button>
                  <CalendarPlus data-icon="inline-start" aria-hidden />
                  New service
                </Button>
              }
            />
          </>
        }
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-brand-navy">Upcoming & open</h2>
        {upcoming.length === 0 ? (
          <EmptyState
            icon={CalendarRange}
            title="No upcoming services"
            description="Create a one-off service, or generate the coming weeks from your recurring schedules."
            action={
              <Button asChild variant="outline">
                <Link href="/admin/services/schedules">Go to recurring schedules</Link>
              </Button>
            }
          />
        ) : (
          <ServiceRows services={upcoming} now={now} />
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-brand-navy">{showAllPast ? "All past services" : "Recent services"}</h2>
            {(showAllPast || allPast.length > RECENT_PAST) && (
              <Link href={showAllPast ? "/admin/services" : "/admin/services?past=all"} className="text-xs font-semibold text-brand hover:underline">
                {showAllPast ? "Show fewer" : "Show all past services"}
              </Link>
            )}
          </div>
          <ServiceRows services={past} now={now} />
        </section>
      )}
    </div>
  );
}
