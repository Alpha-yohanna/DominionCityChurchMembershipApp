import { z } from "zod";
import {
  ADMIN_ROLES,
  FOLLOW_UP_ACTIVITY_TYPES,
  FOLLOW_UP_OUTCOMES,
  GENDERS,
  SERVICE_TYPES,
} from "@/lib/domain/types";
import { normalisePhone } from "@/lib/phone";
import { emailSchema, profileUpdateSchema } from "./auth";

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");
const id = z.string().min(1).max(64);

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const serviceFormSchema = z
  .object({
    title: z.string().trim().min(3, "Enter a service title").max(80),
    serviceType: z.enum(SERVICE_TYPES),
    date: localDate,
    startTime: localTime,
    endTime: localTime,
    checkinOpensTime: localTime,
    checkinClosesTime: localTime,
  })
  .superRefine((v, ctx) => {
    const start = toMinutes(v.startTime);
    const end = toMinutes(v.endTime);
    const opens = toMinutes(v.checkinOpensTime);
    const closes = toMinutes(v.checkinClosesTime);
    if (end <= start) ctx.addIssue({ code: "custom", path: ["endTime"], message: "End must be after start" });
    if (opens > start) {
      ctx.addIssue({ code: "custom", path: ["checkinOpensTime"], message: "Check-in should open by the start time" });
    }
    if (closes <= opens) {
      ctx.addIssue({ code: "custom", path: ["checkinClosesTime"], message: "Must be after check-in opens" });
    }
    if (closes < start) {
      ctx.addIssue({ code: "custom", path: ["checkinClosesTime"], message: "Should stay open until at least the start time" });
    }
  });
export type ServiceFormInput = z.input<typeof serviceFormSchema>;

export const scheduleFormSchema = z.object({
  title: z.string().trim().min(3, "Enter a title").max(80),
  serviceType: z.enum(SERVICE_TYPES),
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: localTime,
  durationMinutes: z.coerce.number().int().min(15, "At least 15 minutes").max(600),
  checkinOpensMinutesBefore: z.coerce.number().int().min(0).max(240),
  checkinClosesMinutesAfter: z.coerce.number().int().min(0).max(600),
});
export type ScheduleFormInput = z.input<typeof scheduleFormSchema>;

export const generateServicesSchema = z.object({
  weeks: z.coerce.number().int().min(1).max(12),
});

export const assignFollowUpSchema = z.object({
  caseId: id,
  assigneeId: id,
});

export const followUpActivitySchema = z.object({
  caseId: id,
  activityType: z.enum(FOLLOW_UP_ACTIVITY_TYPES),
  outcome: z.enum(FOLLOW_UP_OUTCOMES),
  /** Operational notes only — never counselling or prayer content. */
  note: z.string().trim().max(280, "Keep notes under 280 characters").optional(),
});
export type FollowUpActivityInput = z.input<typeof followUpActivitySchema>;

export const announcementFormSchema = z
  .object({
    title: z.string().trim().min(3, "Enter a title").max(120),
    description: z.string().trim().min(10, "Add a short description").max(2000),
    publishMode: z.enum(["now", "schedule", "draft"]),
    publishDate: z.string().optional(),
    publishTime: z.string().optional(),
    expiryDate: z.string().optional(),
    expiryTime: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.publishMode === "schedule") {
      if (!v.publishDate || !/^\d{4}-\d{2}-\d{2}$/.test(v.publishDate)) {
        ctx.addIssue({ code: "custom", path: ["publishDate"], message: "Choose a publish date" });
      }
      if (!v.publishTime || !/^\d{2}:\d{2}$/.test(v.publishTime)) {
        ctx.addIssue({ code: "custom", path: ["publishTime"], message: "Choose a time" });
      }
    }
    if (v.expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(v.expiryDate)) {
      ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Invalid date" });
    }
  });
export type AnnouncementFormInput = z.input<typeof announcementFormSchema>;

export const ANNOUNCEMENT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ANNOUNCEMENT_IMAGE_MAX_BYTES = 3 * 1024 * 1024;

export const assignRoleSchema = z.object({
  email: emailSchema,
  role: z.enum(ADMIN_ROLES),
});

/** Admin edit. Phone, birth date and gender may be unknown for some records. */
export const memberEditSchema = z.object({
  firstName: profileUpdateSchema.shape.firstName,
  lastName: profileUpdateSchema.shape.lastName,
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalisePhone(v) !== null, "Enter a valid phone number, e.g. 0803 123 4567"),
  dateOfBirth: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Enter a valid date")
    .refine((v) => v === "" || (v >= "1900-01-01" && Date.parse(`${v}T00:00:00Z`) <= Date.now()), "Check the date of birth"),
  gender: z.enum([...GENDERS, ""]),
});
export type MemberEditInput = z.input<typeof memberEditSchema>;

export const changeRoleSchema = z.object({ assignmentId: id, role: z.enum(ADMIN_ROLES) });

export const mergeProfilesSchema = z
  .object({ keepId: id, removeId: id })
  .refine((v) => v.keepId !== v.removeId, { message: "Choose two different records" });
