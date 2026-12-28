import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/shared/print-button";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatLongDate, formatTimeRange } from "@/lib/datetime";
import { getCheckInUrl, renderQrSvg } from "@/lib/qr/render";

export const metadata: Metadata = { title: "QR poster" };

export default async function QrPosterPage({ params }: PageProps<"/admin/services/[id]/qr">) {
  const { id } = await params;
  const user = await requireCapability("services:manage", `/admin/services/${id}/qr`);
  const actor = toActor(user);
  const repo = getRepository();
  const [service, token] = await Promise.all([repo.getService(actor, id), repo.getActiveQrToken(actor, id)]);
  if (!service) notFound();
  if (!token) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">This service has no active QR code.</p>
        <Button asChild variant="outline">
          <Link href={`/admin/services/${id}`}>Back to service</Link>
        </Button>
      </div>
    );
  }
  const svg = await renderQrSvg(await getCheckInUrl(token.id));

  return (
    <div className="space-y-6">
      <div className="no-print flex items-center justify-between gap-3">
        <Link href={`/admin/services/${id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Back to service
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto flex max-w-xl flex-col items-center rounded-2xl border bg-white px-8 py-10 text-center shadow-sm print:border-0 print:shadow-none">
        <Logo />
        <p className="mt-8 text-xs font-semibold tracking-[0.16em] text-brand uppercase">Service check-in</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold text-brand-navy">{service.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {formatLongDate(service.startsAt)} · {formatTimeRange(service.startsAt, service.endsAt)}
        </p>
        <div
          className="mt-8 w-full max-w-sm [&>svg]:h-auto [&>svg]:w-full"
          role="img"
          aria-label={`QR code for ${service.title}`}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <p className="mt-8 text-lg font-semibold text-brand-navy">Scan with your phone camera to check in</p>
        <p className="mt-1 text-sm text-muted-foreground">New here? Scan anyway — you can join in under a minute.</p>
      </article>
    </div>
  );
}
