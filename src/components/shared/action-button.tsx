"use client";

import { useState, useTransition, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "./spinner";

type Result = { ok: true; message?: string } | { ok: false; error: string };

/**
 * Runs a (bound) server action with pending state, optional confirmation and
 * toast feedback. The server re-checks permissions; hiding this button is UX only.
 */
export function ActionButton({
  action,
  children,
  confirm,
  successMessage,
  refresh = true,
  ...buttonProps
}: {
  action: () => Promise<Result>;
  children: ReactNode;
  confirm?: { title: string; description: string; confirmLabel?: string; destructive?: boolean };
  successMessage?: string;
  refresh?: boolean;
} & Omit<ComponentProps<typeof Button>, "onClick" | "children">) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function run() {
    startTransition(async () => {
      try {
        const res = await action();
        if (res.ok) {
          toast.success(res.message ?? successMessage ?? "Done");
          setOpen(false);
          if (refresh) router.refresh();
        } else {
          toast.error(res.error);
        }
      } catch {
        toast.error("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  if (!confirm) {
    return (
      <Button {...buttonProps} onClick={run} disabled={pending || buttonProps.disabled}>
        {pending && <Spinner />}
        {children}
      </Button>
    );
  }

  return (
    <>
      <Button {...buttonProps} onClick={() => setOpen(true)} disabled={pending || buttonProps.disabled}>
        {children}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirm.title}</DialogTitle>
            <DialogDescription>{confirm.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              onClick={run}
              disabled={pending}
              className={confirm.destructive ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
            >
              {pending && <Spinner />}
              {confirm.confirmLabel ?? "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
