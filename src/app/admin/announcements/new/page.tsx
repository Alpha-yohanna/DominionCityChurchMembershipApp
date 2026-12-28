import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { AnnouncementForm } from "@/features/announcements/announcement-form";
import { requireCapability } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewAnnouncementPage() {
  await requireCapability("announcements:manage", "/admin/announcements/new");
  return (
    <div className="space-y-6">
      <Link href="/admin/announcements" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All announcements
      </Link>
      <PageHeader title="New announcement" />
      <AnnouncementForm />
    </div>
  );
}
