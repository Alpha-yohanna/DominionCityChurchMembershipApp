import { describe, expect, it } from "vitest";
import { profileCompletionSchema, registerSchema } from "@/lib/validation/auth";
import { announcementFormSchema, serviceFormSchema } from "@/lib/validation/admin";

describe("registration", () => {
  const valid = {
    firstName: "Adaeze",
    lastName: "Okonkwo",
    email: "Ada@Example.com ",
    phone: "0803 123 4567",
    password: "Grace2026",
    confirmPassword: "Grace2026",
  };
  it("accepts valid input and normalises email", () => {
    const r = registerSchema.safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.success && r.data.email).toBe("ada@example.com");
  });
  it("rejects mismatched passwords", () => {
    const r = registerSchema.safeParse({ ...valid, confirmPassword: "Other2026" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["confirmPassword"]);
  });
  it("rejects weak passwords and bad phones", () => {
    expect(registerSchema.safeParse({ ...valid, password: "short", confirmPassword: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
  });
});

describe("profile completion", () => {
  const base = { firstName: "Tobi", lastName: "Adebayo", phone: "08031234567", dateOfBirth: "1995-04-12", gender: "male" as const };
  it("returning members need no first-timer answers", () => {
    expect(profileCompletionSchema.safeParse({ ...base, firstTimer: "no" }).success).toBe(true);
  });
  it("first-timers must answer referral and contact period", () => {
    const r = profileCompletionSchema.safeParse({ ...base, firstTimer: "yes" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toContain("referralSource");
    expect(paths).toContain("preferredContactPeriod");
  });
  it("'Other' referral requires a description", () => {
    const r = profileCompletionSchema.safeParse({ ...base, firstTimer: "yes", referralSource: "other", preferredContactPeriod: "evening" });
    expect(r.success).toBe(false);
    expect(
      profileCompletionSchema.safeParse({ ...base, firstTimer: "yes", referralSource: "other", referralSourceOther: "Radio", preferredContactPeriod: "evening" }).success,
    ).toBe(true);
  });
  it("rejects under-13 self-registration", () => {
    const year = new Date().getUTCFullYear() - 10;
    expect(profileCompletionSchema.safeParse({ ...base, dateOfBirth: `${year}-01-01`, firstTimer: "no" }).success).toBe(false);
  });
});

describe("service form", () => {
  const ok = { title: "Thanksgiving", serviceType: "special" as const, date: "2026-12-31", startTime: "18:00", endTime: "20:00", checkinOpensTime: "17:00", checkinClosesTime: "19:30" };
  it("accepts a consistent schedule", () => expect(serviceFormSchema.safeParse(ok).success).toBe(true));
  it("rejects end before start and windows that close before opening", () => {
    expect(serviceFormSchema.safeParse({ ...ok, endTime: "17:00" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ ...ok, checkinClosesTime: "16:00" }).success).toBe(false);
  });
});

describe("announcement form", () => {
  it("scheduled publishing needs a date and time", () => {
    expect(announcementFormSchema.safeParse({ title: "Workers meeting", description: "All workers please attend.", publishMode: "schedule" }).success).toBe(false);
    expect(
      announcementFormSchema.safeParse({ title: "Workers meeting", description: "All workers please attend.", publishMode: "schedule", publishDate: "2026-12-28", publishTime: "09:00" }).success,
    ).toBe(true);
  });
});
