"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/shared/spinner";

export interface ServiceOption {
  id: string;
  label: string;
}

/** Selects a service by writing ?service=<id>, so views stay shareable and server-rendered. */
export function ServicePicker({
  options,
  value,
  param = "service",
  label = "Service",
}: {
  options: ServiceOption[];
  value: string | undefined;
  param?: string;
  label?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
      <Select
        value={value}
        onValueChange={(id) => {
          const sp = new URLSearchParams(searchParams.toString());
          sp.set(param, id);
          sp.delete("page");
          startTransition(() => router.push(`${pathname}?${sp.toString()}`));
        }}
      >
        <SelectTrigger className="w-full min-w-0 sm:w-80" aria-label={label}>
          <SelectValue placeholder={`Choose a ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending && <Spinner label="Loading service" className="text-brand" />}
    </div>
  );
}
