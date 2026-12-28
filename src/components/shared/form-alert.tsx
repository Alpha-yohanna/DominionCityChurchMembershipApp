import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

const STYLES = {
  error: { cls: "border-destructive/25 bg-danger-soft text-[#8f2424]", Icon: CircleAlert },
  success: { cls: "border-success/25 bg-success-soft text-[#0f5c2c]", Icon: CircleCheck },
  info: { cls: "border-brand/20 bg-brand-50 text-brand-navy", Icon: Info },
} as const;

export function FormAlert({
  tone = "error",
  children,
  className,
}: {
  tone?: keyof typeof STYLES;
  children: ReactNode;
  className?: string;
}) {
  const { cls, Icon } = STYLES[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm", cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
