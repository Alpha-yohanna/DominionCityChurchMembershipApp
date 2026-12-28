"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/domain/labels";
import { ADMIN_ROLES } from "@/lib/domain/types";
import { assignRoleSchema } from "@/lib/validation/admin";
import { assignRoleAction } from "./actions";

type Values = z.input<typeof assignRoleSchema>;

export function AssignRoleForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(assignRoleSchema), defaultValues: { email: "", role: "follow_up_volunteer" } });
  const { errors } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });

  const [confirming, setConfirming] = useState<Values | null>(null);

  const onSubmit = form.handleSubmit((values) => (values.role === "super_admin" ? setConfirming(values) : save(values)));

  function save(values: Values) {
    startTransition(async () => {
      setFormError(null);
      try {
        const res = await assignRoleAction(values);
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          form.reset({ email: "", role: values.role });
          router.refresh();
        } else setFormError(res.error);
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
      setConfirming(null);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField htmlFor="role-email" label="Member's email" error={errors.email?.message} hint="They must already have a verified account.">
        <Input {...fieldA11y("role-email", errors.email?.message)} type="email" autoComplete="off" {...form.register("email")} />
      </FormField>
      <FormField htmlFor="role-role" label="Role" hint={ROLE_DESCRIPTIONS[role]}>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="role-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ADMIN_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Spinner />}
        Assign role
      </Button>
      <Dialog open={confirming !== null} onOpenChange={(o) => !o && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Give full administrative access?</DialogTitle>
            <DialogDescription>
              {confirming?.email} will be able to see all member data and change everyone&apos;s access, including yours.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(null)} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" onClick={() => confirming && save(confirming)} disabled={pending}>
              {pending && <Spinner />}
              Make Super Administrator
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
