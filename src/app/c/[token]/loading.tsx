import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card" aria-busy="true" aria-label="Loading service">
      <Skeleton className="h-28 rounded-none" />
      <div className="space-y-3 p-6">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-6 h-14 w-full" />
      </div>
    </div>
  );
}
