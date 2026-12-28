import { describe, expect, it } from "vitest";
import { dateBounds } from "@/features/attendance/filters";
import { previewRepository as repo } from "@/lib/data/preview/repository";
import { getPreviewStore } from "@/lib/data/preview/store";
import type { Actor } from "@/lib/data/repository";
import type { AdminRole } from "@/lib/domain/types";
import { memberEditSchema } from "@/lib/validation/admin";

const store = getPreviewStore();
const now = new Date();
const page1 = { page: 1, pageSize: 10 };

function actor(role: AdminRole): Actor {
  const userId = store.roles.find((r) => r.role === role)!.userId;
  return { id: userId, roles: store.roles.filter((r) => r.userId === userId).map((r) => r.role) };
}
const superAdmin = actor("super_admin");
const member: Actor = { id: [...store.persons.values()].find((p) => p.authUserId && !store.roles.some((r) => r.userId === p.id))!.id, roles: [] };

describe("dashboard access", () => {
  it("refuses every admin read and write to an ordinary member", async () => {
    const calls = [
      () => repo.getDashboardTotals(member, now),
      () => repo.listMembers(member, page1, now),
      () => repo.getMember(member, member.id),
      () => repo.listAttendance(member, page1),
      () => repo.getAttendanceStats(member, {}),
      () => repo.getFollowUpCounts(member),
      () => repo.updateMember(member, member.id, { firstName: "A", lastName: "B", phone: null, dateOfBirth: null, gender: null }),
    ];
    for (const call of calls) await expect(call()).rejects.toMatchObject({ code: "forbidden" });
  });

  it("leaves out figures a leadership viewer may not see instead of showing a wrong number", async () => {
    const totals = await repo.getDashboardTotals(actor("leadership_viewer"), now);
    expect(totals).toMatchObject({ registeredMembers: null, newMembers: null, totalAttendance: null });
  });

  it("counts only a volunteer's own cases", async () => {
    const volunteer = actor("follow_up_volunteer");
    const counts = await repo.getFollowUpCounts(volunteer);
    expect(counts.total).toBe([...store.cases.values()].filter((c) => c.assignedTo === volunteer.id).length);
    expect(counts.unassigned).toBe(0);
  });
});

describe("member list", () => {
  it("pages without gaps or repeats", async () => {
    const seen = new Set<string>();
    let total = 0;
    for (let page = 1; page < 100; page++) {
      const res = await repo.listMembers(superAdmin, { page, pageSize: 7 }, now);
      total = res.total;
      if (res.items.length === 0) break;
      res.items.forEach((m) => seen.add(m.id));
    }
    expect(seen.size).toBe(total);
  });

  it("finds a person by first and last name together", async () => {
    const p = [...store.persons.values()].find((x) => !x.mergedIntoId)!;
    const res = await repo.listMembers(superAdmin, { ...page1, search: `${p.firstName} ${p.lastName}` }, now);
    expect(res.items.map((m) => m.id)).toContain(p.id);
  });

  it("saves edits and records them in the audit log", async () => {
    await repo.updateMember(superAdmin, member.id, { firstName: "Edited", lastName: "Name", phone: null, dateOfBirth: null, gender: "female" });
    expect(await repo.getMember(superAdmin, member.id)).toMatchObject({ firstName: "Edited", gender: "female", phone: null });
    expect((await repo.listAuditLog(superAdmin, 1))[0].action).toBe("member.updated");
  });
});

describe("attendance across services", () => {
  it("splits totals by method", async () => {
    const s = await repo.getAttendanceStats(superAdmin, {});
    expect(s.total).toBe(store.attendance.length);
    expect(s.qr + s.manual).toBe(s.total);
  });

  it("treats both ends of a date range as whole church-local days", () => {
    expect(dateBounds("2026-12-20", "2026-12-20")).toEqual({ from: "2026-12-19T23:00:00.000Z", before: "2026-12-20T23:00:00.000Z" });
    expect(dateBounds("nonsense", undefined)).toEqual({ from: undefined, before: undefined });
  });
});

describe("member edit form", () => {
  const valid = { firstName: "Ada", lastName: "Obi", phone: "", dateOfBirth: "", gender: "" as const };
  it("allows unknown details but not invalid ones", () => {
    expect(memberEditSchema.safeParse(valid).success).toBe(true);
    expect(memberEditSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
    expect(memberEditSchema.safeParse({ ...valid, dateOfBirth: "2999-01-01" }).success).toBe(false);
    expect(memberEditSchema.safeParse({ ...valid, firstName: " " }).success).toBe(false);
  });
});
