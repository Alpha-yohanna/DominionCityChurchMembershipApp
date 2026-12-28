"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { SERVICE_TYPE_LABELS } from "@/lib/domain/labels";
import { SERVICE_TYPES } from "@/lib/domain/types";
import { serviceFormSchema } from "@/lib/validation/admin";
import { createServiceAction, updateServiceAction } from "./actions";

type Values = z.input<typeof serviceFormSchema>;

function shift(time: string, minutes: number): string {
  const total = Math.min(23 * 60 + 59, Math.max(0, Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function ServiceFormDialog({
  trigger,
  serviceId,
  defaults,
}: {
  trigger: ReactNode;
  serviceId?: string;
  defaults?: Values;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: defaults ?? {
      title: "",
      serviceType: "special",
      date: "",
      startTime: "08:00",
      endTime: "11:00",
      checkinOpensTime: "07:00",
      checkinClosesTime: "10:30",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = serviceId ? await updateServiceAction(serviceId, values) : await createServiceAction(values);
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          setOpen(false);
          if (!serviceId && res.data) router.push(`/admin/services/${res.data.id}`);
          else router.refresh();
          return;
        }
        setFormError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof Values, { message: m });
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          form.reset(defaults ?? form.getValues());
          setFormError(null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{serviceId ? "Edit service" : "New service"}</DialogTitle>
          <DialogDescription>Times are in church local time (WAT). Check-in is only accepted inside the window.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <FormField htmlFor="title" label="Title" error={errors.title?.message}>
            <Input {...fieldA11y("title", errors.title?.message)} placeholder="e.g. Thanksgiving Service" {...form.register("title")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="serviceType" label="Type" error={errors.serviceType?.message}>
              <Controller
                control={form.control}
                name="serviceType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="serviceType" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SERVICE_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {SERVICE_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField htmlFor="date" label="Date" error={errors.date?.message}>
              <Input {...fieldA11y("date", errors.date?.message)} type="date" {...form.register("date")} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField htmlFor="startTime" label="Starts" error={errors.startTime?.message}>
              <Input
                {...fieldA11y("startTime", errors.startTime?.message)}
                type="time"
                {...form.register("startTime", {
                  onChange: (e) => {
                    if (serviceId) return;
                    const t = e.target.value as string;
                    if (!/^\d{2}:\d{2}$/.test(t)) return;
                    form.setValue("endTime", shift(t, 180));
                    form.setValue("checkinOpensTime", shift(t, -60));
                    form.setValue("checkinClosesTime", shift(t, 150));
                  },
                })}
              />
            </FormField>
            <FormField htmlFor="endTime" label="Ends" error={errors.endTime?.message}>
              <Input {...fieldA11y("endTime", errors.endTime?.message)} type="time" {...form.register("endTime")} />
            </FormField>
          </div>
          <fieldset className="rounded-lg border bg-muted/40 p-3.5">
            <legend className="px-1 text-xs font-semibold text-brand-navy">Check-in window</legend>
            <div className="grid grid-cols-2 gap-4">
              <FormField htmlFor="checkinOpensTime" label="Opens" error={errors.checkinOpensTime?.message}>
                <Input {...fieldA11y("checkinOpensTime", errors.checkinOpensTime?.message)} type="time" {...form.register("checkinOpensTime")} />
              </FormField>
              <FormField htmlFor="checkinClosesTime" label="Closes" error={errors.checkinClosesTime?.message}>
                <Input {...fieldA11y("checkinClosesTime", errors.checkinClosesTime?.message)} type="time" {...form.register("checkinClosesTime")} />
              </FormField>
            </div>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              {serviceId ? "Save changes" : "Create service"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
