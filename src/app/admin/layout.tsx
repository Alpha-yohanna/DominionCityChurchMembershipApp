import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminMobileNav, AdminSectionTitle, AdminSidebarNav, type AdminNavKey } from "@/components/layout/admin-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { can } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { initials } from "@/lib/domain/rules";
import type { SessionUser } from "@/lib/domain/types";

function navKeysFor(user: SessionUser | null): AdminNavKey[] {
  if (!user) return [];
  const keys: AdminNavKey[] = [];
  const r = user.roles;
  if (can(r, "reports:view")) keys.push("overview");
  if (can(r, "services:manage")) keys.push("services");
  if (can(r, "attendance:view")) keys.push("attendance");
  if (can(r, "members:view")) keys.push("members");
  if (can(r, "followup:work")) keys.push("follow-up");
  if (can(r, "announcements:manage")) keys.push("announcements");
  if (can(r, "roles:manage")) keys.push("roles");
  return keys;
}

async function SidebarNav() {
  return <AdminSidebarNav keys={navKeysFor(await getSessionUser())} />;
}

async function TopBarSession() {
  const user = await getSessionUser();
  if (!user) return null;
  return (
    <div className="flex items-center gap-2">
      <AdminMobileNav keys={navKeysFor(user)} />
      <span className="hidden text-right sm:block">
        <span className="block text-sm font-medium text-brand-navy">{user.firstName} {user.lastName}</span>
        {user.roles.length > 0 && (
          <span className="block text-xs text-muted-foreground">
            {user.roles.includes("super_admin") ? ROLE_LABELS.super_admin : user.roles.map((r) => ROLE_LABELS[r]).join(", ")}
          </span>
        )}
      </span>
      <UserMenu name={`${user.firstName} ${user.lastName}`} email={user.email} initials={initials(user)} showAdmin={false} />
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1">
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand-navy p-4 lg:flex">
        <Link href="/admin" className="mb-8 px-2 pt-2">
          <Logo tone="light" />
        </Link>
        <p className="mb-2 px-3 text-[0.68rem] font-semibold tracking-[0.14em] text-white/40 uppercase">Administration</p>
        <Suspense
          fallback={
            <div className="space-y-2 px-3">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-8 bg-white/10" />
              ))}
            </div>
          }
        >
          <SidebarNav />
        </Suspense>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <Link href="/admin" className="lg:hidden">
            <Logo compact />
          </Link>
          <div className="hidden items-center gap-2 text-sm text-muted-foreground lg:flex">
            Administration
            <span aria-hidden>/</span>
            <Suspense fallback={<Skeleton className="h-4 w-24" />}>
              <AdminSectionTitle />
            </Suspense>
          </div>
          <Suspense fallback={<span className="size-10 rounded-full bg-muted" />}>
            <TopBarSession />
          </Suspense>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
