import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { FlyerImage } from "@/features/announcements/announcement-card";
import { getLiveAnnouncement } from "@/features/announcements/queries";
import { requireMember } from "@/lib/auth/session";
import { formatLongDate } from "@/lib/datetime";

export const metadata: Metadata = { title: "Announcement" };

export default async function AnnouncementPage({ params }: PageProps<"/announcements/[id]">) {
  const { id } = await params;
  await requireMember(`/announcements/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const announcement = await getLiveAnnouncement(id);
  if (!announcement) notFound();

  return (
    <article className="mx-auto max-w-2xl">
      <Link href="/announcements" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All announcements
      </Link>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
        {announcement.imageUrl && (
          <div className="relative aspect-[4/5] max-h-[70vh] w-full bg-muted sm:aspect-[4/3]">
            <FlyerImage announcement={announcement} sizes="(min-width: 672px) 672px, 100vw" priority />
          </div>
        )}
        <div className="p-5 sm:p-7">
          <p className="text-xs text-muted-foreground">{formatLongDate(announcement.publishAt ?? announcement.createdAt)}</p>
          <h1 className="mt-1.5 font-heading text-2xl leading-tight font-semibold text-brand-navy">{announcement.title}</h1>
          <div className="mt-4 text-[0.95rem] leading-relaxed whitespace-pre-line text-[#344054]">{announcement.description}</div>
        </div>
      </div>
    </article>
  );
}
