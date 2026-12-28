import type { Metadata } from "next";
import { Suspense } from "react";
import { Megaphone } from "lucide-react";
import { ChurchLocation } from "@/components/church/church-location";
import { SundayServiceSchedule } from "@/components/church/sunday-service-schedule";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AnnouncementCard } from "@/features/announcements/announcement-card";
import { getLiveAnnouncements } from "@/features/announcements/queries";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Church announcements" };

const MAX_SHOWN = 60;

// Not async: the permanent church information shows at once and never waits for announcements.
export default function AnnouncementsPage() {
  return (
    <div className="space-y-10">
      <PageHeader
        title="Church Announcements & Updates"
        description="Service times, programmes and news from the Dominion City Ado Road family."
      />
      <SundayServiceSchedule />
      <section aria-labelledby="latest-heading">
        <h2 id="latest-heading" className="mb-4 font-heading text-xl font-semibold text-brand-navy">
          Latest announcements
        </h2>
        <Suspense fallback={<FeedSkeleton />}>
          <LatestAnnouncements />
        </Suspense>
      </section>
      <ChurchLocation />
    </div>
  );
}

async function LatestAnnouncements() {
  await requireMember("/announcements");
  const announcements = await getLiveAnnouncements(MAX_SHOWN);
  if (announcements.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title="No announcements right now"
        description="New updates and programme flyers will appear here."
      />
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {announcements.map((a) => (
        <AnnouncementCard key={a.id} announcement={a} />
      ))}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading announcements">
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="hidden h-64 rounded-xl lg:block" />
    </div>
  );
}
