import { describe, expect, it } from "vitest";
import { can, capabilitiesFor } from "@/lib/auth/permissions";
import { csvCell, toCsv } from "@/lib/csv";
import { fromLocalParts, toLocalParts } from "@/lib/datetime";
import { getAnnouncementVisibility, getCheckInWindowState, isAnnouncementLive, nextStatusAfterActivity } from "@/lib/domain/rules";
import { checkImageBytes } from "@/lib/image-validation";
import { normalisePhone } from "@/lib/phone";
import { safeNextPath, withNext } from "@/lib/safe-redirect";

const svc = (status: "scheduled" | "open" | "closed" | "cancelled") => ({
  status,
  checkinOpensAt: "2026-12-27T06:00:00.000Z",
  checkinClosesAt: "2026-12-27T09:30:00.000Z",
});

describe("check-in window", () => {
  it("is upcoming before the window for scheduled services", () => {
    expect(getCheckInWindowState(svc("scheduled"), new Date("2026-12-27T05:59:00Z"))).toBe("upcoming");
  });
  it("is open inside the window", () => {
    expect(getCheckInWindowState(svc("scheduled"), new Date("2026-12-27T07:00:00Z"))).toBe("open");
  });
  it("closes at the closing time", () => {
    expect(getCheckInWindowState(svc("scheduled"), new Date("2026-12-27T09:30:00Z"))).toBe("closed");
  });
  it("manual open allows early check-in but still respects closing time", () => {
    expect(getCheckInWindowState(svc("open"), new Date("2026-12-27T05:00:00Z"))).toBe("open");
    expect(getCheckInWindowState(svc("open"), new Date("2026-12-27T10:00:00Z"))).toBe("closed");
  });
  it("closed and cancelled always win", () => {
    expect(getCheckInWindowState(svc("closed"), new Date("2026-12-27T07:00:00Z"))).toBe("closed");
    expect(getCheckInWindowState(svc("cancelled"), new Date("2026-12-27T07:00:00Z"))).toBe("cancelled");
  });
});

describe("announcement visibility", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  it("live only when published, started and not expired", () => {
    expect(isAnnouncementLive({ status: "published", publishAt: "2026-12-20T00:00:00Z", expiresAt: null }, now)).toBe(true);
    expect(getAnnouncementVisibility({ status: "published", publishAt: "2026-12-24T00:00:00Z", expiresAt: null }, now)).toBe("scheduled");
    expect(getAnnouncementVisibility({ status: "published", publishAt: "2026-12-01T00:00:00Z", expiresAt: "2026-12-22T00:00:00Z" }, now)).toBe("expired");
    expect(getAnnouncementVisibility({ status: "draft", publishAt: null, expiresAt: null }, now)).toBe("draft");
    expect(getAnnouncementVisibility({ status: "archived", publishAt: "2026-12-01T00:00:00Z", expiresAt: null }, now)).toBe("archived");
  });
});

describe("follow-up status transitions", () => {
  it("moves forward on outcomes and never reopens closed cases", () => {
    expect(nextStatusAfterActivity("assigned", "reached")).toBe("contacted");
    expect(nextStatusAfterActivity("assigned", "no_answer")).toBe("contact_attempted");
    expect(nextStatusAfterActivity("contacted", "no_answer")).toBe("contacted");
    expect(nextStatusAfterActivity("assigned", "no_further_contact_requested")).toBe("no_further_contact");
    expect(nextStatusAfterActivity("assigned", "note_only")).toBe("assigned");
    expect(nextStatusAfterActivity("completed", "reached")).toBe("completed");
  });
});

describe("permissions", () => {
  it("members (no roles) have no admin capabilities", () => {
    expect(capabilitiesFor([]).size).toBe(0);
  });
  it("volunteers can only work assigned follow-up", () => {
    expect(can(["follow_up_volunteer"], "followup:work")).toBe(true);
    expect(can(["follow_up_volunteer"], "followup:manage")).toBe(false);
    expect(can(["follow_up_volunteer"], "members:view")).toBe(false);
    expect(can(["follow_up_volunteer"], "attendance:view")).toBe(false);
  });
  it("leadership sees aggregates only", () => {
    expect(can(["leadership_viewer"], "reports:view")).toBe(true);
    expect(can(["leadership_viewer"], "attendance:view")).toBe(false);
    expect(can(["leadership_viewer"], "attendance:export")).toBe(false);
  });
  it("content admins cannot see attendance or manage roles", () => {
    expect(can(["content_admin"], "announcements:manage")).toBe(true);
    expect(can(["content_admin"], "attendance:view")).toBe(false);
    expect(can(["content_admin"], "roles:manage")).toBe(false);
  });
  it("only super admins manage roles", () => {
    expect(can(["attendance_admin"], "roles:manage")).toBe(false);
    expect(can(["super_admin"], "roles:manage")).toBe(true);
  });
});

describe("safe redirects", () => {
  it("allows relative paths", () => {
    expect(safeNextPath("/c/abc?x=1")).toBe("/c/abc?x=1");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/ok\u0000", ""])("rejects %j", (v) => {
    expect(safeNextPath(v)).toBe("/home");
  });
  it("withNext encodes and drops unsafe values", () => {
    expect(withNext("/sign-in", "/c/t")).toBe("/sign-in?next=%2Fc%2Ft");
    expect(withNext("/sign-in", "//evil.com")).toBe("/sign-in");
  });
  it("withNext appends to an existing query string (regression)", () => {
    const url = withNext("/verify?email=a%40b.com", "/c/t");
    expect(url).toBe("/verify?email=a%40b.com&next=%2Fc%2Ft");
    const sp = new URL(url, "http://x").searchParams;
    expect(sp.get("email")).toBe("a@b.com");
    expect(sp.get("next")).toBe("/c/t");
  });
});

describe("phone normalisation", () => {
  it.each([
    ["0803 123 4567", "+2348031234567"],
    ["+234 803 123 4567", "+2348031234567"],
    ["2348031234567", "+2348031234567"],
    ["8031234567", "+2348031234567"],
    ["+44 7911 123456", "+447911123456"],
  ])("%s → %s", (input, out) => expect(normalisePhone(input)).toBe(out));
  it.each(["", "12345", "0603 123 4567", "abc"])("rejects %j", (v) => expect(normalisePhone(v)).toBeNull());
});

describe("church-local time", () => {
  it("round-trips Lagos local time (UTC+1)", () => {
    const iso = fromLocalParts("2026-12-27", "08:00");
    expect(iso).toBe("2026-12-27T07:00:00.000Z");
    expect(toLocalParts(iso)).toEqual({ date: "2026-12-27", time: "08:00" });
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas and escapes quotes", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+2348031234567")).toBe("'+2348031234567");
    expect(csvCell("Ada, Obi")).toBe('"Ada, Obi"');
  });
  it("includes a BOM for Excel", () => {
    expect(toCsv(["A"], [["b"]]).startsWith("\uFEFF")).toBe(true);
  });
});

describe("image upload validation", () => {
  it("accepts real JPEG/PNG/WebP signatures", () => {
    expect(checkImageBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toEqual({ ok: true, contentType: "image/jpeg" });
    expect(checkImageBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toEqual({ ok: true, contentType: "image/png" });
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(checkImageBytes(webp)).toEqual({ ok: true, contentType: "image/webp" });
  });
  it("rejects SVG/HTML disguised as images and oversize files", () => {
    expect(checkImageBytes(new TextEncoder().encode("<svg onload=alert(1)>")).ok).toBe(false);
    expect(checkImageBytes(new Uint8Array(3 * 1024 * 1024 + 1).fill(0xff)).ok).toBe(false);
  });
});
