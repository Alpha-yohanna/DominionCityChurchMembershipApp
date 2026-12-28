"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/shared/spinner";

/** Writes ?from= and ?to= (church-local dates) so the list is filtered on the server. */
export function DateRangeFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: "from" | "to", value: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (value) sp.set(key, value);
    else sp.delete(key);
    sp.delete("page");
    startTransition(() => router.replace(`${pathname}?${sp.toString()}`));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {(["from", "to"] as const).map((key) => {
        const value = searchParams.get(key) ?? "";
        return (
          <label key={key} className="flex items-center gap-2 text-sm text-muted-foreground">
            {key === "from" ? "From" : "To"}
            <Input
              // Remount when the address changes, e.g. after "Clear filters".
              key={value}
              type="date"
              defaultValue={value}
              onChange={(e) => {
                // Typing a year passes through values such as 0002; wait for a real one.
                if (e.target.value === "" || e.target.value >= "2000-01-01") set(key, e.target.value);
              }}
              className="w-40"
              aria-label={key === "from" ? "Services from date" : "Services to date"}
            />
          </label>
        );
      })}
      {pending && <Spinner className="text-brand" label="Filtering" />}
    </div>
  );
}
