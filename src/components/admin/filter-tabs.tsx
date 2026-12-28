import Link from "next/link";
import { cn } from "cn";

export interface FilterTab {
  key: string;
  label: string;
  href: string;
  count?: number;
}

/** Link-based tabs, so each filtered view has its own address. */
export function FilterTabs({ label, tabs, active }: { label: string; tabs: FilterTab[]; active: string }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-brand-navy",
            active === t.key && "bg-card text-brand-navy shadow-xs",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="tabular ml-1.5 text-xs opacity-70">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
