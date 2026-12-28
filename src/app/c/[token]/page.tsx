import type { Metadata } from "next";
import type { ReactNode } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { CalendarClock, CircleX, Hand, Lock, ShieldAlert, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckInButton } from "@/features/checkin/checkin-button";
import { CheckInNotice, CheckInSuccess } from "@/features/checkin/checkin-states";
import { ServiceCard } from "@/features/checkin/service-card";
import { getSessionUser, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime, formatTime } from "@/lib/datetime";
import { hashQrToken, isWellFormedQrToken } from "@/lib/qr/token";
import { withNext } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Service check-in" };

function InvalidQr({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm">
      <CheckInNotice
        icon={ShieldAlert}
        tone="danger"
        title={title}
        action={
          <Button asChild variant="outline" className="w-full">
            <Link href="/home">Go to my home page</Link>
          </Button>
        }
      >
        {body}
      </CheckInNotice>
    </div>
  );
}

export default async function CheckInPage({ params, searchParams }: PageProps<"/c/[token]">) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);

  if (!isWellFormedQrToken(token)) {
    return <InvalidQr title="This QR code isn't recognised" body="Please scan the service QR code displayed at the venue." />;
  }

  const repo = getRepository();
  await io(); // the clock must be read per request, not while prerendering a prefetch
  const now = new Date();
  const [resolution, user] = await Promise.all([repo.resolveQrTokenHash(hashQrToken(token), now), getSessionUser()]);

  if (resolution.state !== "valid") {
    const copy = {
      invalid: ["This QR code isn't recognised", "Please scan the service QR code displayed at the venue."],
      revoked: ["This QR code has been replaced", "A new code is in use for this service. Please scan the current QR code at the venue."],
      expired: ["This QR code has expired", "Check-in for this service has ended. If you attended, please speak to the welcome desk."],
    } as const;
    const [title, body] = copy[resolution.state];
    return <InvalidQr title={title} body={body} />;
  }

  const { service, windowState } = resolution;
  const here = `/c/${token}`;

  let body: ReactNode;
  if (!user) {
    body =
      windowState === "open" || windowState === "upcoming" ? (
        <div className="space-y-3">
          <Button asChild size="lg" className="h-14 w-full text-base">
            <Link href={withNext("/sign-in", here)}>Sign in to check in</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="w-full">
            <Link href={withNext("/register", here)}>
              <UserPlus data-icon="inline-start" aria-hidden />
              First time here? Become family
            </Link>
          </Button>
          <p className="pt-1 text-center text-xs text-muted-foreground">You&apos;ll return to this page after signing in.</p>
        </div>
      ) : (
        <ClosedNotice state={windowState} opensAt={service.checkinOpensAt} />
      );
  } else if (!user.emailVerified || !user.profileComplete) {
    body = (
      <CheckInNotice
        icon={Hand}
        tone="info"
        title="Almost there"
        action={
          <Button asChild className="w-full">
            <Link href={user.emailVerified ? withNext("/onboarding", here) : withNext(`/verify?email=${encodeURIComponent(user.email)}`, here)}>
              {user.emailVerified ? "Complete your profile" : "Verify your email"}
            </Link>
          </Button>
        }
      >
        Finish setting up your account and we&apos;ll check you in to this service.
      </CheckInNotice>
    );
  } else {
    const existing = await repo.getOwnAttendanceForService(toActor(user), service.id);
    if (existing) {
      body = <CheckInSuccess checkedInAt={existing.checkedInAt} firstVisit={sp.welcome === "1"} firstName={user.firstName} alreadyCheckedIn={sp.welcome !== "1"} />;
    } else if (windowState === "open") {
      body = <CheckInButton token={token} firstName={user.firstName} opensAt={service.checkinOpensAt} />;
    } else {
      body = <ClosedNotice state={windowState} opensAt={service.checkinOpensAt} />;
    }
  }

  return (
    <div className="space-y-4">
      <ServiceCard service={service} windowState={windowState}>
        {body}
      </ServiceCard>
      {windowState === "upcoming" && (
        <p className="text-center text-xs text-muted-foreground">Check-in opens {formatDateTime(service.checkinOpensAt)}.</p>
      )}
    </div>
  );
}

function ClosedNotice({ state, opensAt }: { state: "upcoming" | "closed" | "cancelled" | "open"; opensAt: string }) {
  if (state === "upcoming") {
    return (
      <CheckInNotice icon={CalendarClock} tone="info" title="Check-in isn't open yet">
        Check-in opens at {formatTime(opensAt)}. Please scan again then.
      </CheckInNotice>
    );
  }
  if (state === "cancelled") {
    return <CheckInNotice icon={CircleX} tone="danger" title="This service was cancelled" />;
  }
  return (
    <CheckInNotice icon={Lock} tone="warning" title="Check-in has closed">
      If you attended this service, please speak to the welcome desk.
    </CheckInNotice>
  );
}
