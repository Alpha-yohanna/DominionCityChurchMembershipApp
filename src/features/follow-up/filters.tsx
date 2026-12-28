"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/shared/spinner";
import { FOLLOW_UP_STATUS_LABELS } from "@/lib/domain/labels";
import { FOLLOW_UP_STATUSES, type StaffMember } from "@/lib/domain/types";

const ALL = "all";

export function FollowUpFilters({
  isManager,
  staff,
  services,
}: {
  isManager: boolean;
  staff: StaffMember[];
  services: Array<{ id: string; label: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: string, value: string) {
    const next = new URLSearchParams(sp.toString());
    if (value === ALL || value === "") next.delete(key);
    else next.set(key, value);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`));
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Filters">
      <Select value={sp.get("status") ?? "open"} onValueChange={(v) => set("status", v === "open" ? "" : v)}>
        <SelectTrigger className="w-48" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="open">All open cases</SelectItem>
          <SelectItem value="any">Any status</SelectItem>
          {FOLLOW_UP_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {FOLLOW_UP_STATUS_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isManager && (
        <>
          <Select value={sp.get("service") ?? ALL} onValueChange={(v) => set("service", v)}>
            <SelectTrigger className="w-56" aria-label="Service">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={ALL}>All services</SelectItem>
              {services.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sp.get("assignee") ?? ALL} onValueChange={(v) => set("assignee", v)}>
            <SelectTrigger className="w-48" aria-label="Assigned volunteer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Anyone</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {staff.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      {pending && <Spinner className="text-brand" label="Filtering" />}
    </div>
  );
}
