import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/features/auth/auth-form-skeleton";
import { AuthHeading } from "@/features/auth/auth-heading";
import { RegisterForm } from "@/features/auth/register-form";
import { FormAlert } from "@/components/shared/form-alert";
import { getSessionUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Become family" };

type SectionProps = Pick<PageProps<"/register">, "searchParams">;

// Not async: awaiting searchParams here would tie the shared prefetch to one URL.
export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <>
      <AuthHeading
        title="Become family"
        description="Create your account once — after that, checking in to services takes a single tap."
      />
      <Suspense fallback={<AuthFormSkeleton fields={5} />}>
        <RegisterSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function RegisterSection({ searchParams }: SectionProps) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNextPath(sp.next, "") || undefined : undefined;
  // Someone already signed in has an account: send them on, never ask them to register again.
  if (await getSessionUser()) redirect(safeNextPath(next));

  return (
    <>
      {next?.startsWith("/c/") && (
        <FormAlert tone="info" className="mb-5">
          Once your account is set up, we&apos;ll check you in to today&apos;s service automatically.
        </FormAlert>
      )}
      <RegisterForm next={next} />
    </>
  );
}
