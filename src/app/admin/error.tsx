"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Keeps the admin navigation on screen when one page fails to load its data. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div role="alert" className="flex flex-col items-center rounded-xl border bg-card px-6 py-16 text-center shadow-xs">
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-full bg-danger-soft text-destructive">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <h1 className="font-heading text-xl font-semibold text-brand-navy">This page couldn&apos;t load its data</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The database didn&apos;t answer as expected. Nothing has been changed. Try again, and if it keeps happening share the
        reference below with whoever looks after the app.
      </p>
      {digest && <p className="mt-3 font-mono text-xs text-muted-foreground">Reference: {digest}</p>}
      <Button onClick={() => retry()} className="mt-6">
        <RotateCcw data-icon="inline-start" aria-hidden />
        Try again
      </Button>
    </div>
  );
}
