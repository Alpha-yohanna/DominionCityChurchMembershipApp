import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/data/repository";
import { previewRepository as repo } from "@/lib/data/preview/repository";
import { getPreviewStore } from "@/lib/data/preview/store";
import { getCheckInWindowState } from "@/lib/domain/rules";
import type { AdminRole } from "@/lib/domain/types";
import { deriveQrToken, hashQrToken } from "@/lib/qr/token";

/**
 * Behavioural tests of the Repository contract (preview adapter). These are the
 * same guarantees the Supabase adapter + RLS policies provide.
 */

const store = getPreviewStore();

function actorByRole(role: AdminRole | null): Actor {
  if (role === null) {
    const member = [...store.persons.values()].find((p) => p.authUserId && !store.roles.some((r) => r.userId === p.id))!;
    return { id: member.id, roles: [] };
  }
  const r = store.roles.find((x) => x.role === role)!;
  return { id: r.userId, roles: store.roles.filter((x) => x.userId === r.userId).map((x) => x.role) };
}

function newCompletePerson(): Actor {
  const id = randomUUID();
  store.persons.set(id, {
    id, authUserId: id, firstName: "Test", lastName: `Guest${id.slice(0, 4)}`, email: `${id}@example.com`, phone: null,
    dateOfBirth: "1990-01-01", gender: "female", firstTimerFlag: true, firstSeenAt: null, profileComplete: true,
    mergedIntoId: null, createdAt: new Date().toISOString(),
  });
  return { id, roles: [] };
}

const admin = actorByRole("attendance_admin");
const superAdmin = actorByRole("super_admin");
const volunteer = actorByRole("follow_up_volunteer");
const leader = actorByRole("leadership_viewer");
const content = actorByRole("content_admin");
const member = actorByRole(null);

const now = new Date();
let openServiceId: string;
let tokenHash: string;

beforeAll(async () => {
  const open = [...store.services.values()].find((s) => getCheckInWindowState(s, now) === "open");
  expect(open, "seed should contain an open service").toBeTruthy();
  openServiceId = open!.id;
  const token = await repo.issueQrToken(admin, openServiceId);
  tokenHash = hashQrToken(deriveQrToken(token.id));
});

describe("QR check-in", () => {
  it("records attendance once and is idempotent on retry", async () => {
    const first = await repo.checkIn(member, tokenHash, now);
    expect(["checked_in", "already_checked_in"]).toContain(first.outcome);
    const again = await repo.checkIn(member, tokenHash, now);
    expect(again.outcome).toBe("already_checked_in");
    expect(again.checkedInAt).toBeTruthy();
    const rows = store.attendance.filter((a) => a.personId === member.id && a.serviceId === openServiceId);
    expect(rows).toHaveLength(1);
  });

  it("first-ever check-in is flagged and opens a follow-up case", async () => {
    const guest = newCompletePerson();
    const res = await repo.checkIn(guest, tokenHash, now);
    expect(res.outcome).toBe("checked_in");
    expect(res.firstVisit).toBe(true);
    expect(store.persons.get(guest.id)!.firstSeenAt).toBe(res.checkedInAt);
    const c = store.cases.find((x) => x.personId === guest.id);
    expect(c?.context).toBe("first_visit");
    expect(c?.status).toBe("pending_assignment");
  });

  it("rejects people who have not completed their profile", async () => {
    const guest = newCompletePerson();
    store.persons.get(guest.id)!.profileComplete = false;
    expect((await repo.checkIn(guest, tokenHash, now)).outcome).toBe("profile_incomplete");
  });

  it("rejects unknown, revoked and regenerated tokens", async () => {
    expect((await repo.checkIn(newCompletePerson(), hashQrToken("x".repeat(43)), now)).outcome).toBe("invalid_token");
    const oldHash = tokenHash;
    const fresh = await repo.issueQrToken(admin, openServiceId); // regenerate revokes the old one
    tokenHash = hashQrToken(deriveQrToken(fresh.id));
    expect((await repo.checkIn(newCompletePerson(), oldHash, now)).outcome).toBe("revoked_token");
    expect((await repo.checkIn(newCompletePerson(), tokenHash, now)).outcome).toBe("checked_in");
  });

  it("respects closed services", async () => {
    await repo.setServiceStatus(admin, openServiceId, "closed");
    expect((await repo.checkIn(newCompletePerson(), tokenHash, now)).outcome).toBe("closed");
    await repo.setServiceStatus(admin, openServiceId, "open");
  });

  it("only service managers can issue QR codes", async () => {
    await expect(repo.issueQrToken(member, openServiceId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(repo.issueQrToken(leader, openServiceId)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("stores only token hashes", () => {
    const t = store.qrTokens.at(-1)!;
    expect(t.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(t)).not.toContain(deriveQrToken(t.id));
  });
});

describe("reporting", () => {
  it("summary figures are internally consistent", async () => {
    const past = [...store.services.values()].filter((s) => s.status === "closed" && s.serviceType === "sunday").sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
    const s = (await repo.getServiceSummary(leader, past.id))!;
    expect(s.totalCheckIns).toBe(s.uniqueAttendees);
    expect(s.firstTimers + s.returningAttendees).toBe(s.uniqueAttendees);
    if (s.comparisonService) {
      expect(s.comparisonService.serviceType).toBe("sunday");
      expect(s.comparisonService.startsAt < past.startsAt).toBe(true);
      const cameBack = s.comparisonAttendees - s.notPresentFromComparison;
      expect(s.returnRate).toBeCloseTo(cameBack / s.comparisonAttendees);
    }
  });

  it("leadership sees aggregates but not member-level attendance", async () => {
    await expect(repo.getAttendanceTrend(leader, 8)).resolves.toBeInstanceOf(Array);
    await expect(repo.listAttendanceForService(leader, openServiceId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(repo.searchMembers(leader, "a", 5)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("members and content admins cannot read reports or attendance", async () => {
    await expect(repo.getServiceSummary(member, openServiceId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(repo.listAttendanceForService(content, openServiceId)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("follow-up privacy", () => {
  it("volunteers see only their own assignments, without email", async () => {
    const cases = await repo.listFollowUpCases(volunteer, {});
    expect(cases.length).toBeGreaterThan(0);
    expect(cases.every((c) => c.assignedToId === volunteer.id)).toBe(true);
    expect(cases.every((c) => c.email === null)).toBe(true);
  });

  it("volunteers cannot assign cases or read others' case history", async () => {
    const other = store.cases.find((c) => c.assignedTo && c.assignedTo !== volunteer.id)!;
    await expect(repo.assignFollowUp(volunteer, other.id, volunteer.id)).rejects.toMatchObject({ code: "forbidden" });
    await expect(repo.getFollowUpActivities(volunteer, other.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(
      repo.recordFollowUpActivity(volunteer, { caseId: other.id, activityType: "call", outcome: "reached" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("managers can assign only to follow-up team members", async () => {
    const pending = store.cases.find((c) => c.status === "pending_assignment")!;
    await expect(repo.assignFollowUp(admin, pending.id, member.id)).rejects.toMatchObject({ code: "invalid" });
    await repo.assignFollowUp(admin, pending.id, volunteer.id);
    expect(store.cases.find((c) => c.id === pending.id)!.status).toBe("assigned");
  });

  it("recording an outcome advances status; completion closes the case", async () => {
    const mine = store.cases.find((c) => c.assignedTo === volunteer.id && c.status === "assigned")!;
    await repo.recordFollowUpActivity(volunteer, { caseId: mine.id, activityType: "call", outcome: "no_answer" });
    expect(mine.status).toBe("contact_attempted");
    await repo.completeFollowUp(volunteer, mine.id);
    expect(mine.status).toBe("completed");
    await expect(
      repo.recordFollowUpActivity(volunteer, { caseId: mine.id, activityType: "call", outcome: "reached" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("opening not-present cases is idempotent", async () => {
    const sundays = [...store.services.values()].filter((s) => s.serviceType === "sunday" && s.status === "closed").sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    const [current, previous] = sundays;
    await repo.openNotPresentCases(admin, current.id, previous.id);
    const second = await repo.openNotPresentCases(admin, current.id, previous.id);
    expect(second.created).toBe(0);
  });

  it("members have no access to follow-up", async () => {
    await expect(repo.listFollowUpCases(member, {})).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("announcements", () => {
  it("member feed contains only live items", async () => {
    const live = await repo.listLiveAnnouncements(now, 50);
    const all = await repo.listAllAnnouncements(content);
    expect(all.length).toBeGreaterThan(live.length);
    for (const a of live) {
      expect(a.status).toBe("published");
      expect(!a.publishAt || Date.parse(a.publishAt) <= now.getTime()).toBe(true);
      expect(!a.expiresAt || Date.parse(a.expiresAt) > now.getTime()).toBe(true);
    }
  });

  it("expired content disappears from the feed but stays in admin history", async () => {
    const created = await repo.createAnnouncement(
      content,
      { title: "Short notice", description: "Expires soon.", status: "published", publishAt: new Date(now.getTime() - 60_000).toISOString(), expiresAt: new Date(now.getTime() + 60_000).toISOString() },
      null,
    );
    expect((await repo.listLiveAnnouncements(now, 50)).some((a) => a.id === created.id)).toBe(true);
    const later = new Date(now.getTime() + 120_000);
    expect((await repo.listLiveAnnouncements(later, 50)).some((a) => a.id === created.id)).toBe(false);
    expect((await repo.listAllAnnouncements(content)).some((a) => a.id === created.id)).toBe(true);
  });

  it("only content managers can manage announcements", async () => {
    await expect(repo.listAllAnnouncements(admin)).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      repo.createAnnouncement(member, { title: "x", description: "y", status: "published", publishAt: null, expiresAt: null }, null),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("roles & identity", () => {
  it("only super admins can grant roles", async () => {
    await expect(repo.assignRole(admin, "member@preview.local", "super_admin")).rejects.toMatchObject({ code: "forbidden" });
    await expect(repo.assignRole(member, "member@preview.local", "super_admin")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("super admins cannot remove their own super admin role", async () => {
    const own = store.roles.find((r) => r.userId === superAdmin.id && r.role === "super_admin")!;
    await expect(repo.revokeRole(superAdmin, own.id)).rejects.toMatchObject({ code: "conflict" });
  });

  it("detects duplicates but never merges away an account holder", async () => {
    const groups = await repo.listDuplicateCandidates(admin);
    expect(groups.length).toBeGreaterThan(0);
    const withAccount = [...store.persons.values()].find((p) => p.authUserId)!;
    const other = [...store.persons.values()].find((p) => !p.authUserId && !p.mergedIntoId)!;
    await expect(repo.mergeProfiles(admin, other.id, withAccount.id)).rejects.toMatchObject({ code: "conflict" });
  });

  it("merging keeps one attendance record per service", async () => {
    const group = (await repo.listDuplicateCandidates(admin)).find((g) => g.people.some((p) => !p.hasAccount))!;
    const [keep, remove] = [...group.people].sort((a, b) => b.attendanceCount - a.attendanceCount);
    await repo.mergeProfiles(admin, keep.id, remove.id);
    const services = store.attendance.filter((a) => a.personId === keep.id).map((a) => a.serviceId);
    expect(new Set(services).size).toBe(services.length);
    expect(store.persons.get(remove.id)!.mergedIntoId).toBe(keep.id);
  });

  it("generating services from schedules is idempotent", async () => {
    await repo.generateServicesFromSchedules(admin, 4, now);
    expect((await repo.generateServicesFromSchedules(admin, 4, now)).created).toBe(0);
  });
});
