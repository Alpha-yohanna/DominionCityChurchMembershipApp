import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { VisibilityBadge } from "@/components/shared/status-badges";
import { AnnouncementForm } from "@/features/announcements/announcement-form";
import { requireCapability, toActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { toLocalParts } from "@/lib/datetime";
import { getAnnouncementVisibility } from "@/lib/domain/rules";

export const metadata: Metadata = { title: "Edit announcement" };

export default async function EditAnnouncementPage({ params }: PageProps<"/admin/announcements/[id]">) {
  const { id } = await params;
  const user = await requireCapability("announcements:manage", `/admin/announcements/${id}`);
  const a = await getRepository().getAnnouncement(toActor(user), id);
  if (!a) notFound();

  const publish = a.publishAt ? toLocalParts(a.publishAt) : null;
  const expiry = a.expiresAt ? toLocalParts(a.expiresAt) : null;
  // Already-published items keep their original publish time when edited.
  const publishMode = a.status === "published" && publish ? "schedule" : "draft";

  return (
    <div className="space-y-6">
      <Link href="/admin/announcements" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All announcements
      </Link>
      <PageHeader title="Edit announcement" actions={<VisibilityBadge visibility={getAnnouncementVisibility(a, new Date())} />} />
      <AnnouncementForm
        id={a.id}
        currentImageUrl={a.imageUrl}
        defaults={{
          title: a.title,
          description: a.description,
          publishMode,
          publishDate: publish?.date ?? "",
          publishTime: publish?.time ?? "",
          expiryDate: expiry?.date ?? "",
          expiryTime: expiry?.time ?? "",
        }}
      />
    </div>
  );
}
