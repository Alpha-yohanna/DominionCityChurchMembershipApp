import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, CircleCheckBig, Clock, Megaphone, QrCode } from "lucide-react";
import { SundayServiceSchedule } from "@/components/church/sunday-service-schedule";
import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/shared/form-alert";
import { WindowStateBadge } from "@/components/shared/status-badges";
import { AnnouncementCard } from "@/features/announcements/announcement-card";
import { getLiveAnnouncements } from "@/features/announcements/queries";
import { can } from "@/lib/auth/permissions";
import { requireMember, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime, formatTimeRange, greetingFor, relativeDayLabel } from "@/lib/datetime";
import { getCheckInWindowState } from "@/lib/domain/rules";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";

export const metadata: Metadata = { title: "Home" };

/** Shown after someone without an admin role tries to open /admin. */
async function NoAdminRoleNotice({ searchParams, email }: Pick<PageProps<"/home">, "searchParams"> & { email: string }) {
  if ((await searchParams).notice !== "no-admin-role") return null;
  return (
    <FormAlert tone="info">
      You&apos;re signed in as <strong className="font-semibold break-all">{email}</strong>, but this account doesn&apos;t
      have an admin role, so the Admin Dashboard can&apos;t be opened. A Super Administrator can assign one.
    </FormAlert>
  );
}

export default async function HomePage({ searchParams }: PageProps<"/home">) {
  const user = await requireMember("/home");
  const actor = toActor(user);
  const repo = getRepository();
  const now = new Date();

  const [upcoming, announcements, recent] = await Promise.all([
    repo.getUpcomingServices(now, 3),
    getLiveAnnouncements(4),
    repo.listOwnAttendance(actor, 3),
  ]);

  const current = upcoming.find((s) => getCheckInWindowState(s, now) === "open") ?? null;
  const currentAttendance = current ? await repo.getOwnAttendanceForService(actor, current.id) : null;
  const nextService = upcoming.find((s) => s.id !== current?.id) ?? null;

  return (
    <div className="space-y-8">
      {!can(user.roles, "admin:access") && (
        <Suspense fallback={null}>
          <NoAdminRoleNotice searchParams={searchParams} email={user.email} />
        </Suspense>
      )}
      <section>
        <p className="text-sm text-muted-foreground">{greetingFor(now)},</p>
        <h1 className="font-heading text-[1.75rem] leading-tight font-semibold text-brand-navy">{user.firstName}</h1>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          {current ? (
            <section aria-labelledby="checkin-heading" className="overflow-hidden rounded-2xl bg-brand-navy text-white shadow-sm">
              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">Happening now</p>
                  {!currentAttendance && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium">
                      <span className="size-1.5 rounded-full bg-[#4ade80]" aria-hidden /> Check-in open
                    </span>
                  )}
                </div>
                <h2 id="checkin-heading" className="mt-2 font-heading text-2xl font-semibold text-white">
                  {current.title}
                </h2>
                <p className="mt-1 text-sm text-white/70">
                  {relativeDayLabel(current.startsAt, now)} · {formatTimeRange(current.startsAt, current.endsAt)}
                </p>
              </div>
              <div className="border-t border-white/10 bg-white/[0.04] px-5 py-4 sm:px-6">
                {currentAttendance ? (
                  <p className="flex items-center gap-2.5 text-sm">
                    <CircleCheckBig className="size-5 text-[#4ade80]" aria-hidden />
                    You checked in at <strong className="font-semibold">{formatTime(currentAttendance.checkedInAt)}</strong>. God bless
                    you!
                  </p>
                ) : (
                  <p className="flex items-start gap-3 text-sm text-white/85">
                    <QrCode className="mt-0.5 size-5 shrink-0" aria-hidden />
                    <span>
                      To check in, open your phone camera and scan the <strong className="text-white">service QR code</strong> at the
                      entrance. It takes just a tap.
                    </span>
                  </p>
                )}
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
              <p className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">Service check-in</p>
              <p className="mt-2 text-sm text-muted-foreground">
                There&apos;s no service open for check-in right now. When you arrive for a service, scan the QR code at the
                entrance to check in.
              </p>
            </section>
          )}

          <SundayServiceSchedule variant="compact" />

          <section aria-labelledby="ann-heading">
            <div className="mb-4 flex items-end justify-between">
              <h2 id="ann-heading" className="font-heading text-xl font-semibold text-brand-navy">
                Church updates
              </h2>
              <Link href="/announcements" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                View all <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>
            {announcements.length === 0 ? (
              <EmptyState icon={Megaphone} title="No announcements right now" description="New updates and weekly flyers will appear here." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {announcements.map((a) => (
                  <AnnouncementCard key={a.id} announcement={a} />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-brand-navy">Next service</h2>
            {nextService ? (
              <div className="mt-3 space-y-2">
                <p className="font-heading text-lg font-semibold text-brand-navy">{nextService.title}</p>
                <p className="text-xs text-muted-foreground">{SERVICE_TYPE_LABELS[nextService.serviceType]}</p>
                <p className="flex items-center gap-2 text-sm text-brand-navy">
                  <CalendarDays className="size-4 text-brand" aria-hidden />
                  {relativeDayLabel(nextService.startsAt, now)}
                </p>
                <p className="flex items-center gap-2 text-sm text-brand-navy">
                  <Clock className="size-4 text-brand" aria-hidden />
                  {formatTimeRange(nextService.startsAt, nextService.endsAt)}
                </p>
                <div className="pt-1">
                  <WindowStateBadge state={getCheckInWindowState(nextService, now)} />
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">The next service will be listed here once it&apos;s scheduled.</p>
            )}
          </section>

          <section className="rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-brand-navy">Your recent attendance</h2>
              <Link href="/attendance" className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                View all <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Your check-ins will appear here.</p>
            ) : (
              <ul className="mt-3 divide-y">
                {recent.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-brand-navy">{r.service.title}</span>
                      <span className="text-xs text-muted-foreground">{formatDate(r.service.startsAt)}</span>
                    </span>
                    <CircleCheckBig className="size-4 shrink-0 text-success" aria-label="Attended" />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
