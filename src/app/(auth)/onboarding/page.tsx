import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/features/auth/auth-heading";
import { OnboardingForm } from "@/features/auth/onboarding-form";
import { requireUser, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { safeNextPath, withNext } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Complete your profile" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNextPath(sp.next, "") || undefined : undefined;
  const user = await requireUser(withNext("/onboarding", next));
  if (user.profileComplete) redirect(safeNextPath(next));

  const profile = await getRepository().getOwnProfile(toActor(user));

  return (
    <>
      <AuthHeading
        title={`Welcome, ${user.firstName}`}
        description="A few details help us record your attendance and care for you well. You'll only do this once."
      />
      <OnboardingForm
        next={next}
        defaults={{
          firstName: profile?.firstName ?? user.firstName,
          lastName: profile?.lastName ?? user.lastName,
          phone: profile?.phone ?? "",
        }}
      />
    </>
  );
}
