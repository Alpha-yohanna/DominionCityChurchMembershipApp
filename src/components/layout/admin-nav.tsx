"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  HeartHandshake,
  Megaphone,
  Menu,
  ShieldCheck,
  UsersRound,
  ArrowLeft,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type AdminNavKey = "overview" | "services" | "attendance" | "members" | "follow-up" | "announcements" | "roles";

const ITEMS: Record<AdminNavKey, { href: string; label: string; icon: LucideIcon }> = {
  overview: { href: "/admin", label: "Overview", icon: ChartColumn },
  services: { href: "/admin/services", label: "Services & QR", icon: CalendarRange },
  attendance: { href: "/admin/attendance", label: "Attendance", icon: CalendarCheck },
  members: { href: "/admin/members", label: "Members", icon: UsersRound },
  "follow-up": { href: "/admin/follow-up", label: "Follow-up", icon: HeartHandshake },
  announcements: { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
  roles: { href: "/admin/roles", label: "Roles & access", icon: ShieldCheck },
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ keys, onNavigate }: { keys: AdminNavKey[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Administration" className="flex flex-col gap-0.5">
      {keys.map((key) => {
        const { href, label, icon: Icon } = ITEMS[key];
        const active = isActive(pathname, href);
        return (
          <Link
            key={key}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white",
              active && "bg-white/10 text-white",
            )}
          >
            <Icon className="size-4.5" aria-hidden />
            {label}
          </Link>
        );
      })}
      <Link
        href="/home"
        onClick={onNavigate}
        className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/55 hover:bg-white/[0.06] hover:text-white"
      >
        <ArrowLeft className="size-4.5" aria-hidden />
        Member app
      </Link>
    </nav>
  );
}

/** Current section name for the top bar. */
export function AdminSectionTitle() {
  const pathname = usePathname();
  const item = Object.values(ITEMS).find((i) => isActive(pathname, i.href));
  return <span className="font-medium text-brand-navy">{item?.label ?? "Administration"}</span>;
}

export function AdminSidebarNav({ keys }: { keys: AdminNavKey[] }) {
  return <NavList keys={keys} />;
}

export function AdminMobileNav({ keys }: { keys: AdminNavKey[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className="inline-flex size-10 items-center justify-center rounded-lg text-brand-navy hover:bg-muted lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 border-0 bg-brand-navy p-4 text-white">
        <SheetTitle className="sr-only">Administration navigation</SheetTitle>
        <div className="mb-6 px-2 pt-2">
          <Logo tone="light" />
        </div>
        <NavList keys={keys} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
