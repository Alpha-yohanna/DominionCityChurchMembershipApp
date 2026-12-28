import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, CalendarCheck, Lock, Pencil, Printer, QrCode, RefreshCw, RotateCcw, ShieldOff, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/shared/action-button";
import { CopyButton } from "@/components/shared/copy-button";
import { PageHeader } from "@/components/shared/page-header";
import { WindowStateBadge } from "@/components/shared/status-badges";
import { issueQrAction, revokeQrAction, setServiceStatusAction } from "@/features/services/actions";
import { ServiceFormDialog } from "@/features/services/service-form-dialog";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime, formatLongDate, formatTimeRange, toLocalParts } from "@/lib/datetime";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";
import { getCheckInWindowState } from "@/lib/domain/rules";
import { getCheckInUrl, renderQrSvg } from "@/lib/qr/render";

export const metadata: Metadata = { title: "Service" };

export default async function ServiceDetailPage({ params }: PageProps<"/admin/services/[id]">) {
  const { id } = await params;
  const user = await requireCapability("services:manage", `/admin/services/${id}`);
  const actor = toActor(user);
  const repo = getRepository();
  const service = await repo.getService(actor, id);
  if (!service) notFound();

  const now = new Date();
  const windowState = getCheckInWindowState(service, now);
  const [token, attendance] = await Promise.all([
    repo.getActiveQrToken(actor, id),
    can(user.roles, "attendance:view") ? repo.listAttendanceForService(actor, id) : Promise.resolve(null),
  ]);
  const url = token ? await getCheckInUrl(token.id) : null;
  const svg = url ? await renderQrSvg(url) : null;
  const closed = service.status === "closed" || service.status === "cancelled" || windowState === "closed";

  const start = toLocalParts(service.startsAt);
  const formDefaults = {
    title: service.title,
    serviceType: service.serviceType,
    date: start.date,
    startTime: start.time,
    endTime: toLocalParts(service.endsAt).time,
    checkinOpensTime: toLocalParts(service.checkinOpensAt).time,
    checkinClosesTime: toLocalParts(service.checkinClosesAt).time,
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/services" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All services
      </Link>
      <PageHeader
        eyebrow={SERVICE_TYPE_LABELS[service.serviceType]}
        title={service.title}
        description={`${formatLongDate(service.startsAt)} · ${formatTimeRange(service.startsAt, service.endsAt)}`}
        actions={
          <ServiceFormDialog
            serviceId={service.id}
            defaults={formDefaults}
            trigger={
              <Button variant="outline">
                <Pencil data-icon="inline-start" aria-hidden />
                Edit
              </Button>
            }
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="space-y-5 rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-brand-navy">Check-in</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Window: {formatDateTime(service.checkinOpensAt)} – {formatDateTime(service.checkinClosesAt)}
              </p>
            </div>
            <WindowStateBadge state={windowState} />
          </div>

          <div className="flex flex-wrap gap-2">
            {service.status !== "open" && !closed && (
              <ActionButton action={setServiceStatusAction.bind(null, service.id, "open")}>
                <Unlock aria-hidden /> Open check-in now
              </ActionButton>
            )}
            {!closed && (
              <ActionButton
                variant="outline"
                action={setServiceStatusAction.bind(null, service.id, "closed")}
                confirm={{ title: "Close check-in?", description: "Members will no longer be able to check in to this service.", confirmLabel: "Close check-in" }}
              >
                <Lock aria-hidden /> Close check-in
              </ActionButton>
            )}
            {(service.status === "open" || service.status === "closed") && (
              <ActionButton variant="ghost" action={setServiceStatusAction.bind(null, service.id, "scheduled")}>
                <RotateCcw aria-hidden /> Follow scheduled window
              </ActionButton>
            )}
            {service.status !== "cancelled" && (
              <ActionButton
                variant="ghost"
                className="text-destructive hover:text-destructive"
                action={setServiceStatusAction.bind(null, service.id, "cancelled")}
                confirm={{
                  title: "Cancel this service?",
                  description: "Check-in will be disabled and the service will be marked cancelled. Existing attendance records are kept.",
                  confirmLabel: "Cancel service",
                  destructive: true,
                }}
              >
                <Ban aria-hidden /> Cancel service
              </ActionButton>
            )}
          </div>

          <div className="rounded-lg bg-muted/60 p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-brand-navy">
              <CalendarCheck className="size-4 text-brand" aria-hidden /> Attendance
            </p>
            {attendance ? (
              <>
                <p className="tabular mt-2 font-heading text-3xl font-semibold text-brand-navy">{attendance.length}</p>
                <p className="text-xs text-muted-foreground">
                  checked in · {attendance.filter((a) => a.firstVisit).length} first-time
                </p>
                <Button asChild variant="link" className="mt-1 h-auto px-0">
                  <Link href={`/admin/attendance?service=${service.id}`}>View attendance list</Link>
                </Button>
              </>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">You don&apos;t have access to attendance records.</p>
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-brand-navy">Service QR code</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Unique to this service. Contains no personal information and stops working when revoked or when check-in closes.
              </p>
            </div>
          </div>

          {svg && url && token ? (
            <div className="mt-5 space-y-4">
              <div
                className="mx-auto w-full max-w-60 rounded-xl border bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
                role="img"
                aria-label={`QR code for ${service.title}`}
                // SVG generated server-side by the qrcode library from our own URL.
                dangerouslySetInnerHTML={{ __html: svg }}
              />
              <p className="text-center text-xs text-muted-foreground">Generated {formatDateTime(token.createdAt)}</p>
              <p className="rounded-md bg-muted px-3 py-2 text-center font-mono text-[0.7rem] break-all text-muted-foreground" data-testid="checkin-url">
                {url}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild size="sm">
                  <Link href={`/admin/services/${service.id}/qr`}>
                    <Printer aria-hidden /> Print poster
                  </Link>
                </Button>
                <CopyButton value={url} />
                <ActionButton
                  size="sm"
                  variant="outline"
                  action={issueQrAction.bind(null, service.id)}
                  confirm={{
                    title: "Generate a new QR code?",
                    description: "The current code will stop working immediately. Replace any printed copies.",
                    confirmLabel: "Regenerate",
                  }}
                >
                  <RefreshCw aria-hidden /> Regenerate
                </ActionButton>
                <ActionButton
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  action={revokeQrAction.bind(null, service.id)}
                  confirm={{
                    title: "Revoke this QR code?",
                    description: "Nobody will be able to check in with it. You can generate a new one at any time.",
                    confirmLabel: "Revoke",
                    destructive: true,
                  }}
                >
                  <ShieldOff aria-hidden /> Revoke
                </ActionButton>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
              <span className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand">
                <QrCode className="size-5" aria-hidden />
              </span>
              <p className="font-medium text-brand-navy">No active QR code</p>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                {closed ? "Check-in for this service has ended." : "Generate a code to display or print at the entrance."}
              </p>
              {!closed && (
                <ActionButton className="mt-5" action={issueQrAction.bind(null, service.id)}>
                  <QrCode aria-hidden /> Generate QR code
                </ActionButton>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
