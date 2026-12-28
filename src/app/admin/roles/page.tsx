import type { Metadata } from "next";
import { History, ShieldCheck, UserMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { revokeRoleAction } from "@/features/roles/actions";
import { ChangeRoleDialog } from "@/features/roles/change-role-dialog";
import { AssignRoleForm } from "@/features/roles/assign-role-form";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/domain/labels";
import { ADMIN_ROLES } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Roles & access" };

export default async function RolesPage() {
  const user = await requireCapability("roles:manage", "/admin/roles");
  const actor = toActor(user);
  const repo = getRepository();
  const [assignments, audit] = await Promise.all([repo.listRoleAssignments(actor), repo.listAuditLog(actor, 25)]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Roles & access"
        description="Grant the least access each person needs. New members never receive administrative access automatically."
      />

      <section aria-label="Your access" className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Signed in as</p>
          <p className="font-semibold text-brand-navy">
            {user.firstName} {user.lastName}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.roles.map((r) => (
            <Badge key={r} variant={r === "super_admin" ? "warning" : "info"}>
              {ROLE_LABELS[r]}
            </Badge>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <h2 className="border-b px-4 py-3 text-sm font-semibold text-brand-navy">Administrators and their roles</h2>
          {assignments.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No roles assigned" className="m-4" />
          ) : (
            <ul className="divide-y">
              {assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-brand-navy">
                      {a.userName}
                      {a.userId === user.id && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                      <Badge variant={a.role === "super_admin" ? "warning" : "info"}>{ROLE_LABELS[a.role]}</Badge>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.userEmail} · since {formatDate(a.createdAt)}
                      {a.assignedByName && ` · by ${a.assignedByName}`}
                    </p>
                  </div>
                  {/* The database also refuses to remove your own super administrator role. */}
                  {!(a.userId === user.id && a.role === "super_admin") && (
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <ChangeRoleDialog
                        assignmentId={a.id}
                        userName={a.userName}
                        current={a.role}
                        held={assignments.filter((x) => x.userId === a.userId).map((x) => x.role)}
                      />
                      <ActionButton
                        size="sm"
                        variant="ghost"
                        className="shrink-0 text-destructive hover:text-destructive"
                        action={revokeRoleAction.bind(null, a.id)}
                        confirm={{
                          title: `Remove ${ROLE_LABELS[a.role]} role?`,
                          description: `${a.userName} will lose this access immediately. Their member account is not affected.`,
                          confirmLabel: "Remove role",
                          destructive: true,
                        }}
                      >
                        <UserMinus aria-hidden /> Remove
                      </ActionButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="h-fit rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-brand-navy">Assign a role</h2>
          <AssignRoleForm />
        </section>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="mb-4 text-sm font-semibold text-brand-navy">What each role can do</h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ADMIN_ROLES.map((r) => (
            <div key={r}>
              <dt className="text-sm font-medium text-brand-navy">{ROLE_LABELS[r]}</dt>
              <dd className="mt-0.5 text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold text-brand-navy">
          <History className="size-4 text-brand" aria-hidden /> Recent administrative activity
        </h2>
        <ul className="divide-y">
          {audit.map((e) => (
            <li key={e.id} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="text-brand-navy">
                <span className="font-medium">{e.actorName ?? "System"}</span> — {e.summary}
              </span>
              <span className="text-xs text-muted-foreground">{formatDateTime(e.at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
