import { CalendarDays, Clock } from "lucide-react";
import type { ReactNode } from "react";
import { WindowStateBadge } from "@/components/shared/status-badges";
import { formatLongDate, formatTimeRange } from "@/lib/datetime";
import { CHURCH_FULL_NAME, SERVICE_TYPE_LABELS } from "@/lib/domain/labels";
import type { CheckInWindowState, Service } from "@/lib/domain/types";

export function ServiceCard({
  service,
  windowState,
  children,
}: {
  service: Pick<Service, "title" | "serviceType" | "startsAt" | "endsAt">;
  windowState?: CheckInWindowState;
  children?: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="bg-brand-navy px-5 py-5 text-white sm:px-6">
        <p className="text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">{CHURCH_FULL_NAME}</p>
        <h1 className="mt-2 font-heading text-2xl leading-tight font-semibold text-white">{service.title}</h1>
        <p className="mt-1 text-sm text-white/70">{SERVICE_TYPE_LABELS[service.serviceType]}</p>
      </div>
      <div className="space-y-3 px-5 py-5 sm:px-6">
        <p className="flex items-center gap-2.5 text-sm text-brand-navy">
          <CalendarDays className="size-4 text-brand" aria-hidden />
          {formatLongDate(service.startsAt)}
        </p>
        <p className="flex items-center gap-2.5 text-sm text-brand-navy">
          <Clock className="size-4 text-brand" aria-hidden />
          {formatTimeRange(service.startsAt, service.endsAt)}
        </p>
        {windowState && (
          <div className="pt-1">
            <WindowStateBadge state={windowState} />
          </div>
        )}
      </div>
      {children && <div className="border-t px-5 py-5 sm:px-6">{children}</div>}
    </section>
  );
}
