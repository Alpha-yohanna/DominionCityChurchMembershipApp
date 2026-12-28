import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ChurchFooter } from "@/components/church/church-footer";
import { MemberBottomNav, MemberTopNav } from "@/components/layout/member-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { can } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { initials } from "@/lib/domain/rules";

/** Session-dependent chrome streams in; the shell itself renders instantly. */
async function SessionChrome({ slot }: { slot: "top" | "menu" | "bottom" }) {
  const user = await getSessionUser();
  const showAdmin = !!user && can(user.roles, "admin:access");
  if (slot === "top") return <MemberTopNav showAdmin={showAdmin} />;
  if (slot === "bottom") return <MemberBottomNav showAdmin={showAdmin} />;
  if (!user) return null;
  return (
    <UserMenu
      name={`${user.firstName} ${user.lastName}`}
      email={user.email}
      initials={initials(user)}
      showAdmin={showAdmin}
    />
  );
}

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/home" aria-label="Home">
            <Logo />
          </Link>
          <Suspense fallback={<div className="hidden md:block" />}>
            <SessionChrome slot="top" />
          </Suspense>
          <Suspense fallback={<span className="size-10 rounded-full bg-muted" />}>
            <SessionChrome slot="menu" />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-12 sm:px-6">{children}</main>
      {/* Extra space on phones keeps the last line clear of the bottom navigation. */}
      <ChurchFooter className="pb-20 md:pb-0" containerClassName="max-w-5xl px-4 sm:px-6" />
      <Suspense fallback={null}>
        <SessionChrome slot="bottom" />
      </Suspense>
    </div>
  );
}
