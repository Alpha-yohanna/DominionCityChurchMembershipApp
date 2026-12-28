import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Reads ?page=, falling back to 1 for anything that isn't a sensible page number. */
export function parsePage(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : 1;
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}

/** Previous/next links that keep the current filters. Renders nothing for a single page. */
export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string | string[] | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;

  const href = (target: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && k !== "page") sp.set(k, v);
    if (target > 1) sp.set("page", String(target));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
      <p className="tabular text-muted-foreground">
        Page {Math.min(page, pages)} of {pages}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Button asChild size="sm" variant="outline">
            <Link href={href(Math.min(page - 1, pages))}>
              <ChevronLeft aria-hidden /> Previous
            </Link>
          </Button>
        )}
        {page < pages && (
          <Button asChild size="sm" variant="outline">
            <Link href={href(page + 1)}>
              Next <ChevronRight aria-hidden />
            </Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
