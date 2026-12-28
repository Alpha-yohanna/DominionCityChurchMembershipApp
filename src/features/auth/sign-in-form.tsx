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
import { signInSchema } from "@/lib/validation/auth";
import { withNext } from "@/lib/safe-redirect";
import { signInAction } from "./actions";

type Values = z.input<typeof signInSchema>;

export interface PreviewAccount {
  email: string;
  label: string;
  password: string;
}

export function SignInForm({ next, previewAccounts }: { next?: string; previewAccounts?: PreviewAccount[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = await signInAction(values, next);
        if (res.ok) {
          router.replace(res.data!.redirectTo);
          return;
        }
        setFormError(res.error);
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  });

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField htmlFor="email" label="Email address" error={errors.email?.message}>
          <Input
            {...fieldA11y("email", errors.email?.message)}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            {...form.register("email")}
          />
        </FormField>
        <FormField htmlFor="password" label="Password" error={errors.password?.message}>
          <PasswordInput
            {...fieldA11y("password", errors.password?.message)}
            autoComplete="current-password"
            {...form.register("password")}
          />
        </FormField>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <Spinner label="Signing in" />}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Dominion City Ado Road?{" "}
        <Link href={withNext("/register", next)} className="font-semibold text-brand hover:underline">
          Create an account
        </Link>
      </p>

      {previewAccounts && previewAccounts.length > 0 && (
        <div className="mt-8 rounded-xl border border-dashed border-warning/40 bg-warning-soft/60 p-4">
          <p className="text-xs font-semibold tracking-wide text-[#7a5212] uppercase">Preview accounts</p>
          <p className="mt-1 text-xs text-[#7a5212]">
            Sample sign-ins for reviewing each role. Password: <code className="font-semibold">{previewAccounts[0].password}</code>
          </p>
          <div className="mt-3 grid gap-1.5">
            {previewAccounts.map((a) => (
              <button
                key={a.email}
                type="button"
                onClick={() => {
                  form.setValue("email", a.email, { shouldValidate: true });
                  form.setValue("password", a.password, { shouldValidate: true });
                }}
                className="flex items-center justify-between rounded-lg bg-card px-3 py-2 text-left text-xs ring-1 ring-border hover:ring-brand/40"
              >
                <span className="font-medium text-brand-navy">{a.label}</span>
                <span className="text-muted-foreground">{a.email}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
