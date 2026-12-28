"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Generic error boundary: never shows raw error details to members. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-full bg-danger-soft text-destructive">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <h1 className="font-heading text-2xl font-semibold text-brand-navy">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        This may be a connection problem. Please try again — your information has not been lost.
      </p>
      <Button onClick={reset} className="mt-6">
        <RotateCcw data-icon="inline-start" aria-hidden />
        Try again
      </Button>
    </main>
  );
}
