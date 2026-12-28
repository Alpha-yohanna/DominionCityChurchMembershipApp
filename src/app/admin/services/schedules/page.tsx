import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Pause, Play, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { setScheduleActiveAction } from "@/features/services/actions";
import { GenerateServicesForm, NewScheduleDialog } from "@/features/services/schedule-forms";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { SERVICE_TYPE_LABELS, WEEKDAY_LABELS } from "@/lib/domain/labels";

export const metadata: Metadata = { title: "Recurring schedules" };

function to12h(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export default async function SchedulesPage() {
  const user = await requireCapability("services:manage", "/admin/services/schedules");
  const schedules = await getRepository().listSchedules(toActor(user));

  return (
    <div className="space-y-6">
      <Link href="/admin/services" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All services
      </Link>
      <PageHeader
        title="Recurring schedules"
        description="Weekly patterns for regular services. Generating is safe to repeat — existing services are never duplicated."
        actions={<NewScheduleDialog />}
      />

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-brand-navy">Generate upcoming services</h2>
          <p className="mt-1 text-sm text-muted-foreground">Creates services from every active schedule. Edit any single date afterwards.</p>
        </div>
        <GenerateServicesForm />
      </section>

      {schedules.length === 0 ? (
        <EmptyState icon={Repeat} title="No recurring schedules" description="Add your Sunday and midweek services to generate them automatically." />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
          {schedules.map((s) => (
            <li key={s.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-brand-navy">
                  {s.title}
                  {!s.active && <Badge variant="neutral">Paused</Badge>}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Every {WEEKDAY_LABELS[s.weekday]} at {to12h(s.startTime)} · {s.durationMinutes} min · {SERVICE_TYPE_LABELS[s.serviceType]}
                </p>
                <p className="text-xs text-muted-foreground">
                  Check-in opens {s.checkinOpensMinutesBefore} min before, closes {s.checkinClosesMinutesAfter} min after start
                </p>
              </div>
              <ActionButton variant="outline" size="sm" action={setScheduleActiveAction.bind(null, s.id, !s.active)}>
                {s.active ? <Pause aria-hidden /> : <Play aria-hidden />}
                {s.active ? "Pause" : "Resume"}
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
