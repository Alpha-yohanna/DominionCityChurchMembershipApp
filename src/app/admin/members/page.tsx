import type { Metadata } from "next";
import Link from "next/link";
import { CopyCheck, GitMerge, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { Pagination, parsePage } from "@/components/admin/pagination";
import { SearchBox } from "@/components/admin/search-box";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { mergeProfilesAction } from "@/features/members/actions";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { MEMBER_CATEGORIES, NEW_MEMBER_DAYS, type MemberCategory } from "@/lib/data/repository";
import { formatDate } from "@/lib/datetime";
import { formatPhone } from "@/lib/phone";
import type { MemberListItem } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Members" };

const PAGE_SIZE = 25;

const CATEGORY_LABELS: Record<MemberCategory, string> = {
  new: `New (${NEW_MEMBER_DAYS} days)`,
  first_timer: "First-timers",
  never_attended: "Not yet attended",
  incomplete: "Profile incomplete",
  no_account: "No account",
};

function pickKeeper(people: MemberListItem[]): MemberListItem {
  return [...people].sort((a, b) => Number(b.hasAccount) - Number(a.hasAccount) || b.attendanceCount - a.attendanceCount)[0];
}

export default async function MembersPage({ searchParams }: PageProps<"/admin/members">) {
  const user = await requireCapability("members:view", "/admin/members");
  const actor = toActor(user);
  const repo = getRepository();
  const sp = await searchParams;
  const now = new Date();
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const category = MEMBER_CATEGORIES.find((c) => c === sp.category);
  const sort = sp.sort === "newest" || category === "new" ? "newest" : "name";
  const page = parsePage(sp.page);
  const canMerge = can(user.roles, "members:merge");

  const [members, duplicates] = await Promise.all([
    repo.listMembers(actor, { search: q, category, sort, page, pageSize: PAGE_SIZE }, now),
    canMerge ? repo.listDuplicateCandidates(actor) : Promise.resolve([]),
  ]);

  const hrefWith = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, category, sort: sp.sort === "newest" ? "newest" : undefined, ...changes })) if (v) next.set(k, v);
    const qs = next.toString();
    return qs ? `/admin/members?${qs}` : "/admin/members";
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Members" description="Everyone the church has a record of. Open a person to see their registration details and attendance history." />

      <section className="space-y-4">
        <FilterTabs
          label="Member category"
          active={category ?? "all"}
          tabs={[
            { key: "all", label: "All members", href: hrefWith({ category: undefined }) },
            ...MEMBER_CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABELS[c], href: hrefWith({ category: c }) })),
          ]}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchBox placeholder="Search by name, email or phone" />
          <p className="flex gap-3 text-sm text-muted-foreground">
            Sort:
            <Link href={hrefWith({ sort: undefined, category: category === "new" ? undefined : category })} className={sort === "name" ? "font-semibold text-brand-navy" : "hover:underline"} aria-current={sort === "name"}>
              Name
            </Link>
            <Link href={hrefWith({ sort: "newest" })} className={sort === "newest" ? "font-semibold text-brand-navy" : "hover:underline"} aria-current={sort === "newest"}>
              Newest
            </Link>
          </p>
        </div>
        {members.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={q || category ? "No matching members" : "No members yet"}
            description={q || category ? "Check the spelling, or choose another category." : "People appear here once they register and verify their email."}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
            <p className="border-b px-4 py-3 text-sm text-muted-foreground">
              <strong className="tabular font-semibold text-brand-navy">{members.total}</strong> {members.total === 1 ? "person" : "people"}
            </p>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="hidden md:table-cell">Email</TableHead>
                    <TableHead className="hidden sm:table-cell">Added</TableHead>
                    <TableHead className="text-right">Services</TableHead>
                    <TableHead className="hidden pr-4 lg:table-cell">Last attended</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.items.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="pl-4">
                        <Link href={`/admin/members/${m.id}`} className="font-medium text-brand-navy hover:text-brand hover:underline">
                          {m.name}
                        </Link>
                        {!m.hasAccount && (
                          <Badge variant="neutral" className="ml-2">
                            No account
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="tabular whitespace-nowrap">{formatPhone(m.phone)}</TableCell>
                      <TableCell className="hidden max-w-56 truncate md:table-cell">{m.email ?? "—"}</TableCell>
                      <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDate(m.createdAt)}</TableCell>
                      <TableCell className="tabular text-right">{m.attendanceCount}</TableCell>
                      <TableCell className="hidden pr-4 whitespace-nowrap lg:table-cell">{formatDate(m.lastAttendedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pagination basePath="/admin/members" params={sp} page={page} pageSize={PAGE_SIZE} total={members.total} />
          </div>
        )}
      </section>

      {canMerge && (
        <section className="space-y-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-brand-navy">
              <CopyCheck className="size-4 text-brand" aria-hidden /> Possible duplicate records
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Records that share an email address or phone number. Nothing is merged automatically — review each one, then
              merge only when you&apos;re sure it&apos;s the same person.
            </p>
          </div>
          {duplicates.length === 0 ? (
            <EmptyState icon={CopyCheck} title="No likely duplicates" description="Records sharing an email or phone number will appear here." />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {duplicates.map((group) => {
                const keeper = pickKeeper(group.people);
                return (
                  <article key={`${group.matchOn}-${group.people.map((p) => p.id).join("-")}`} className="rounded-xl border bg-card p-4 shadow-xs">
                    <Badge variant="warning">Same {group.matchOn === "email" ? "email address" : "phone number"}</Badge>
                    <ul className="mt-3 divide-y">
                      {group.people.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0 text-sm">
                            <p className="font-medium text-brand-navy">
                              {p.name}
                              {p.id === keeper.id && (
                                <Badge variant="success" className="ml-2">
                                  Keep
                                </Badge>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {p.hasAccount ? "Has sign-in account" : "No account"} · {p.attendanceCount} services · {formatPhone(p.phone)}
                              {p.email ? ` · ${p.email}` : ""}
                            </p>
                          </div>
                          {p.id !== keeper.id && !p.hasAccount && (
                            <ActionButton
                              size="sm"
                              variant="outline"
                              action={mergeProfilesAction.bind(null, keeper.id, p.id)}
                              confirm={{
                                title: `Merge into ${keeper.name}'s record?`,
                                description: `Attendance and follow-up history from this record will move to ${keeper.name}'s record, and this record will be retired. Only continue if you have confirmed they are the same person.`,
                                confirmLabel: "Merge records",
                              }}
                            >
                              <GitMerge aria-hidden /> Merge
                            </ActionButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
