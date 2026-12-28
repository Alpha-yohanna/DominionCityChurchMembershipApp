import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { ProfileForm } from "@/features/auth/profile-form";
import { requireMember, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate } from "@/lib/datetime";
import { GENDER_LABELS, ROLE_LABELS } from "@/lib/domain/labels";

export const metadata: Metadata = { title: "My profile" };

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-brand-navy">{value}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  const user = await requireMember("/profile");
  const profile = await getRepository().getOwnProfile(toActor(user));

  return (
    <div className="space-y-6">
      <PageHeader title="My profile" description="Keep your contact details up to date so the church can reach you." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="rounded-xl border bg-card p-5 shadow-xs sm:p-6">
          <h2 className="mb-5 text-sm font-semibold text-brand-navy">Contact details</h2>
          <ProfileForm
            defaults={{
              firstName: profile?.firstName ?? user.firstName,
              lastName: profile?.lastName ?? user.lastName,
              phone: profile?.phone ?? "",
            }}
          />
        </section>

        <aside className="space-y-6">
          <section className="rounded-xl border bg-card px-5 py-2 shadow-xs">
            <dl className="divide-y">
              <Detail label="Email" value={user.email} />
              <Detail label="Date of birth" value={formatDate(profile?.dateOfBirth ? `${profile.dateOfBirth}T12:00:00Z` : null)} />
              <Detail label="Gender" value={profile?.gender ? GENDER_LABELS[profile.gender] : "—"} />
              <Detail label="First visit" value={formatDate(profile?.firstSeenAt)} />
            </dl>
            <p className="pb-3 text-xs text-muted-foreground">
              To change your email, date of birth or gender, please speak to the church office.
            </p>
          </section>

          {user.roles.length > 0 && (
            <section className="rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-navy">
                <ShieldCheck className="size-4 text-brand" aria-hidden /> Church roles
              </h2>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.roles.map((r) => (
                  <Badge key={r} variant="info">
                    {ROLE_LABELS[r]}
                  </Badge>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border bg-card p-5 shadow-xs">
            <SignOutButton className="font-medium text-destructive" />
          </section>
        </aside>
      </div>
    </div>
  );
}
