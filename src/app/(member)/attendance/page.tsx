import type { Metadata } from "next";
import { CalendarCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { requireMember, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime } from "@/lib/datetime";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";

export const metadata: Metadata = { title: "My attendance" };

export default async function AttendancePage() {
  const user = await requireMember("/attendance");
  const records = await getRepository().listOwnAttendance(toActor(user), 52);

  return (
    <div className="space-y-6">
      <PageHeader title="My attendance" description="Services you've checked in to. Only you and authorised church staff can see this." />
      {records.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No check-ins yet"
          description="When you scan the QR code at a service, your attendance will appear here."
        />
      ) : (
        <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <p className="border-b px-4 py-3 text-sm text-muted-foreground">
            <strong className="tabular font-semibold text-brand-navy">{records.length}</strong> service{records.length === 1 ? "" : "s"}{" "}
            recorded {records.length === 52 ? "(showing the most recent 52)" : ""}
          </p>
          <ul className="divide-y">
            {records.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-medium text-brand-navy">{r.service.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(r.service.startsAt)} · checked in {formatTime(r.checkedInAt)}
                  </p>
                </div>
                <Badge variant="info" className="shrink-0">
                  {SERVICE_TYPE_LABELS[r.service.serviceType].replace(" Service", "")}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
