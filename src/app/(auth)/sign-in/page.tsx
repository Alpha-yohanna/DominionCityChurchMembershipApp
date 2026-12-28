import type { Metadata } from "next";
import { Suspense } from "react";
import { isPreviewMode } from "@/lib/config";
import { AuthFormSkeleton } from "@/features/auth/auth-form-skeleton";
import { AuthHeading } from "@/features/auth/auth-heading";
import { SignInForm, type PreviewAccount } from "@/features/auth/sign-in-form";
import { FormAlert } from "@/components/shared/form-alert";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in" };

const PREVIEW_ACCOUNTS: PreviewAccount[] = [
  { email: "member@preview.local", label: "Member", password: "Preview2026" },
  { email: "super@preview.local", label: "Super Administrator", password: "Preview2026" },
  { email: "attendance@preview.local", label: "Attendance Administrator", password: "Preview2026" },
  { email: "content@preview.local", label: "Content Administrator", password: "Preview2026" },
  { email: "leader@preview.local", label: "Leadership / Reporting", password: "Preview2026" },
  { email: "volunteer@preview.local", label: "Follow-up Volunteer", password: "Preview2026" },
];

type SectionProps = Pick<PageProps<"/sign-in">, "searchParams">;

// Not async: awaiting searchParams here would tie the shared prefetch to one URL.
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <AuthHeading
        title="Sign in"
        description="Welcome back. Use the email and password you registered with."
      />
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <SignInSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SignInSection({ searchParams }: SectionProps) {
  const sp = await searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : undefined;
  const next = rawNext ? safeNextPath(rawNext, "") || undefined : undefined;
  const fromCheckIn = next?.startsWith("/c/");

  return (
    <>
      {fromCheckIn && (
        <FormAlert tone="info" className="mb-5">
          Sign in to check in to this service. You&apos;ll come straight back to it.
        </FormAlert>
      )}
      <SignInForm next={next} previewAccounts={isPreviewMode() ? PREVIEW_ACCOUNTS : undefined} />
    </>
  );
}
