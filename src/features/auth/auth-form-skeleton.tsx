import { Skeleton } from "@/components/ui/skeleton";

/** Suspense fallback for the auth forms: same field and button heights, to avoid a layout shift. */
export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading form">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="grid gap-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
