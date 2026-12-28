"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { signOutAction } from "@/features/auth/actions";
import { cn } from "cn";

export function SignOutButton({ className, asMenuItem = false }: { className?: string; asMenuItem?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const res = await signOutAction();
            router.replace(res.ok ? res.data!.redirectTo : "/sign-in");
            router.refresh();
          } catch {
            toast.error("Couldn't sign out. Check your connection and try again.");
          }
        })
      }
      className={cn(
        "inline-flex items-center gap-2 text-sm disabled:opacity-60",
        asMenuItem && "w-full rounded-md px-2 py-1.5 text-left hover:bg-muted",
        className,
      )}
    >
      <LogOut className="size-4" aria-hidden />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
