import { ArrowUpRight, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHURCH_ADDRESS, DIRECTIONS_URL } from "@/lib/church-info";

function AddressLines() {
  return CHURCH_ADDRESS.lines.map((line) => (
    <span key={line} className="block">
      {line}
    </span>
  ));
}

/** Full location card, with a map search for the written address. */
export function ChurchLocation() {
  return (
    <section
      aria-labelledby="location-heading"
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex gap-4">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
          <MapPin className="size-5" aria-hidden />
        </span>
        <div>
          <h2 id="location-heading" className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">
            Find us
          </h2>
          <address className="mt-1.5 text-sm leading-relaxed text-muted-foreground not-italic">
            <strong className="block font-heading text-xl font-semibold text-brand-navy">{CHURCH_ADDRESS.venue}</strong>
            <AddressLines />
          </address>
        </div>
      </div>
      <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
        <a href={DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
          Get Directions
          <ArrowUpRight data-icon="inline-end" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </Button>
    </section>
  );
}

/** Plain address for the dark footer. */
export function ChurchAddress() {
  return (
    <address className="flex gap-3 text-sm leading-relaxed text-white/75 not-italic">
      <MapPin className="mt-1 size-4 shrink-0 text-white/60" aria-hidden />
      <span>
        <strong className="block font-semibold text-white">{CHURCH_ADDRESS.venue}</strong>
        <AddressLines />
      </span>
    </address>
  );
}
