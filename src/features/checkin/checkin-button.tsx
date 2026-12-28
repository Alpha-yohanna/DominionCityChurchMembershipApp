"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CalendarClock, CircleX, Hand, Lock, RotateCcw, ShieldAlert, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/shared/spinner";
import { formatTime } from "@/lib/datetime";
import { withNext } from "@/lib/safe-redirect";
import { checkInAction, type CheckInActionResult } from "./actions";
import { CheckInNotice, CheckInSuccess } from "./checkin-states";

/**
 * The success screen is shown only after the server confirms the record.
 * Network failures show a retry — retrying is safe because check-in is idempotent.
 */
export function CheckInButton({ token, firstName, opensAt }: { token: string; firstName: string; opensAt: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CheckInActionResult | "network" | null>(null);

  function run() {
    startTransition(async () => {
      try {
        setResult(await checkInAction(token));
      } catch {
        setResult("network");
      }
    });
  }

  if (result && result !== "network") {
    switch (result.outcome) {
      case "checked_in":
        return <CheckInSuccess checkedInAt={result.checkedInAt!} firstVisit={result.firstVisit} firstName={firstName} />;
      case "already_checked_in":
        return <CheckInSuccess checkedInAt={result.checkedInAt!} alreadyCheckedIn />;
      case "not_open_yet":
        return (
          <CheckInNotice icon={CalendarClock} tone="info" title="Check-in isn't open yet">
            Check-in opens at {formatTime(opensAt)}. Please try again then.
          </CheckInNotice>
        );
      case "closed":
        return (
          <CheckInNotice icon={Lock} tone="warning" title="Check-in has closed">
            Check-in for this service is no longer open. If you attended, please speak to the welcome desk.
          </CheckInNotice>
        );
      case "cancelled":
        return <CheckInNotice icon={CircleX} tone="danger" title="This service was cancelled" />;
      case "invalid_token":
      case "revoked_token":
      case "expired_token":
        return (
          <CheckInNotice icon={ShieldAlert} tone="danger" title="This QR code is no longer valid">
            Please scan the current QR code displayed at the venue.
          </CheckInNotice>
        );
      case "profile_incomplete":
        return (
          <CheckInNotice
            icon={Hand}
            tone="info"
            title="Almost there"
            action={
              <Button asChild className="w-full">
                <Link href={withNext("/onboarding", `/c/${token}`)}>Complete your profile</Link>
              </Button>
            }
          >
            Finish setting up your profile and we&apos;ll check you in.
          </CheckInNotice>
        );
      case "auth_required":
        return (
          <CheckInNotice
            icon={Lock}
            tone="info"
            title="Please sign in again"
            action={
              <Button asChild className="w-full">
                <Link href={withNext("/sign-in", `/c/${token}`)}>Sign in</Link>
              </Button>
            }
          >
            Your session has ended.
          </CheckInNotice>
        );
      case "rate_limited":
      case "error":
        break; // fall through to retry UI below
    }
  }

  const failed = result === "network" || (result && (result.outcome === "error" || result.outcome === "rate_limited"));

  return (
    <div className="space-y-3">
      {failed && (
        <div role="alert" className="flex gap-2.5 rounded-lg border border-destructive/25 bg-danger-soft px-3.5 py-3 text-sm text-[#8f2424]">
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {result !== "network" && result?.outcome === "rate_limited"
              ? "Too many attempts. Please wait a moment and try again."
              : "We couldn't confirm your check-in. Your attendance has not been recorded yet — please try again."}
          </span>
        </div>
      )}
      <Button size="lg" className="h-14 w-full text-base" onClick={run} disabled={pending}>
        {pending ? <Spinner label="Checking you in" className="size-5" /> : failed ? <RotateCcw data-icon="inline-start" aria-hidden /> : null}
        {pending ? "Checking you in…" : failed ? "Try again" : "Check me in"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">Checking in as {firstName}</p>
    </div>
  );
}
