"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, Plus } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { SERVICE_TYPE_LABELS, WEEKDAY_LABELS } from "@/lib/domain/labels";
import { SERVICE_TYPES } from "@/lib/domain/types";
import { scheduleFormSchema } from "@/lib/validation/admin";
import { createScheduleAction, generateServicesAction } from "./actions";

type Values = z.input<typeof scheduleFormSchema>;

export function NewScheduleDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      title: "",
      serviceType: "sunday",
      weekday: 0,
      startTime: "08:00",
      durationMinutes: 180,
      checkinOpensMinutesBefore: 60,
      checkinClosesMinutesAfter: 150,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      setFormError(null);
      try {
        const res = await createScheduleAction(values);
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          setOpen(false);
          form.reset();
          router.refresh();
        } else {
          setFormError(res.error);
        }
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    }),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus data-icon="inline-start" aria-hidden />
          New schedule
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New recurring schedule</DialogTitle>
          <DialogDescription>A weekly pattern used to generate upcoming services. Times are in WAT.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <FormField htmlFor="s-title" label="Title" error={errors.title?.message}>
            <Input {...fieldA11y("s-title", errors.title?.message)} placeholder="e.g. Sunday Celebration Service" {...form.register("title")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="s-type" label="Type">
              <Controller
                control={form.control}
                name="serviceType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="s-type" className="w-full">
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
            <FormField htmlFor="s-weekday" label="Day">
              <Controller
                control={form.control}
                name="weekday"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger id="s-weekday" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEKDAY_LABELS.map((d, i) => (
                        <SelectItem key={d} value={String(i)}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField htmlFor="s-start" label="Start time" error={errors.startTime?.message}>
              <Input {...fieldA11y("s-start", errors.startTime?.message)} type="time" {...form.register("startTime")} />
            </FormField>
            <FormField htmlFor="s-duration" label="Duration (minutes)" error={errors.durationMinutes?.message}>
              <Input {...fieldA11y("s-duration", errors.durationMinutes?.message)} type="number" inputMode="numeric" {...form.register("durationMinutes")} />
            </FormField>
            <FormField htmlFor="s-open" label="Check-in opens (min before)" error={errors.checkinOpensMinutesBefore?.message}>
              <Input {...fieldA11y("s-open", errors.checkinOpensMinutesBefore?.message)} type="number" inputMode="numeric" {...form.register("checkinOpensMinutesBefore")} />
            </FormField>
            <FormField htmlFor="s-close" label="Check-in closes (min after start)" error={errors.checkinClosesMinutesAfter?.message}>
              <Input {...fieldA11y("s-close", errors.checkinClosesMinutesAfter?.message)} type="number" inputMode="numeric" {...form.register("checkinClosesMinutesAfter")} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              Add schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GenerateServicesForm() {
  const router = useRouter();
  const [weeks, setWeeks] = useState("4");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={weeks} onValueChange={setWeeks}>
        <SelectTrigger className="w-36" aria-label="Number of weeks">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[1, 2, 4, 6, 8, 12].map((w) => (
            <SelectItem key={w} value={String(w)}>
              Next {w} week{w === 1 ? "" : "s"}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              const res = await generateServicesAction(Number(weeks));
              if (res.ok) {
                toast.success(res.message ?? "Done");
                router.refresh();
              } else toast.error(res.error);
            } catch {
              toast.error("We couldn't reach the server. Check your connection and try again.");
            }
          })
        }
      >
        {pending ? <Spinner /> : <CalendarPlus aria-hidden />}
        Generate services
      </Button>
    </div>
  );
}
