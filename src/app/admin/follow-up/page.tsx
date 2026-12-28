import type { Metadata } from "next";
import { CheckCheck, ClipboardList, HeartHandshake, UserRoundX } from "lucide-react";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { SearchBox } from "@/components/admin/search-box";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { CaseRow } from "@/features/follow-up/case-sheet";
import { FollowUpFilters } from "@/features/follow-up/filters";
import { serviceLabel } from "@/features/services/format";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import type { FollowUpFilters as Filters } from "@/lib/data/repository";
import { getRepository } from "@/lib/data";
import { FOLLOW_UP_STATUSES, type FollowUpContext, type FollowUpStatus } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Follow-up" };

const TABS: Array<{ key: FollowUpContext | "all"; label: string }> = [
  { key: "all", label: "All cases" },
  { key: "first_visit", label: "First-time attendees" },
  { key: "not_present", label: "Previous-service attendees not present" },
];

export default async function FollowUpPage({ searchParams }: PageProps<"/admin/follow-up">) {
  const user = await requireCapability("followup:work", "/admin/follow-up");
  const actor = toActor(user);
  const repo = getRepository();
  const sp = await searchParams;
  const isManager = can(user.roles, "followup:manage");
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  const context = str("context") === "first_visit" || str("context") === "not_present" ? (str("context") as FollowUpContext) : undefined;
  const statusParam = str("status");
  const status: Filters["status"] =
    statusParam === "any" ? undefined : FOLLOW_UP_STATUSES.includes(statusParam as FollowUpStatus) ? (statusParam as FollowUpStatus) : "open";

  const filters: Filters = {
    context,
    status,
    search: str("q")?.slice(0, 80),
    serviceId: isManager && str("service") !== "all" ? str("service") : undefined,
    assigneeId: isManager ? str("assignee") : undefined,
  };

  const [cases, staff, services, counts] = await Promise.all([
    repo.listFollowUpCases(actor, filters),
    isManager ? repo.listFollowUpStaff(actor) : Promise.resolve([]),
    isManager ? repo.listServices(actor, { to: new Date().toISOString(), limit: 30 }) : Promise.resolve([]),
    repo.getFollowUpCounts(actor),
  ]);

  const tabHref = (key: string) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "context") next.set(k, v);
    if (key !== "all") next.set("context", key);
    const qs = next.toString();
    return `/admin/follow-up${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isManager ? "Follow-up workspace" : "My follow-up assignments"}
        description={
          isManager
            ? "Welcome first-time attendees and check in on people who were missed. Assign cases and track every contact."
            : "People assigned to you for a welcome call or check-in. Only the details you need are shown."
        }
      />

      <section aria-label="Follow-up progress" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Outstanding" value={counts.open} icon={HeartHandshake} tone="warning" hint="Still to be completed" />
        {isManager && (
          <StatCard label="Unassigned" value={counts.unassigned} icon={UserRoundX} hint="Need a volunteer" href="/admin/follow-up?assignee=unassigned" />
        )}
        <StatCard label="Closed" value={counts.completed} icon={CheckCheck} tone="success" hint="Completed, or asked for no contact" />
        <StatCard label="All records" value={counts.total} icon={ClipboardList} href="/admin/follow-up?status=any" />
      </section>

      <FilterTabs label="Case type" active={context ?? "all"} tabs={TABS.map((t) => ({ ...t, href: tabHref(t.key) }))} />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FollowUpFilters
          isManager={isManager}
          staff={staff}
          services={services.map((s) => ({ id: s.id, label: serviceLabel(s) }))}
        />
        <SearchBox placeholder="Search name or phone" />
      </div>

      {cases.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title={counts.total === 0 && isManager ? "No follow-up records yet" : isManager ? "No cases match these filters" : "Nothing assigned to you right now"}
          description={counts.total === 0 && isManager ? "A case opens automatically when someone checks in for the first time. You can also open cases for people who missed a service from the Overview page." : isManager ? "Try a different status or service." : "When a coordinator assigns someone to you, they'll appear here."}
        />
      ) : (
        <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <p className="border-b px-4 py-3 text-sm text-muted-foreground">
            <strong className="tabular font-semibold text-brand-navy">{cases.length}</strong> case{cases.length === 1 ? "" : "s"}
          </p>
          <ul className="divide-y">
            {cases.map((c) => (
              <li key={c.id}>
                <CaseRow item={c} isManager={isManager} staff={staff} canViewMember={can(user.roles, "members:view")} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
