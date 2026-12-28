import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { MailCheck } from "lucide-react";
import { AuthHeading } from "@/features/auth/auth-heading";
import { VerifyForm } from "@/features/auth/verify-form";
import { PREVIEW_OTP_COOKIE } from "@/features/auth/constants";
import { isPreviewMode } from "@/lib/config";
import { safeNextPath, withNext } from "@/lib/safe-redirect";
import { emailSchema } from "@/lib/validation/auth";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNextPath(sp.next, "") || undefined : undefined;
  const parsedEmail = emailSchema.safeParse(typeof sp.email === "string" ? sp.email : "");

  if (!parsedEmail.success) {
    return (
      <>
        <AuthHeading title="Verify your email" description="This verification link is incomplete." />
        <Link href={withNext("/sign-in", next)} className="font-semibold text-brand hover:underline">
          Back to sign in
        </Link>
      </>
    );
  }

  const previewCode = isPreviewMode() ? (await cookies()).get(PREVIEW_OTP_COOKIE)?.value : undefined;

  return (
    <>
      <span className="mb-5 inline-flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand">
        <MailCheck className="size-5" aria-hidden />
      </span>
      <AuthHeading
        title="Check your email"
        description={
          <>
            Enter the 6-digit code we sent to <strong className="font-semibold text-brand-navy">{parsedEmail.data}</strong>.
            The code expires in 10 minutes.
          </>
        }
      />
      <VerifyForm email={parsedEmail.data} next={next} previewCode={previewCode} />
      <p className="mt-8 text-center text-xs text-muted-foreground">
        Wrong email?{" "}
        <Link href={withNext("/register", next)} className="font-medium text-brand hover:underline">
          Start again
        </Link>
        {" · "}Already verified?{" "}
        <Link href={withNext("/sign-in", next)} className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
