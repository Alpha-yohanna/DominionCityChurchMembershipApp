"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/domain/labels";
import { ADMIN_ROLES, type AdminRole } from "@/lib/domain/types";
import { changeRoleAction } from "./actions";

export function ChangeRoleDialog({
  assignmentId,
  userName,
  current,
  held,
}: {
  assignmentId: string;
  userName: string;
  current: AdminRole;
  /** Every role this person already has; those can't be chosen again. */
  held: AdminRole[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<AdminRole | "">("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const options = ADMIN_ROLES.filter((r) => !held.includes(r));

  function save() {
    if (!role) return;
    startTransition(async () => {
      setError(null);
      try {
        const res = await changeRoleAction({ assignmentId, role });
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          setOpen(false);
        } else setError(res.error);
        router.refresh();
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  if (options.length === 0) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setRole("");
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <UserCog aria-hidden /> Change
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change role for {userName}</DialogTitle>
          <DialogDescription>
            Replaces {ROLE_LABELS[current]} with the role you choose. It takes effect immediately and is logged.
          </DialogDescription>
        </DialogHeader>
        {error && <FormAlert>{error}</FormAlert>}
        <FormField htmlFor="change-role" label="New role" hint={role ? ROLE_DESCRIPTIONS[role] : undefined}>
          <Select value={role} onValueChange={(v) => setRole(v as AdminRole)}>
            <SelectTrigger id="change-role" className="w-full">
              <SelectValue placeholder="Choose a role" />
            </SelectTrigger>
            <SelectContent>
              {options.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {role === "super_admin" && (
          <FormAlert tone="info">A Super Administrator can see all member data and change everyone&apos;s access, including yours.</FormAlert>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !role}>
            {pending && <Spinner />}
            Change role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
