import type { Metadata } from "next";
import Link from "next/link";
import { Archive, EyeOff, Megaphone, Pencil, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { VisibilityBadge } from "@/components/shared/status-badges";
import { setAnnouncementStatusAction } from "@/features/announcements/actions";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/datetime";
import { ANNOUNCEMENT_VISIBILITY_LABELS } from "@/lib/domain/labels";
import { getAnnouncementVisibility } from "@/lib/domain/rules";
import type { AnnouncementVisibility } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Announcements" };

const FILTERS: AnnouncementVisibility[] = ["live", "scheduled", "draft", "expired", "archived"];

export default async function AnnouncementsAdminPage({ searchParams }: PageProps<"/admin/announcements">) {
  const user = await requireCapability("announcements:manage", "/admin/announcements");
  const sp = await searchParams;
  const all = await getRepository().listAllAnnouncements(toActor(user));
  const now = new Date();
  const rows = all.map((a) => ({ a, visibility: getAnnouncementVisibility(a, now) }));
  const filter = FILTERS.find((f) => f === sp.show);
  const items = filter ? rows.filter((r) => r.visibility === filter) : rows;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & flyers"
        description="Shown inside the app only, between their publish and expiry dates. Nothing is sent by email, SMS or WhatsApp."
        actions={
          <Button asChild>
            <Link href="/admin/announcements/new">
              <Plus data-icon="inline-start" aria-hidden />
              New announcement
            </Link>
          </Button>
        }
      />

      {all.length > 0 && (
        <FilterTabs
          label="Announcement status"
          active={filter ?? "all"}
          tabs={[
            { key: "all", label: "All", href: "/admin/announcements", count: all.length },
            ...FILTERS.map((f) => ({
              key: f,
              label: ANNOUNCEMENT_VISIBILITY_LABELS[f],
              href: `/admin/announcements?show=${f}`,
              count: rows.filter((r) => r.visibility === f).length,
            })),
          ]}
        />
      )}

      {all.length > 0 && items.length === 0 ? (
        <EmptyState icon={Megaphone} title="Nothing with this status" description="Choose another status above." />
      ) : items.length === 0 ? (
        <EmptyState icon={Megaphone} title="No announcements yet" description="Create one to share news, programmes and weekly flyers with members." />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
          {items.map(({ a, visibility }) => {
            return (
              <li key={a.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-brand-navy">{a.title}</p>
                    <VisibilityBadge visibility={visibility} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {a.publishAt ? `${visibility === "scheduled" ? "Goes live" : "Published"} ${formatDateTime(a.publishAt)}` : "Not published"}
                    {a.expiresAt && ` · ${visibility === "expired" ? "Expired" : "Expires"} ${formatDateTime(a.expiresAt)}`}
                    {a.imageUrl && " · Has flyer"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/admin/announcements/${a.id}`}>
                      <Pencil aria-hidden /> Edit
                    </Link>
                  </Button>
                  {(visibility === "draft" || visibility === "archived") && (
                    <ActionButton
                      size="sm"
                      variant="outline"
                      action={setAnnouncementStatusAction.bind(null, a.id, "published")}
                      confirm={{
                        title: "Publish this announcement?",
                        description:
                          a.publishAt && Date.parse(a.publishAt) > now.getTime()
                            ? `Members will see it in the app from ${formatDateTime(a.publishAt)}.`
                            : "Members will see it in the app straight away.",
                        confirmLabel: "Publish",
                      }}
                    >
                      <Send aria-hidden /> Publish
                    </ActionButton>
                  )}
                  {(visibility === "live" || visibility === "scheduled") && (
                    <ActionButton size="sm" variant="ghost" action={setAnnouncementStatusAction.bind(null, a.id, "draft")}>
                      <EyeOff aria-hidden /> Unpublish
                    </ActionButton>
                  )}
                  {visibility !== "archived" && (
                    <ActionButton
                      size="sm"
                      variant="ghost"
                      action={setAnnouncementStatusAction.bind(null, a.id, "archived")}
                      confirm={{ title: "Archive this announcement?", description: "It will be hidden from members and kept in your history." }}
                    >
                      <Archive aria-hidden /> Archive
                    </ActionButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
