import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export default function AdminNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="We couldn't find that record"
      description="It may have been removed or merged, or the link may be incomplete."
      action={
        <Button asChild variant="outline">
          <Link href="/admin">Back to administration</Link>
        </Button>
      }
    />
  );
}
