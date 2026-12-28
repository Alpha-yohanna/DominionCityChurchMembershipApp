"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, House, LayoutDashboard, Megaphone, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "cn";

interface NavItem {
  href: string;
  label: string;
  /** For the narrow phone tab bar. */
  shortLabel?: string;
  icon: LucideIcon;
}

const ITEMS: NavItem[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/announcements", label: "Announcements", shortLabel: "Updates", icon: Megaphone },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck },
  { href: "/profile", label: "Profile", icon: UserRound },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop inline navigation. */
export function MemberTopNav({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const items = showAdmin ? [...ITEMS, { href: "/admin", label: "Admin", icon: LayoutDashboard }] : ITEMS;
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-brand-navy",
            isActive(pathname, href) && "bg-brand-50 text-brand",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Mobile bottom tab bar. */
export function MemberBottomNav({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const items = showAdmin ? [...ITEMS, { href: "/admin", label: "Admin", icon: LayoutDashboard }] : ITEMS;
  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 md:hidden"
    >
      <ul className={cn("mx-auto grid max-w-md", items.length === 5 ? "grid-cols-5" : "grid-cols-4")}>
        {items.map(({ href, label, shortLabel, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-medium text-muted-foreground",
                  active && "text-brand",
                )}
              >
                <Icon className="size-5" aria-hidden strokeWidth={active ? 2.25 : 1.75} />
                {shortLabel ?? label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
