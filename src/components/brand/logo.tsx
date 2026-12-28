import Image from "next/image";
import { cn } from "cn";

import logoSrc from "../../../public/brand/logo.png";

/**
 * Church logo mark (public/brand/logo.png, also used as the app icon in
 * src/app/icon.png and src/app/apple-icon.png). The artwork has a white
 * background, so on dark surfaces it sits on a white rounded tile.
 */
export function LogoMark({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center overflow-hidden",
        onDark && "rounded-lg bg-white p-0.5",
        className,
      )}
    >
      <Image src={logoSrc} alt="" className="size-full object-contain" sizes="72px" loading="eager" />
    </span>
  );
}

export function Logo({
  className,
  tone = "dark",
  compact = false,
}: {
  className?: string;
  tone?: "dark" | "light";
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark onDark={tone === "light"} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "text-[0.8rem] font-bold tracking-[0.14em] uppercase",
              tone === "light" ? "text-white" : "text-brand-navy",
            )}
          >
            Dominion City
          </span>
          <span className={cn("mt-1 text-xs font-medium", tone === "light" ? "text-white/75" : "text-muted-foreground")}>
            Ado Road
          </span>
        </span>
      )}
      <span className="sr-only">Dominion City Ado Road</span>
    </span>
  );
}
