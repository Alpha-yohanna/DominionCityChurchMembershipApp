"use client";

import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { Check } from "lucide-react";
import { cn } from "cn";

/** Large, touch-friendly single-choice options (accessible radio group). */
export function ChoiceCards<T extends string>({
  id,
  value,
  onChange,
  options,
  columns = 2,
  invalid,
  describedBy,
  label,
}: {
  id: string;
  value: T | undefined;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ value: T; label: string; description?: string }>;
  columns?: 2 | 3 | 4;
  invalid?: boolean;
  describedBy?: string;
  label: string;
}) {
  return (
    <RadioGroupPrimitive.Root
      id={id}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value ?? ""}
      onValueChange={(v) => onChange(v as T)}
      className={cn(
        "grid gap-2",
        columns === 2 && "grid-cols-2",
        columns === 3 && "grid-cols-1 sm:grid-cols-3",
        columns === 4 && "grid-cols-2 sm:grid-cols-4",
      )}
    >
      {options.map((opt) => (
        <RadioGroupPrimitive.Item
          key={opt.value}
          value={opt.value}
          className={cn(
            "group relative flex min-h-11 items-center gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-left text-sm font-medium text-brand-navy transition-colors outline-none",
            "hover:border-brand/40 focus-visible:ring-3 focus-visible:ring-ring/40",
            "data-[state=checked]:border-brand data-[state=checked]:bg-brand-50",
            invalid && "border-destructive/60",
          )}
        >
          <span className="flex-1">
            {opt.label}
            {opt.description && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{opt.description}</span>}
          </span>
          <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full border group-data-[state=checked]:border-brand group-data-[state=checked]:bg-brand">
            <Check className="size-3 text-white opacity-0 group-data-[state=checked]:opacity-100" aria-hidden />
          </span>
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
