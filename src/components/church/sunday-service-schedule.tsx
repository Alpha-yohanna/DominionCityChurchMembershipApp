import { BriefcaseBusiness, CalendarDays, Church, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { SUNDAY_SERVICES, type SundayService } from "@/lib/church-info";

const ICONS: Record<SundayService["id"], LucideIcon> = { first: BriefcaseBusiness, second: Church };

/**
 * The regular Sunday service times: permanent church information that never
 * depends on announcements or on the services set up for attendance.
 */
export function SundayServiceSchedule({ variant = "full" }: { variant?: "full" | "compact" }) {
  return variant === "compact" ? <CompactSchedule /> : <FullSchedule />;
}

function FullSchedule() {
  return (
    <section aria-labelledby="sunday-services-heading">
      <h2
        id="sunday-services-heading"
        className="font-heading text-xl font-semibold tracking-wide text-brand-navy uppercase sm:text-2xl"
      >
        Our Sunday Services
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Two services, every Sunday. You&apos;re welcome at either one, or both.</p>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {SUNDAY_SERVICES.map((service) => (
          <ServiceTimeCard key={service.id} service={service} />
        ))}
      </ul>
    </section>
  );
}

function ServiceTimeCard({ service }: { service: SundayService }) {
  const Icon = ICONS[service.id];
  const dark = service.id === "first";
  return (
    <li
      className={cn(
        "flex flex-col rounded-2xl border p-5 shadow-sm sm:p-6",
        dark ? "border-brand-navy bg-brand-navy text-white" : "border-brand/25 bg-card",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "inline-flex size-11 items-center justify-center rounded-xl",
            dark ? "bg-white/10 text-white" : "bg-brand-50 text-brand",
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
            dark ? "bg-white/10 text-white" : "bg-brand-50 text-brand",
          )}
        >
          <CalendarDays className="size-3.5" aria-hidden />
          {service.day}
        </span>
      </div>
      <h3 className="mt-5">
        {service.name && (
          <span className="mb-1 block text-xs font-semibold tracking-[0.14em] text-white/75 uppercase">{service.label}</span>
        )}
        <span className={cn("block font-heading text-xl font-semibold", dark ? "text-white" : "text-brand-navy")}>
          {service.name ?? service.label}
        </span>
      </h3>
      <p className={cn("mt-1.5 text-sm leading-relaxed md:mb-5", dark ? "text-white/80" : "text-muted-foreground")}>
        {service.description}
      </p>
      <p
        className={cn(
          "tabular mt-5 border-t pt-4 text-2xl font-bold tracking-tight md:mt-auto",
          dark ? "border-white/15 text-white" : "text-brand",
        )}
      >
        {service.startTime} – {service.endTime}
      </p>
    </li>
  );
}

function CompactSchedule() {
  return (
    <section aria-labelledby="sunday-services-heading" className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="flex items-center justify-between gap-3 border-b bg-brand-50 px-5 py-3">
        <h2 id="sunday-services-heading" className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">
          Our Sunday Services
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-navy">
          <CalendarDays className="size-3.5 text-brand" aria-hidden />
          Every Sunday
        </span>
      </div>
      <ul className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {SUNDAY_SERVICES.map((service) => {
          const Icon = ICONS[service.id];
          return (
            <li key={service.id} className="flex items-center gap-3.5 px-5 py-4">
              <span
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-lg",
                  service.id === "first" ? "bg-brand-navy text-white" : "bg-brand-50 text-brand",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-xs text-muted-foreground">
                  {service.label}
                  {service.name && <span className="block font-medium text-brand-navy">{service.name}</span>}
                </h3>
                <p className="tabular mt-0.5 font-bold text-brand-navy">
                  {service.startTime} – {service.endTime}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
