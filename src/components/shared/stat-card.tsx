import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "brand";
  /** Makes the whole card a link to the matching list. */
  href?: string;
}) {
  const toneClass = {
    default: "bg-muted text-muted-foreground",
    brand: "bg-brand-50 text-brand",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
  }[tone];
  const cls = "block rounded-xl border bg-card p-4 shadow-xs sm:p-5";
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.8rem] font-medium text-muted-foreground">{label}</p>
        {Icon && (
          <span className={cn("inline-flex size-8 items-center justify-center rounded-lg", toneClass)}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="tabular mt-2 font-heading text-[1.75rem] leading-none font-semibold text-brand-navy">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className={cn(cls, "transition-colors hover:border-brand/40")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
