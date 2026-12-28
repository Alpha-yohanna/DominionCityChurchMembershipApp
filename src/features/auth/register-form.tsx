"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { Spinner } from "@/components/shared/spinner";
import { registerSchema } from "@/lib/validation/auth";
import { withNext } from "@/lib/safe-redirect";
import { registerAction } from "./actions";

type Values = z.input<typeof registerSchema>;

export function RegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(registerSchema),
    mode: "onBlur",
    defaultValues: { firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = await registerAction(values, next);
        if (res.ok) {
          router.push(res.data!.redirectTo);
          return;
        }
        setFormError(res.error);
        for (const [key, message] of Object.entries(res.fieldErrors ?? {})) {
          form.setError(key as keyof Values, { message });
        }
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  });

  return (
    <>
      <p className="mb-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={withNext("/sign-in", next)} className="font-semibold text-brand hover:underline">
          Sign in
        </Link>
      </p>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField htmlFor="firstName" label="First name" error={errors.firstName?.message}>
            <Input {...fieldA11y("firstName", errors.firstName?.message)} autoComplete="given-name" {...form.register("firstName")} />
          </FormField>
          <FormField htmlFor="lastName" label="Last name" error={errors.lastName?.message}>
            <Input {...fieldA11y("lastName", errors.lastName?.message)} autoComplete="family-name" {...form.register("lastName")} />
          </FormField>
        </div>
        <FormField htmlFor="email" label="Email address" error={errors.email?.message} hint="We'll send a 6-digit code to verify it.">
          <Input
            {...fieldA11y("email", errors.email?.message)}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...form.register("email")}
          />
        </FormField>
        <FormField htmlFor="phone" label="Phone number" error={errors.phone?.message}>
          <Input
            {...fieldA11y("phone", errors.phone?.message)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0803 123 4567"
            {...form.register("phone")}
          />
        </FormField>
        <FormField
          htmlFor="password"
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters, with a letter and a number."
        >
          <PasswordInput {...fieldA11y("password", errors.password?.message)} autoComplete="new-password" {...form.register("password")} />
        </FormField>
        <FormField htmlFor="confirmPassword" label="Confirm password" error={errors.confirmPassword?.message}>
          <PasswordInput
            {...fieldA11y("confirmPassword", errors.confirmPassword?.message)}
            autoComplete="new-password"
            {...form.register("confirmPassword")}
          />
        </FormField>
        <p className="text-xs leading-relaxed text-muted-foreground">
          We use your details only to record attendance and keep in touch about church life. Only authorised church
          staff can see them.
        </p>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <Spinner label="Creating account" />}
          {pending ? "Creating your account…" : "Create account"}
        </Button>
      </form>
    </>
  );
}
