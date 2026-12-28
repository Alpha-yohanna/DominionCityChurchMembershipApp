"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { FormAlert } from "@/components/shared/form-alert";
import { Spinner } from "@/components/shared/spinner";
import { resendOtpAction, verifyOtpAction } from "./actions";

const RESEND_COOLDOWN = 45;

export function VerifyForm({ email, next, previewCode }: { email: string; next?: string; previewCode?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();
  const [resending, startResend] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function submit(token: string) {
    if (!/^\d{6}$/.test(token)) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const res = await verifyOtpAction({ email, token }, next);
        if (res.ok) {
          toast.success("Your email is verified.");
          router.replace(res.data!.redirectTo);
          return;
        }
        setError(res.error);
        setCode("");
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  function resend() {
    setError(null);
    setNotice(null);
    startResend(async () => {
      try {
        const res = await resendOtpAction(email);
        if (res.ok) {
          setNotice(res.message ?? "A new code is on its way.");
          setCooldown(RESEND_COOLDOWN);
          router.refresh(); // picks up the new preview code, if in preview mode
        } else {
          setError(res.error);
        }
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="space-y-5">
      {previewCode && (
        <FormAlert tone="info">
          <strong>Preview mode:</strong> no email is sent. Your verification code is{" "}
          <code className="rounded bg-card px-1.5 py-0.5 font-semibold tracking-widest">{previewCode}</code>
        </FormAlert>
      )}
      {error && <FormAlert>{error}</FormAlert>}
      {notice && !error && <FormAlert tone="success">{notice}</FormAlert>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
        className="space-y-5"
      >
        <div className="flex justify-center sm:justify-start">
          <InputOTP
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            value={code}
            onChange={setCode}
            onComplete={submit}
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="6-digit verification code"
            disabled={pending}
          >
            <InputOTPGroup className="gap-2">
              {Array.from({ length: 6 }, (_, i) => (
                <InputOTPSlot
                  key={i}
                  index={i}
                  aria-invalid={error ? true : undefined}
                  className="size-12 rounded-lg border bg-card text-lg font-semibold text-brand-navy first:rounded-lg last:rounded-lg"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={pending || code.length !== 6}>
          {pending && <Spinner label="Verifying" />}
          {pending ? "Verifying…" : "Verify and continue"}
        </Button>
      </form>

      <div className="text-center text-sm text-muted-foreground">
        Didn&apos;t get a code? Check your spam folder, or{" "}
        <button
          type="button"
          onClick={resend}
          disabled={cooldown > 0 || resending}
          className="font-semibold text-brand hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
        >
          {cooldown > 0 ? `resend in ${cooldown}s` : resending ? "sending…" : "send a new code"}
        </button>
      </div>
    </div>
  );
}
