import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck, CalendarDays, HeartHandshake, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, parsePage } from "@/components/admin/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { FollowUpStatusBadge } from "@/components/shared/status-badges";
import { EditMemberDialog } from "@/features/members/edit-member-dialog";
import { can } from "@/lib/auth/permissions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime } from "@/lib/datetime";
import { CONTACT_PERIOD_LABELS, FOLLOW_UP_CONTEXT_LABELS, GENDER_LABELS, REFERRAL_LABELS } from "@/lib/domain/labels";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Member" };

const PAGE_SIZE = 20;

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words text-brand-navy">{children}</dd>
    </div>
  );
}

export default async function MemberDetailPage({ params, searchParams }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const user = await requireCapability("members:view", `/admin/members/${id}`);
  const actor = toActor(user);
  const repo = getRepository();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const canSeeAttendance = can(user.roles, "attendance:view");

  const [member, history] = await Promise.all([
    repo.getMember(actor, id),
    canSeeAttendance ? repo.listAttendance(actor, { personId: id, page, pageSize: PAGE_SIZE }) : null,
  ]);
  if (!member) notFound();

  const name = `${member.firstName} ${member.lastName}`.trim();
  const details = member.firstTimerDetails;

  return (
    <div className="space-y-6">
      <Link href="/admin/members" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All members
      </Link>
      <PageHeader
        title={name}
        description={member.hasAccount ? `Registered ${formatDate(member.createdAt)}` : "Record without a sign-in account"}
        actions={
          can(user.roles, "members:merge") && (
            <EditMemberDialog
              memberId={member.id}
              defaults={{
                firstName: member.firstName,
                lastName: member.lastName,
                phone: member.phone ?? "",
                dateOfBirth: member.dateOfBirth ?? "",
                gender: member.gender ?? "",
              }}
              trigger={
                <Button variant="outline">
                  <Pencil data-icon="inline-start" aria-hidden />
                  Edit details
                </Button>
              }
            />
          )
        }
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-3" aria-label="Attendance summary">
        {history && <StatCard label="Services attended" value={history.total} icon={CalendarCheck} tone="brand" />}
        <StatCard label="First visit" value={formatDate(member.firstSeenAt)} icon={CalendarDays} hint={member.firstSeenAt ? undefined : "Not checked in yet"} />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold text-brand-navy">Registration details</h2>
            {member.hasAccount ? (
              <Badge variant={member.profileComplete ? "success" : "warning"}>
                {member.profileComplete ? "Profile complete" : "Profile incomplete"}
              </Badge>
            ) : (
              <Badge variant="neutral">No account</Badge>
            )}
            {member.firstTimerFlag && <Badge variant="info">Registered as first-timer</Badge>}
          </div>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Detail label="Email">{member.email ?? "—"}</Detail>
            <Detail label="Phone">{formatPhone(member.phone)}</Detail>
            <Detail label="Date of birth">{formatDate(member.dateOfBirth)}</Detail>
            <Detail label="Gender">{member.gender ? GENDER_LABELS[member.gender] : "—"}</Detail>
            {details && (
              <>
                <Detail label="Heard about us through">
                  {REFERRAL_LABELS[details.referralSource]}
                  {details.referralSourceOther && `: ${details.referralSourceOther}`}
                </Detail>
                <Detail label="Best time to contact">{CONTACT_PERIOD_LABELS[details.preferredContactPeriod]}</Detail>
              </>
            )}
          </dl>
        </section>

        {member.followUps && (
          <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
            <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold text-brand-navy">
              <HeartHandshake className="size-4 text-brand" aria-hidden /> Follow-up
            </h2>
            {member.followUps.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">No follow-up records.</p>
            ) : (
              <ul className="divide-y">
                {member.followUps.map((f) => (
                  <li key={f.id}>
                    <Link
                      href={`/admin/follow-up?status=any&service=all&q=${encodeURIComponent(name)}`}
                      className="block space-y-1.5 px-4 py-3 transition-colors hover:bg-muted/50"
                    >
                      <span className="block text-sm font-medium text-brand-navy">{FOLLOW_UP_CONTEXT_LABELS[f.context]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {f.serviceTitle} · {formatDate(f.serviceStartsAt)}
                      </span>
                      <FollowUpStatusBadge status={f.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {history && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-brand-navy">Attendance history</h2>
          {history.items.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No attendance recorded" description="Services this person checks in to will be listed here." />
          ) : (
            <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Service</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Checked in</TableHead>
                    <TableHead className="hidden pr-4 sm:table-cell">Method</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.items.map((a) => (
                    <TableRow key={a.attendanceId}>
                      <TableCell className="pl-4 font-medium text-brand-navy">
                        {a.serviceTitle}
                        {a.firstVisit && (
                          <Badge variant="warning" className="ml-2">
                            First visit
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDate(a.serviceStartsAt)}</TableCell>
                      <TableCell className="tabular whitespace-nowrap">{formatTime(a.checkedInAt)}</TableCell>
                      <TableCell className="hidden pr-4 sm:table-cell">
                        <Badge variant={a.method === "qr" ? "info" : "neutral"}>{a.method === "qr" ? "QR" : "Manual"}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination basePath={`/admin/members/${id}`} params={sp} page={page} pageSize={PAGE_SIZE} total={history.total} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
