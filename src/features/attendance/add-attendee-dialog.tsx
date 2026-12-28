"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/shared/spinner";
import { formatPhone } from "@/lib/phone";
import type { MemberListItem } from "@/lib/domain/types";
import { addManualAttendanceAction, searchMembersAction } from "./actions";

/** Manual correction: record attendance for someone who couldn't scan (e.g. no phone). */
export function AddAttendeeDialog({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MemberListItem[]>([]);
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(() => {
      startSearch(async () => {
        try {
          const res = await searchMembersAction(query);
          setResults(res.ok ? (res.data ?? []) : []);
        } catch {
          setResults([]);
        }
      });
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  function add(person: MemberListItem) {
    startSave(async () => {
      try {
        const res = await addManualAttendanceAction(serviceId, person.id);
        if (res.ok) {
          toast.success(`${person.name} recorded as present.`);
          setOpen(false);
          setQuery("");
          setResults([]);
          router.refresh();
        } else toast.error(res.error);
      } catch {
        toast.error("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <UserPlus data-icon="inline-start" aria-hidden />
          Add attendee
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record attendance manually</DialogTitle>
          <DialogDescription>For someone who couldn&apos;t scan the QR code. The record is marked &ldquo;manual&rdquo; and logged.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim().length < 2) setResults([]);
            }}
            placeholder="Search by name, email or phone"
            className="pl-9"
            aria-label="Search members"
          />
          {searching && <Spinner className="absolute top-1/2 right-3 -translate-y-1/2 text-brand" />}
        </div>
        <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border empty:hidden">
          {results.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-brand-navy">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">{formatPhone(p.phone)}</p>
              </div>
              <Button size="sm" onClick={() => add(p)} disabled={saving}>
                Mark present
              </Button>
            </li>
          ))}
        </ul>
        {query.trim().length >= 2 && !searching && results.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">No matching members. They may need to register first.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
