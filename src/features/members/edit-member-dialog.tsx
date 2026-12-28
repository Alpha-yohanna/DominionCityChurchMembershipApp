"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { GENDER_LABELS } from "@/lib/domain/labels";
import { GENDERS } from "@/lib/domain/types";
import { memberEditSchema, type MemberEditInput } from "@/lib/validation/admin";
import { updateMemberAction } from "./actions";

/** Select items can't have an empty value, so "not recorded" needs its own. */
const UNKNOWN = "unknown";

export function EditMemberDialog({ memberId, defaults, trigger }: { memberId: string; defaults: MemberEditInput; trigger: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<MemberEditInput>({ resolver: zodResolver(memberEditSchema), defaultValues: defaults });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      try {
        const res = await updateMemberAction(memberId, values);
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          setOpen(false);
          router.refresh();
          return;
        }
        setFormError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof MemberEditInput, { message: m });
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          form.reset(defaults);
          setFormError(null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit member details</DialogTitle>
          <DialogDescription>Changes are logged. The email address can&apos;t be edited here because it is used to sign in.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="member-first" label="First name" error={errors.firstName?.message}>
              <Input {...fieldA11y("member-first", errors.firstName?.message)} autoComplete="off" {...form.register("firstName")} />
            </FormField>
            <FormField htmlFor="member-last" label="Last name" error={errors.lastName?.message}>
              <Input {...fieldA11y("member-last", errors.lastName?.message)} autoComplete="off" {...form.register("lastName")} />
            </FormField>
          </div>
          <FormField htmlFor="member-phone" label="Phone number" error={errors.phone?.message}>
            <Input {...fieldA11y("member-phone", errors.phone?.message)} type="tel" autoComplete="off" {...form.register("phone")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="member-dob" label="Date of birth" error={errors.dateOfBirth?.message}>
              <Input {...fieldA11y("member-dob", errors.dateOfBirth?.message)} type="date" {...form.register("dateOfBirth")} />
            </FormField>
            <FormField htmlFor="member-gender" label="Gender" error={errors.gender?.message}>
              <Controller
                control={form.control}
                name="gender"
                render={({ field }) => (
                  <Select value={field.value || UNKNOWN} onValueChange={(v) => field.onChange(v === UNKNOWN ? "" : v)}>
                    <SelectTrigger id="member-gender" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNKNOWN}>Not recorded</SelectItem>
                      {GENDERS.map((g) => (
                        <SelectItem key={g} value={g}>
                          {GENDER_LABELS[g]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !isDirty}>
              {pending && <Spinner />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
