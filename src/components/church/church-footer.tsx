import type { ReactNode } from "react";
import { cacheLife } from "next/cache";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";
import { ChurchAddress } from "@/components/church/church-location";
import { SocialMediaLinks } from "@/components/church/social-media-links";
import { CHURCH_TAGLINE } from "@/lib/church-info";
import { toLocalParts } from "@/lib/datetime";
import { CHURCH_FULL_NAME } from "@/lib/domain/labels";

/** Cached so pages stay prerenderable; refreshed hourly, so a new year appears by itself. */
async function CurrentYear() {
  "use cache";
  cacheLife("hours");
  return toLocalParts(new Date().toISOString()).date.slice(0, 4);
}

function FooterHeading({ children }: { children: ReactNode }) {
  return <h2 className="mb-4 text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">{children}</h2>;
}

/** Shared footer for the public landing page and the member area (not the admin area). */
export function ChurchFooter({
  className,
  containerClassName = "max-w-6xl px-5 sm:px-8",
  note,
}: {
  className?: string;
  /** Width and side padding, to line up with the page above. */
  containerClassName?: string;
  note?: string;
}) {
  return (
    <footer className={cn("no-print bg-brand-navy text-white", className)}>
      <div
        className={cn(
          "mx-auto grid gap-10 py-10 md:grid-cols-[1.4fr_1fr_auto] md:gap-10 md:py-12 lg:gap-16",
          containerClassName,
        )}
      >
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/75">{CHURCH_TAGLINE}</p>
        </div>
        <div>
          <FooterHeading>Church location</FooterHeading>
          <ChurchAddress />
        </div>
        <div>
          <FooterHeading>Connect with us</FooterHeading>
          <SocialMediaLinks />
        </div>
      </div>
      <div className="border-t border-white/10">
        <div
          className={cn(
            "mx-auto flex flex-col gap-1.5 py-5 text-xs text-white/70 md:flex-row md:justify-between md:gap-6",
            containerClassName,
          )}
        >
          <p>
            © <CurrentYear /> {CHURCH_FULL_NAME}. All rights reserved.
          </p>
          {note && <p>{note}</p>}
        </div>
      </div>
    </footer>
  );
}
