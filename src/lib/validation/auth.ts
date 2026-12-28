import { z } from "zod";
import {
  CONTACT_PERIODS,
  GENDERS,
  REFERRAL_SOURCES,
} from "@/lib/domain/types";
import { normalisePhone } from "@/lib/phone";

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(60, `${label} is too long`)
    .regex(/^[\p{L}][\p{L}\p{M}'’ .-]*$/u, `Enter a valid ${label.toLowerCase()}`);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .pipe(z.email("Enter a valid email address"));

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .refine((v) => normalisePhone(v) !== null, "Enter a valid phone number, e.g. 0803 123 4567");

/** Supabase Auth enforces its own policy too; keep these in step with the project settings. */
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

export const registerSchema = z
  .object({
    firstName: name("First name"),
    lastName: name("Last name"),
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });
export type RegisterInput = z.input<typeof registerSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(72),
});
export type SignInInput = z.input<typeof signInSchema>;

export const otpSchema = z.object({
  email: emailSchema,
  token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type OtpInput = z.input<typeof otpSchema>;

const MIN_SELF_REGISTRATION_AGE = 13;

function ageOn(dob: Date, today: Date): number {
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const m = today.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

export const profileCompletionSchema = z
  .object({
    firstName: name("First name"),
    lastName: name("Last name"),
    phone: phoneSchema,
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
      .refine((v) => {
        const d = new Date(`${v}T00:00:00Z`);
        if (Number.isNaN(d.getTime())) return false;
        const age = ageOn(d, new Date());
        return age >= MIN_SELF_REGISTRATION_AGE && age <= 120;
      }, `You must be at least ${MIN_SELF_REGISTRATION_AGE} to register your own account`),
    gender: z.enum(GENDERS, { error: "Select an option" }),
    firstTimer: z.enum(["yes", "no"], { error: "Let us know if this is your first time" }),
    referralSource: z.enum(REFERRAL_SOURCES).optional(),
    referralSourceOther: z.string().trim().max(120, "Keep this under 120 characters").optional(),
    preferredContactPeriod: z.enum(CONTACT_PERIODS).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.firstTimer !== "yes") return;
    if (!v.referralSource) {
      ctx.addIssue({ code: "custom", path: ["referralSource"], message: "Tell us how you heard about us" });
    }
    if (v.referralSource === "other" && !v.referralSourceOther) {
      ctx.addIssue({ code: "custom", path: ["referralSourceOther"], message: "Please describe" });
    }
    if (!v.preferredContactPeriod) {
      ctx.addIssue({
        code: "custom",
        path: ["preferredContactPeriod"],
        message: "Choose when we can contact you",
      });
    }
  });
export type ProfileCompletionInput = z.input<typeof profileCompletionSchema>;

export const profileUpdateSchema = z.object({
  firstName: name("First name"),
  lastName: name("Last name"),
  phone: phoneSchema,
});
export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;
