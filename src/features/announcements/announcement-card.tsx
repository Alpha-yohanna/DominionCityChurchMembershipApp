import Image from "next/image";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { formatDate } from "@/lib/datetime";
import type { Announcement } from "@/lib/domain/types";

export function FlyerImage({ announcement, sizes, priority }: { announcement: Announcement; sizes: string; priority?: boolean }) {
  if (!announcement.imageUrl) {
    return (
      <div className="flex size-full items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100">
        <Megaphone className="size-8 text-brand/40" aria-hidden />
      </div>
    );
  }
  return (
    <Image
      src={announcement.imageUrl}
      alt={`Flyer: ${announcement.title}`}
      fill
      sizes={sizes}
      priority={priority}
      className="object-cover"
    />
  );
}

export function AnnouncementCard({ announcement }: { announcement: Announcement }) {
  return (
    <Link
      href={`/announcements/${announcement.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-muted">
        <FlyerImage announcement={announcement} sizes="(min-width: 768px) 360px, 100vw" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-muted-foreground">{formatDate(announcement.publishAt ?? announcement.createdAt)}</p>
        <h3 className="mt-1 font-semibold text-brand-navy group-hover:text-brand">{announcement.title}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{announcement.description}</p>
      </div>
    </Link>
  );
}
