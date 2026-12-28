"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { CheckCheck, ChevronRight, Phone } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ActionButton } from "@/components/shared/action-button";
import { FollowUpStatusBadge } from "@/components/shared/status-badges";
import { FormField } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { formatDate, formatDateTime } from "@/lib/datetime";
import {
  ACTIVITY_TYPE_LABELS,
  CONTACT_PERIOD_LABELS,
  FOLLOW_UP_CONTEXT_LABELS,
  OUTCOME_LABELS,
  REFERRAL_LABELS,
} from "@/lib/domain/labels";
import { isFollowUpOpen } from "@/lib/domain/rules";
import {
  FOLLOW_UP_ACTIVITY_TYPES,
  FOLLOW_UP_OUTCOMES,
  type FollowUpActivity,
  type FollowUpActivityType,
  type FollowUpCase,
  type FollowUpOutcome,
  type StaffMember,
} from "@/lib/domain/types";
import { formatPhone } from "@/lib/phone";
import { assignFollowUpAction, completeFollowUpAction, getActivitiesAction, recordActivityAction } from "./actions";

export function CaseRow({
  item,
  isManager,
  staff,
  canViewMember,
}: {
  item: FollowUpCase;
  isManager: boolean;
  staff: StaffMember[];
  canViewMember: boolean;
}) {
  return (
    <CaseSheet item={item} isManager={isManager} staff={staff} canViewMember={canViewMember}>
      <button
        type="button"
        className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium text-brand-navy">
            {item.personName}
            <Badge variant={item.context === "first_visit" ? "warning" : "info"}>
              {item.context === "first_visit" ? "First visit" : "Not present"}
            </Badge>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatPhone(item.phone)}
            {item.preferredContactPeriod && ` · prefers ${CONTACT_PERIOD_LABELS[item.preferredContactPeriod].toLowerCase()}`}
            {` · ${formatDate(item.serviceStartsAt)}`}
          </p>
        </div>
        <div className="hidden shrink-0 text-right text-xs text-muted-foreground sm:block">
          {item.assignedToName ?? <span className="text-warning">Unassigned</span>}
        </div>
        <FollowUpStatusBadge status={item.status} />
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </CaseSheet>
  );
}

function CaseSheet({
  item,
  isManager,
  staff,
  canViewMember,
  children,
}: {
  item: FollowUpCase;
  isManager: boolean;
  staff: StaffMember[];
  canViewMember: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<FollowUpActivity[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [activityType, setActivityType] = useState<FollowUpActivityType>("call");
  const [outcome, setOutcome] = useState<FollowUpOutcome>("reached");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState(item.assignedToId ?? "");
  const [pending, startTransition] = useTransition();
  const caseOpen = isFollowUpOpen(item.status);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getActivitiesAction(item.id)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setHistory(res.data ?? []);
        else setHistoryError(true);
      })
      .catch(() => !cancelled && setHistoryError(true));
    return () => {
      cancelled = true;
    };
  }, [open, item.id, item.status]);

  function run(fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>, after?: () => void) {
    startTransition(async () => {
      try {
        const res = await fn();
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          after?.();
          router.refresh();
        } else toast.error(res.error);
      } catch {
        toast.error("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setHistory(null);
          setHistoryError(false);
        }
      }}
    >
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="font-heading text-xl text-brand-navy">{item.personName}</SheetTitle>
          <SheetDescription>{FOLLOW_UP_CONTEXT_LABELS[item.context]}</SheetDescription>
          {canViewMember && (
            <Link href={`/admin/members/${item.personId}`} className="text-sm font-medium text-brand hover:underline">
              View member profile
            </Link>
          )}
        </SheetHeader>

        <div className="space-y-6 px-4 pb-8">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Phone</dt>
              <dd className="mt-0.5 flex items-center justify-between gap-2">
                <span className="tabular font-medium text-brand-navy">{formatPhone(item.phone)}</span>
                {item.phone && (
                  <Button asChild size="sm" variant="outline">
                    <a href={`tel:${item.phone}`}>
                      <Phone aria-hidden /> Call
                    </a>
                  </Button>
                )}
              </dd>
            </div>
            {item.email && (
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-0.5 truncate font-medium text-brand-navy">{item.email}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted-foreground">Best time to contact</dt>
              <dd className="mt-0.5 font-medium text-brand-navy">
                {item.preferredContactPeriod ? CONTACT_PERIOD_LABELS[item.preferredContactPeriod] : "Not given"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd className="mt-0.5">
                <FollowUpStatusBadge status={item.status} />
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Service</dt>
              <dd className="mt-0.5 font-medium text-brand-navy">
                {item.serviceTitle} · {formatDate(item.serviceStartsAt)}
              </dd>
            </div>
            {isManager && item.referralSource && (
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Heard about us through</dt>
                <dd className="mt-0.5 font-medium text-brand-navy">{REFERRAL_LABELS[item.referralSource]}</dd>
              </div>
            )}
          </dl>

          {isManager && caseOpen && (
            <section className="space-y-2 rounded-lg border p-3.5">
              <h3 className="text-sm font-semibold text-brand-navy">Assign to a volunteer</h3>
              <div className="flex gap-2">
                <Select value={assignee} onValueChange={setAssignee}>
                  <SelectTrigger className="flex-1" aria-label="Volunteer">
                    <SelectValue placeholder="Choose a volunteer" />
                  </SelectTrigger>
                  <SelectContent>
                    {staff.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  disabled={pending || !assignee || assignee === item.assignedToId}
                  onClick={() => run(() => assignFollowUpAction(item.id, assignee))}
                >
                  Assign
                </Button>
              </div>
            </section>
          )}

          {caseOpen && (
            <section className="space-y-3 rounded-lg border p-3.5">
              <h3 className="text-sm font-semibold text-brand-navy">Record a contact attempt</h3>
              <div className="grid grid-cols-2 gap-2">
                <Select value={activityType} onValueChange={(v) => setActivityType(v as FollowUpActivityType)}>
                  <SelectTrigger aria-label="Contact method" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FOLLOW_UP_ACTIVITY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ACTIVITY_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={outcome} onValueChange={(v) => setOutcome(v as FollowUpOutcome)}>
                  <SelectTrigger aria-label="Outcome" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FOLLOW_UP_OUTCOMES.map((o) => (
                      <SelectItem key={o} value={o}>
                        {OUTCOME_LABELS[o]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FormField
                htmlFor={`note-${item.id}`}
                label="Note"
                optional
                hint={`${note.length}/280 · Operational notes only. Never record prayer requests, counselling or sensitive personal matters here.`}
              >
                <Textarea
                  id={`note-${item.id}`}
                  value={note}
                  maxLength={280}
                  rows={3}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Asked to call back on Saturday morning"
                />
              </FormField>
              <div className="flex flex-wrap justify-between gap-2">
                <ActionButton
                  variant="ghost"
                  disabled={pending}
                  action={completeFollowUpAction.bind(null, item.id)}
                  confirm={{
                    title: "Mark this follow-up as completed?",
                    description: `No more contact can be recorded on this case for ${item.personName} afterwards. The history is kept.`,
                    confirmLabel: "Mark completed",
                  }}
                >
                  <CheckCheck aria-hidden /> Mark completed
                </ActionButton>
                <Button
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => recordActivityAction({ caseId: item.id, activityType, outcome, note: note.trim() || undefined }),
                      () => setNote(""),
                    )
                  }
                >
                  {pending && <Spinner />}
                  Save
                </Button>
              </div>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-sm font-semibold text-brand-navy">History</h3>
            {historyError ? (
              <p className="text-sm text-destructive">Couldn&apos;t load history. Close and reopen to retry.</p>
            ) : history === null ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No contact recorded yet.</p>
            ) : (
              <ol className="space-y-3 border-l pl-4">
                {history.map((h) => (
                  <li key={h.id} className="relative text-sm">
                    <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-brand" aria-hidden />
                    <p className="font-medium text-brand-navy">
                      {ACTIVITY_TYPE_LABELS[h.activityType]} · {OUTCOME_LABELS[h.outcome]}
                    </p>
                    {h.note && <p className="mt-0.5 text-muted-foreground">{h.note}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {h.actorName} · {formatDateTime(h.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
