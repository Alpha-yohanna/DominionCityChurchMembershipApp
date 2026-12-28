"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { z } from "zod";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChoiceCards } from "@/components/shared/choice-cards";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { CHAPTER_NAME, CONTACT_PERIOD_LABELS, GENDER_LABELS, REFERRAL_LABELS } from "@/lib/domain/labels";
import { CONTACT_PERIODS, GENDERS, REFERRAL_SOURCES } from "@/lib/domain/types";
import { profileCompletionSchema } from "@/lib/validation/auth";
import { completeProfileAction } from "./actions";

type Values = z.input<typeof profileCompletionSchema>;

const STEP_ONE_FIELDS = ["firstName", "lastName", "phone", "dateOfBirth", "gender"] as const;

export function OnboardingForm({ defaults, next }: { defaults: Partial<Values>; next?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(profileCompletionSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      dateOfBirth: "",
      referralSourceOther: "",
      ...defaults,
    },
  });
  const { errors } = form.formState;
  const firstTimer = useWatch({ control: form.control, name: "firstTimer" });
  const referral = useWatch({ control: form.control, name: "referralSource" });

  async function goNext() {
    const ok = await form.trigger(STEP_ONE_FIELDS);
    if (ok) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const onSubmit = form.handleSubmit(
    (values) => {
      setFormError(null);
      startTransition(async () => {
        try {
          const res = await completeProfileAction(values, next);
          if (res.ok) {
            router.replace(res.data!.redirectTo);
            return;
          }
          setFormError(res.error);
          for (const [key, message] of Object.entries(res.fieldErrors ?? {})) {
            form.setError(key as keyof Values, { message });
          }
          if (Object.keys(res.fieldErrors ?? {}).some((k) => (STEP_ONE_FIELDS as readonly string[]).includes(k))) setStep(1);
        } catch {
          setFormError("We couldn't reach the server. Check your connection and try again.");
        }
      });
    },
    (errs) => {
      if (STEP_ONE_FIELDS.some((f) => errs[f])) setStep(1);
    },
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <ol className="flex items-center gap-3 text-xs font-medium" aria-label="Progress">
        {[1, 2].map((n) => (
          <li key={n} className="flex flex-1 flex-col gap-1.5" aria-current={step === n ? "step" : undefined}>
            <span className={cn("h-1 rounded-full", step >= n ? "bg-brand" : "bg-border")} />
            <span className={step >= n ? "text-brand" : "text-muted-foreground"}>
              {n === 1 ? "About you" : "Your visit"}
            </span>
          </li>
        ))}
      </ol>

      {formError && <FormAlert>{formError}</FormAlert>}

      <div className={cn("space-y-4", step !== 1 && "hidden")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField htmlFor="firstName" label="First name" error={errors.firstName?.message}>
            <Input {...fieldA11y("firstName", errors.firstName?.message)} autoComplete="given-name" {...form.register("firstName")} />
          </FormField>
          <FormField htmlFor="lastName" label="Last name" error={errors.lastName?.message}>
            <Input {...fieldA11y("lastName", errors.lastName?.message)} autoComplete="family-name" {...form.register("lastName")} />
          </FormField>
        </div>
        <FormField htmlFor="phone" label="Phone number" error={errors.phone?.message}>
          <Input {...fieldA11y("phone", errors.phone?.message)} type="tel" inputMode="tel" autoComplete="tel" {...form.register("phone")} />
        </FormField>
        <FormField htmlFor="dateOfBirth" label="Date of birth" error={errors.dateOfBirth?.message}>
          <Input
            {...fieldA11y("dateOfBirth", errors.dateOfBirth?.message)}
            type="date"
            autoComplete="bday"
            max={new Date().toISOString().slice(0, 10)}
            {...form.register("dateOfBirth")}
          />
        </FormField>
        <FormField htmlFor="gender" label="Gender" error={errors.gender?.message}>
          <Controller
            control={form.control}
            name="gender"
            render={({ field }) => (
              <ChoiceCards
                id="gender"
                label="Gender"
                value={field.value}
                onChange={field.onChange}
                columns={3}
                invalid={!!errors.gender}
                describedBy={errors.gender ? "gender-msg" : undefined}
                options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))}
              />
            )}
          />
        </FormField>
        <Button type="button" size="lg" className="w-full" onClick={goNext}>
          Continue
          <ArrowRight data-icon="inline-end" aria-hidden />
        </Button>
      </div>

      <div className={cn("space-y-5", step !== 2 && "hidden")}>
        <FormField
          htmlFor="firstTimer"
          label={`Is this your first time attending Dominion City ${CHAPTER_NAME}?`}
          error={errors.firstTimer?.message}
        >
          <Controller
            control={form.control}
            name="firstTimer"
            render={({ field }) => (
              <ChoiceCards
                id="firstTimer"
                label="First time attending"
                value={field.value}
                onChange={field.onChange}
                invalid={!!errors.firstTimer}
                describedBy={errors.firstTimer ? "firstTimer-msg" : undefined}
                options={[
                  { value: "yes", label: "Yes, it's my first time" },
                  { value: "no", label: "No, I've been before" },
                ]}
              />
            )}
          />
        </FormField>

        {firstTimer === "yes" && (
          <div className="space-y-5 rounded-xl border bg-brand-50/50 p-4">
            <p className="text-sm text-brand-navy">
              We&apos;re so glad you&apos;re here! Two quick questions help our welcome team say hello properly.
            </p>
            <FormField htmlFor="referralSource" label={`How did you hear about Dominion City ${CHAPTER_NAME}?`} error={errors.referralSource?.message}>
              <Controller
                control={form.control}
                name="referralSource"
                render={({ field }) => (
                  <Select value={field.value ?? ""} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="referralSource"
                      className="w-full"
                      aria-invalid={errors.referralSource ? true : undefined}
                      aria-describedby={errors.referralSource ? "referralSource-msg" : undefined}
                    >
                      <SelectValue placeholder="Choose one" />
                    </SelectTrigger>
                    <SelectContent>
                      {REFERRAL_SOURCES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {REFERRAL_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            {referral === "other" && (
              <FormField htmlFor="referralSourceOther" label="Please tell us more" error={errors.referralSourceOther?.message}>
                <Input {...fieldA11y("referralSourceOther", errors.referralSourceOther?.message)} {...form.register("referralSourceOther")} />
              </FormField>
            )}
            <FormField
              htmlFor="preferredContactPeriod"
              label="When is the best time for us to contact you?"
              error={errors.preferredContactPeriod?.message}
            >
              <Controller
                control={form.control}
                name="preferredContactPeriod"
                render={({ field }) => (
                  <ChoiceCards
                    id="preferredContactPeriod"
                    label="Preferred contact time"
                    value={field.value}
                    onChange={field.onChange}
                    columns={4}
                    invalid={!!errors.preferredContactPeriod}
                    describedBy={errors.preferredContactPeriod ? "preferredContactPeriod-msg" : undefined}
                    options={CONTACT_PERIODS.map((p) => ({ value: p, label: CONTACT_PERIOD_LABELS[p] }))}
                  />
                )}
              />
            </FormField>
          </div>
        )}

        <div className="flex gap-3">
          <Button type="button" variant="outline" size="lg" onClick={() => setStep(1)} disabled={pending}>
            <ArrowLeft data-icon="inline-start" aria-hidden />
            Back
          </Button>
          <Button type="submit" size="lg" className="flex-1" disabled={pending}>
            {pending && <Spinner label="Saving" />}
            {pending ? "Saving…" : next?.startsWith("/c/") ? "Finish and check in" : "Finish"}
          </Button>
        </div>
      </div>
    </form>
  );
}
