import "server-only";
import { randomUUID } from "node:crypto";
import { can, type Capability } from "@/lib/auth/permissions";
import { formatShortDate, localWeekday, toLocalParts } from "@/lib/datetime";
import { getCheckInWindowState, isAnnouncementLive, isFollowUpOpen, nextStatusAfterActivity } from "@/lib/domain/rules";
import type {
  Announcement,
  AttendanceEntry,
  AttendanceRow,
  DuplicateCandidate,
  FollowUpCase,
  MemberListItem,
  Profile,
  QrTokenInfo,
  Service,
  ServiceSummary,
  TrendPoint,
} from "@/lib/domain/types";
import { normalisePhone } from "@/lib/phone";
import { deriveQrToken, hashQrToken } from "@/lib/qr/token";
import { DataAccessError, NEW_MEMBER_DAYS, type Actor, type AttendanceFilters, type Repository } from "@/lib/data/repository";
import { buildServiceFromSchedule, getPreviewStore, type PAnnouncement, type PCase, type PPerson, type PreviewStore } from "./store";
import { hitRateLimit } from "./rate-limit";

/**
 * PREVIEW MODE ONLY — in-memory implementation of the Repository contract.
 * Authorisation is enforced in every method, mirroring the RLS policies and
 * SECURITY DEFINER functions used with Supabase, so the UI is built
 * against the same permission boundaries it will have in production.
 */

function requireCap(actor: Actor, cap: Capability) {
  if (!can(actor.roles, cap)) throw new DataAccessError("forbidden", "You do not have permission to do that.");
}

function audit(store: PreviewStore, actorId: string | null, action: string, entityType: string, entityId: string | null, summary: string) {
  store.audit.unshift({ id: randomUUID(), actorId, action, entityType, entityId, at: new Date().toISOString(), summary });
  if (store.audit.length > 500) store.audit.length = 500;
}

const nameOf = (p: Pick<PPerson, "firstName" | "lastName"> | undefined) =>
  p ? `${p.firstName} ${p.lastName}` : "Unknown";

function activePersons(store: PreviewStore) {
  return [...store.persons.values()].filter((p) => !p.mergedIntoId);
}

function sortedServices(store: PreviewStore) {
  return [...store.services.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

function attendeesOf(store: PreviewStore, serviceId: string): Set<string> {
  return new Set(store.attendance.filter((a) => a.serviceId === serviceId).map((a) => a.personId));
}

/** personId → id of the service of their first-ever attendance. */
function firstServiceByPerson(store: PreviewStore): Map<string, string> {
  const first = new Map<string, { at: string; serviceId: string }>();
  for (const a of store.attendance) {
    const cur = first.get(a.personId);
    if (!cur || a.checkedInAt < cur.at) first.set(a.personId, { at: a.checkedInAt, serviceId: a.serviceId });
  }
  return new Map([...first].map(([k, v]) => [k, v.serviceId]));
}

function comparisonFor(store: PreviewStore, service: Service): Service | null {
  const earlier = sortedServices(store).filter(
    (s) => s.serviceType === service.serviceType && s.startsAt < service.startsAt && s.status !== "cancelled",
  );
  return earlier.at(-1) ?? null;
}

function toProfile(p: PPerson): Profile {
  return {
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    email: p.email,
    phone: p.phone,
    dateOfBirth: p.dateOfBirth,
    gender: p.gender,
    firstTimerFlag: p.firstTimerFlag,
    firstSeenAt: p.firstSeenAt,
    profileComplete: p.profileComplete,
    createdAt: p.createdAt,
  };
}

function toAnnouncement(a: PAnnouncement): Announcement {
  return {
    id: a.id,
    title: a.title,
    description: a.description,
    imageUrl: a.imageId ? `/media/preview/${a.imageId}` : null,
    publishAt: a.publishAt,
    expiresAt: a.expiresAt,
    status: a.status,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

function memberItem(store: PreviewStore, p: PPerson): MemberListItem {
  const rows = store.attendance.filter((a) => a.personId === p.id);
  const last = rows.reduce<string | null>((m, a) => (!m || a.checkedInAt > m ? a.checkedInAt : m), null);
  return {
    id: p.id,
    name: nameOf(p),
    email: p.email,
    phone: p.phone,
    firstSeenAt: p.firstSeenAt,
    attendanceCount: rows.length,
    lastAttendedAt: last,
    hasAccount: p.authUserId !== null,
  };
}

const isNew = (p: PPerson, now: Date) => p.authUserId !== null && Date.parse(p.createdAt) >= now.getTime() - NEW_MEMBER_DAYS * 86_400_000;

/** Every word must match, so "Ada Obi" finds first + last name. */
function matchesSearch(p: PPerson, search: string | undefined): boolean {
  const phone = normalisePhone(search ?? "");
  if (phone) return p.phone === phone;
  const haystack = `${nameOf(p)}\n${p.email ?? ""}\n${p.phone ?? ""}`.toLowerCase();
  return (search ?? "").toLowerCase().split(/\s+/).every((w) => haystack.includes(w));
}

function filterAttendance(store: PreviewStore, f: AttendanceFilters) {
  return store.attendance.filter((a) => {
    const startsAt = store.services.get(a.serviceId)?.startsAt ?? "";
    return (
      (!f.serviceId || a.serviceId === f.serviceId) &&
      (!f.personId || a.personId === f.personId) &&
      (!f.from || startsAt >= f.from) &&
      (!f.before || startsAt < f.before)
    );
  });
}

const pageOf = <T>(all: T[], page: number, pageSize: number) => ({
  items: all.slice((page - 1) * pageSize, page * pageSize),
  total: all.length,
});

function caseView(store: PreviewStore, c: PCase, includeEmail: boolean): FollowUpCase {
  const person = store.persons.get(c.personId);
  const service = store.services.get(c.serviceId);
  const ft = store.firstTimers.get(c.personId);
  const assignee = c.assignedTo ? store.persons.get(c.assignedTo) : undefined;
  const acts = store.activities.filter((a) => a.caseId === c.id);
  const lastActivityAt = acts.reduce<string | null>((m, a) => (!m || a.createdAt > m ? a.createdAt : m), null);
  return {
    id: c.id,
    personId: c.personId,
    personName: nameOf(person),
    phone: person?.phone ?? null,
    email: includeEmail ? (person?.email ?? null) : null,
    context: c.context,
    serviceId: c.serviceId,
    serviceTitle: service?.title ?? "Service",
    serviceStartsAt: service?.startsAt ?? c.createdAt,
    referralSource: ft?.referralSource ?? null,
    preferredContactPeriod: ft?.preferredContactPeriod ?? null,
    status: c.status,
    assignedToId: c.assignedTo,
    assignedToName: assignee ? nameOf(assignee) : null,
    lastActivityAt,
    createdAt: c.createdAt,
  };
}

/** Case visibility: managers see all; volunteers only their own assignments. */
function visibleCase(actor: Actor, c: PCase): boolean {
  if (can(actor.roles, "followup:manage")) return true;
  return can(actor.roles, "followup:work") && c.assignedTo === actor.id;
}

function validateServiceInput(input: { startsAt: string; endsAt: string; checkinOpensAt: string; checkinClosesAt: string }) {
  if (input.endsAt <= input.startsAt || input.checkinClosesAt <= input.checkinOpensAt) {
    throw new DataAccessError("invalid", "Check the service times.");
  }
}

export const previewRepository: Repository = {
  // ---------------- Profiles ----------------
  async getOwnProfile(actor) {
    const p = getPreviewStore().persons.get(actor.id);
    return p ? toProfile(p) : null;
  },

  async completeProfile(actor, input) {
    const store = getPreviewStore();
    const p = store.persons.get(actor.id);
    if (!p) throw new DataAccessError("not_found", "Profile not found.");
    p.firstName = input.firstName;
    p.lastName = input.lastName;
    p.phone = normalisePhone(input.phone);
    p.dateOfBirth = input.dateOfBirth;
    p.gender = input.gender;
    p.firstTimerFlag = input.firstTimer;
    p.profileComplete = true;
    if (input.firstTimer && input.firstTimerDetails) {
      store.firstTimers.set(p.id, {
        personId: p.id,
        ...input.firstTimerDetails,
        firstVisitServiceId: store.firstTimers.get(p.id)?.firstVisitServiceId ?? null,
        createdAt: new Date().toISOString(),
      });
    }
    audit(store, actor.id, "profile.completed", "profile", p.id, "Profile completed");
  },

  async updateOwnProfile(actor, input) {
    const store = getPreviewStore();
    const p = store.persons.get(actor.id);
    if (!p) throw new DataAccessError("not_found", "Profile not found.");
    p.firstName = input.firstName;
    p.lastName = input.lastName;
    p.phone = normalisePhone(input.phone);
    audit(store, actor.id, "profile.updated", "profile", p.id, "Updated name/phone");
  },

  // ---------------- Services ----------------
  async listServices(actor, opts = {}) {
    if (!can(actor.roles, "services:manage") && !can(actor.roles, "reports:view") && !can(actor.roles, "attendance:view") && !can(actor.roles, "followup:manage")) {
      throw new DataAccessError("forbidden", "Not permitted.");
    }
    let list = sortedServices(getPreviewStore()).reverse();
    if (opts.from) list = list.filter((s) => s.startsAt >= opts.from!);
    if (opts.to) list = list.filter((s) => s.startsAt <= opts.to!);
    return opts.limit ? list.slice(0, opts.limit) : list;
  },

  async getService(actor, id) {
    if (!can(actor.roles, "admin:access")) throw new DataAccessError("forbidden", "Not permitted.");
    return getPreviewStore().services.get(id) ?? null;
  },

  async getUpcomingServices(now, limit) {
    return sortedServices(getPreviewStore())
      .filter((s) => s.status !== "cancelled" && Date.parse(s.checkinClosesAt) > now.getTime())
      .slice(0, limit);
  },

  async createService(actor, input) {
    requireCap(actor, "services:manage");
    validateServiceInput(input);
    const store = getPreviewStore();
    const svc: Service = { id: randomUUID(), ...input, status: "scheduled", scheduleId: null, createdAt: new Date().toISOString() };
    store.services.set(svc.id, svc);
    audit(store, actor.id, "service.created", "service", svc.id, `Created "${svc.title}"`);
    return svc;
  },

  async updateService(actor, id, input) {
    requireCap(actor, "services:manage");
    validateServiceInput(input);
    const store = getPreviewStore();
    const svc = store.services.get(id);
    if (!svc) throw new DataAccessError("not_found", "Service not found.");
    Object.assign(svc, input);
    audit(store, actor.id, "service.updated", "service", id, `Updated "${svc.title}"`);
    return svc;
  },

  async setServiceStatus(actor, id, status) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const svc = store.services.get(id);
    if (!svc) throw new DataAccessError("not_found", "Service not found.");
    svc.status = status;
    audit(store, actor.id, "service.status", "service", id, `Status → ${status}`);
  },

  async listSchedules(actor) {
    requireCap(actor, "services:manage");
    return [...getPreviewStore().schedules.values()].sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
  },

  async createSchedule(actor, input) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const schedule = { id: randomUUID(), ...input, active: true };
    store.schedules.set(schedule.id, schedule);
    audit(store, actor.id, "schedule.created", "schedule", schedule.id, `Created schedule "${schedule.title}"`);
    return schedule;
  },

  async setScheduleActive(actor, id, active) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const s = store.schedules.get(id);
    if (!s) throw new DataAccessError("not_found", "Schedule not found.");
    s.active = active;
    audit(store, actor.id, "schedule.updated", "schedule", id, active ? "Activated" : "Paused");
  },

  async generateServicesFromSchedules(actor, weeks, now) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const existing = new Set(
      [...store.services.values()].filter((s) => s.scheduleId).map((s) => `${s.scheduleId}:${toLocalParts(s.startsAt).date}`),
    );
    let created = 0;
    const today = toLocalParts(now.toISOString()).date;
    for (const schedule of store.schedules.values()) {
      if (!schedule.active) continue;
      for (let d = 0; d < weeks * 7; d++) {
        const day = new Date(`${today}T12:00:00Z`);
        day.setUTCDate(day.getUTCDate() + d);
        const date = day.toISOString().slice(0, 10);
        if (localWeekday(`${date}T12:00:00Z`) !== schedule.weekday) continue;
        const key = `${schedule.id}:${date}`;
        if (existing.has(key)) continue;
        const svc = buildServiceFromSchedule(schedule, date);
        if (Date.parse(svc.checkinClosesAt) <= now.getTime()) continue;
        store.services.set(svc.id, svc);
        existing.add(key);
        created++;
      }
    }
    audit(store, actor.id, "services.generated", "service", null, `Generated ${created} service(s)`);
    return { created };
  },

  // ---------------- QR tokens ----------------
  async getActiveQrToken(actor, serviceId) {
    requireCap(actor, "services:manage");
    const t = getPreviewStore().qrTokens.find((q) => q.serviceId === serviceId && !q.revokedAt);
    return t ? { id: t.id, serviceId: t.serviceId, createdAt: t.createdAt, expiresAt: t.expiresAt, revokedAt: t.revokedAt } : null;
  },

  async issueQrToken(actor, serviceId) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const svc = store.services.get(serviceId);
    if (!svc) throw new DataAccessError("not_found", "Service not found.");
    const nowIso = new Date().toISOString();
    for (const q of store.qrTokens) if (q.serviceId === serviceId && !q.revokedAt) q.revokedAt = nowIso;
    const id = randomUUID();
    // Only the hash is stored; the URL token is re-derived from the id when displayed.
    const token: QrTokenInfo = { id, serviceId, createdAt: nowIso, expiresAt: svc.checkinClosesAt, revokedAt: null };
    store.qrTokens.push({ ...token, tokenHash: hashQrToken(deriveQrToken(id)), createdBy: actor.id });
    audit(store, actor.id, "qr.issued", "service", serviceId, "QR code issued (previous codes revoked)");
    return token;
  },

  async revokeQrToken(actor, serviceId) {
    requireCap(actor, "services:manage");
    const store = getPreviewStore();
    const nowIso = new Date().toISOString();
    for (const q of store.qrTokens) if (q.serviceId === serviceId && !q.revokedAt) q.revokedAt = nowIso;
    audit(store, actor.id, "qr.revoked", "service", serviceId, "QR code revoked");
  },

  async resolveQrTokenHash(tokenHash, now) {
    const store = getPreviewStore();
    const t = store.qrTokens.find((q) => q.tokenHash === tokenHash);
    if (!t) return { state: "invalid" };
    if (t.revokedAt) return { state: "revoked" };
    if (t.expiresAt && Date.parse(t.expiresAt) <= now.getTime()) return { state: "expired" };
    const service = store.services.get(t.serviceId);
    if (!service) return { state: "invalid" };
    return { state: "valid", service, windowState: getCheckInWindowState(service, now) };
  },

  // ---------------- Attendance ----------------
  async checkIn(actor, tokenHash, now) {
    const store = getPreviewStore();
    if (!hitRateLimit(store, `checkin:${actor.id}`, 10, 60_000)) return { outcome: "rate_limited" };
    const person = store.persons.get(actor.id);
    if (!person?.profileComplete) return { outcome: "profile_incomplete" };

    const resolution = await previewRepository.resolveQrTokenHash(tokenHash, now);
    if (resolution.state !== "valid") {
      const map = { invalid: "invalid_token", revoked: "revoked_token", expired: "expired_token" } as const;
      return { outcome: map[resolution.state] };
    }
    const { service, windowState } = resolution;
    const svc = { id: service.id, title: service.title, startsAt: service.startsAt, endsAt: service.endsAt, serviceType: service.serviceType };

    // Idempotency first: a repeat scan reports the original check-in.
    const existing = store.attendance.find((a) => a.personId === actor.id && a.serviceId === service.id);
    if (existing) return { outcome: "already_checked_in", service: svc, checkedInAt: existing.checkedInAt };

    if (windowState === "upcoming") return { outcome: "not_open_yet", service: svc };
    if (windowState === "closed") return { outcome: "closed", service: svc };
    if (windowState === "cancelled") return { outcome: "cancelled", service: svc };

    const firstVisit = !store.attendance.some((a) => a.personId === actor.id);
    const checkedInAt = now.toISOString();
    store.attendance.push({ id: randomUUID(), personId: actor.id, serviceId: service.id, checkedInAt, method: "qr", status: "present", recordedBy: null });

    if (firstVisit) {
      // Mirrors public.check_in() in the Supabase migrations.
      person.firstSeenAt = checkedInAt;
      const ft = store.firstTimers.get(person.id);
      if (ft && !ft.firstVisitServiceId) ft.firstVisitServiceId = service.id;
      if (!store.cases.some((c) => c.personId === person.id && c.context === "first_visit")) {
        store.cases.push({
          id: randomUUID(), personId: person.id, context: "first_visit", serviceId: service.id,
          status: "pending_assignment", assignedTo: null, assignedBy: null, createdAt: checkedInAt, updatedAt: checkedInAt,
        });
      }
    }
    audit(store, actor.id, "attendance.checked_in", "attendance", service.id, "QR check-in");
    return { outcome: "checked_in", service: svc, checkedInAt, firstVisit };
  },

  async getOwnAttendanceForService(actor, serviceId) {
    const a = getPreviewStore().attendance.find((x) => x.personId === actor.id && x.serviceId === serviceId);
    return a ? { id: a.id, personId: a.personId, serviceId: a.serviceId, checkedInAt: a.checkedInAt, method: a.method, status: a.status } : null;
  },

  async listOwnAttendance(actor, limit) {
    const store = getPreviewStore();
    return store.attendance
      .filter((a) => a.personId === actor.id)
      .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
      .slice(0, limit)
      .flatMap((a) => {
        const service = store.services.get(a.serviceId);
        return service ? [{ id: a.id, personId: a.personId, serviceId: a.serviceId, checkedInAt: a.checkedInAt, method: a.method, status: a.status, service }] : [];
      });
  },

  async listAttendanceForService(actor, serviceId, search) {
    requireCap(actor, "attendance:view");
    const store = getPreviewStore();
    const firstBy = firstServiceByPerson(store);
    const q = search?.trim().toLowerCase();
    const rows: AttendanceRow[] = [];
    for (const a of store.attendance) {
      if (a.serviceId !== serviceId) continue;
      const p = store.persons.get(a.personId);
      if (!p) continue;
      const name = nameOf(p);
      if (q && !name.toLowerCase().includes(q) && !(p.phone ?? "").includes(q) && !(p.email ?? "").includes(q)) continue;
      rows.push({
        attendanceId: a.id, personId: p.id, name, phone: p.phone, email: p.email,
        checkedInAt: a.checkedInAt, method: a.method, firstVisit: firstBy.get(p.id) === serviceId,
      });
    }
    return rows.sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));
  },

  async recordManualAttendance(actor, serviceId, personId, method) {
    requireCap(actor, "attendance:correct");
    const store = getPreviewStore();
    if (!store.services.get(serviceId)) throw new DataAccessError("not_found", "Service not found.");
    const p = store.persons.get(personId);
    if (!p || p.mergedIntoId) throw new DataAccessError("not_found", "Member not found.");
    if (store.attendance.some((a) => a.personId === personId && a.serviceId === serviceId)) {
      throw new DataAccessError("conflict", `${nameOf(p)} is already recorded for this service.`);
    }
    const at = new Date().toISOString();
    if (!store.attendance.some((a) => a.personId === personId)) p.firstSeenAt = at;
    store.attendance.push({ id: randomUUID(), personId, serviceId, checkedInAt: at, method, status: "present", recordedBy: actor.id });
    audit(store, actor.id, "attendance.manual_added", "attendance", serviceId, `Manual attendance for ${nameOf(p)}`);
  },

  async removeAttendance(actor, attendanceId) {
    requireCap(actor, "attendance:correct");
    const store = getPreviewStore();
    const idx = store.attendance.findIndex((a) => a.id === attendanceId);
    if (idx === -1) throw new DataAccessError("not_found", "Record not found.");
    const [removed] = store.attendance.splice(idx, 1);
    audit(store, actor.id, "attendance.removed", "attendance", removed.serviceId, "Attendance record removed (correction)");
  },

  // ---------------- Reporting ----------------
  async listAttendance(actor, filters) {
    requireCap(actor, "attendance:view");
    const store = getPreviewStore();
    const rows = filterAttendance(store, filters)
      .filter((a) => {
        const p = store.persons.get(a.personId);
        return p && matchesSearch(p, filters.search);
      })
      .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt) || a.id.localeCompare(b.id));
    const firstBy = firstServiceByPerson(store);
    const { items, total } = pageOf(rows, filters.page, filters.pageSize);
    return {
      total,
      items: items.map<AttendanceEntry>((a) => {
        const p = store.persons.get(a.personId)!;
        const s = store.services.get(a.serviceId)!;
        return {
          attendanceId: a.id,
          personId: p.id,
          name: nameOf(p),
          phone: p.phone,
          email: p.email,
          checkedInAt: a.checkedInAt,
          method: a.method,
          firstVisit: firstBy.get(p.id) === a.serviceId,
          serviceId: s.id,
          serviceTitle: s.title,
          serviceStartsAt: s.startsAt,
        };
      }),
    };
  },

  async getAttendanceStats(actor, filters) {
    requireCap(actor, "attendance:view");
    const rows = filterAttendance(getPreviewStore(), filters);
    const qr = rows.filter((a) => a.method === "qr").length;
    return { total: rows.length, qr, manual: rows.length - qr };
  },

  async getDashboardTotals(actor, now) {
    requireCap(actor, "reports:view");
    const store = getPreviewStore();
    const registered = activePersons(store).filter((p) => p.authUserId !== null);
    const members = can(actor.roles, "members:view");
    const states = [...store.services.values()].map((s) => getCheckInWindowState(s, now));
    const open = states.filter((s) => s === "open").length;
    return {
      registeredMembers: members ? registered.length : null,
      newMembers: members ? registered.filter((p) => isNew(p, now)).length : null,
      totalAttendance: can(actor.roles, "attendance:view") ? store.attendance.length : null,
      activeServices: open + states.filter((s) => s === "upcoming").length,
      openForCheckIn: open,
    };
  },

  async getComparisonService(actor, serviceId) {
    requireCap(actor, "reports:view");
    const store = getPreviewStore();
    const svc = store.services.get(serviceId);
    return svc ? comparisonFor(store, svc) : null;
  },

  async getServiceSummary(actor, serviceId, comparisonServiceId) {
    requireCap(actor, "reports:view");
    const store = getPreviewStore();
    const service = store.services.get(serviceId);
    if (!service) return null;
    const comparison = comparisonServiceId ? (store.services.get(comparisonServiceId) ?? null) : comparisonFor(store, service);
    const current = attendeesOf(store, serviceId);
    const previous = comparison ? attendeesOf(store, comparison.id) : new Set<string>();
    const firstBy = firstServiceByPerson(store);
    const firstTimers = [...current].filter((id) => firstBy.get(id) === serviceId).length;
    const cameBack = [...previous].filter((id) => current.has(id)).length;
    const summary: ServiceSummary = {
      service,
      comparisonService: comparison,
      totalCheckIns: store.attendance.filter((a) => a.serviceId === serviceId).length,
      uniqueAttendees: current.size,
      firstTimers,
      returningAttendees: current.size - firstTimers,
      notPresentFromComparison: [...previous].filter((id) => !current.has(id)).length,
      comparisonAttendees: previous.size,
      followUpPending: store.cases.filter((c) => c.status === "new" || c.status === "pending_assignment").length,
      returnRate: previous.size > 0 ? cameBack / previous.size : null,
    };
    return summary;
  },

  async getAttendanceTrend(actor, limit, serviceType) {
    requireCap(actor, "reports:view");
    const store = getPreviewStore();
    const now = Date.now();
    const firstBy = firstServiceByPerson(store);
    const list = sortedServices(store)
      .filter((s) => (!serviceType || s.serviceType === serviceType) && Date.parse(s.startsAt) <= now && s.status !== "cancelled")
      .slice(-limit);
    return list.map<TrendPoint>((s) => {
      const people = attendeesOf(store, s.id);
      return {
        serviceId: s.id,
        label: formatShortDate(s.startsAt),
        startsAt: s.startsAt,
        attendees: people.size,
        firstTimers: [...people].filter((id) => firstBy.get(id) === s.id).length,
      };
    });
  },

  // ---------------- Follow-up ----------------
  async listFollowUpCases(actor, filters) {
    if (!can(actor.roles, "followup:manage") && !can(actor.roles, "followup:work")) {
      throw new DataAccessError("forbidden", "Not permitted.");
    }
    const store = getPreviewStore();
    const includeEmail = can(actor.roles, "followup:manage");
    const q = filters.search?.trim().toLowerCase();
    return store.cases
      .filter((c) => visibleCase(actor, c))
      .filter((c) => !filters.context || c.context === filters.context)
      .filter((c) => !filters.serviceId || c.serviceId === filters.serviceId)
      .filter((c) => {
        if (!filters.status) return true;
        if (filters.status === "open") return isFollowUpOpen(c.status);
        return c.status === filters.status;
      })
      .filter((c) => {
        if (!filters.assigneeId) return true;
        if (filters.assigneeId === "unassigned") return c.assignedTo === null;
        return c.assignedTo === filters.assigneeId;
      })
      .map((c) => caseView(store, c, includeEmail))
      .filter((c) => !q || c.personName.toLowerCase().includes(q) || (c.phone ?? "").includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getFollowUpActivities(actor, caseId) {
    const store = getPreviewStore();
    const c = store.cases.find((x) => x.id === caseId);
    if (!c || !visibleCase(actor, c)) throw new DataAccessError("not_found", "Case not found.");
    return store.activities
      .filter((a) => a.caseId === caseId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((a) => ({
        id: a.id, caseId: a.caseId, actorName: nameOf(store.persons.get(a.actorId)),
        activityType: a.activityType, outcome: a.outcome, note: a.note, createdAt: a.createdAt,
      }));
  },

  async assignFollowUp(actor, caseId, assigneeId) {
    requireCap(actor, "followup:manage");
    const store = getPreviewStore();
    const c = store.cases.find((x) => x.id === caseId);
    if (!c) throw new DataAccessError("not_found", "Case not found.");
    const isStaff = store.roles.some((r) => r.userId === assigneeId && can([r.role], "followup:work"));
    if (!isStaff) throw new DataAccessError("invalid", "That person is not on the follow-up team.");
    c.assignedTo = assigneeId;
    c.assignedBy = actor.id;
    if (c.status === "new" || c.status === "pending_assignment") c.status = "assigned";
    c.updatedAt = new Date().toISOString();
    audit(store, actor.id, "followup.assigned", "follow_up", caseId, `Assigned to ${nameOf(store.persons.get(assigneeId))}`);
  },

  async recordFollowUpActivity(actor, input) {
    requireCap(actor, "followup:work");
    const store = getPreviewStore();
    const c = store.cases.find((x) => x.id === input.caseId);
    if (!c || !visibleCase(actor, c)) throw new DataAccessError("not_found", "Case not found.");
    if (!isFollowUpOpen(c.status)) throw new DataAccessError("conflict", "This follow-up is already closed.");
    const at = new Date().toISOString();
    store.activities.push({
      id: randomUUID(), caseId: c.id, actorId: actor.id, activityType: input.activityType,
      outcome: input.outcome, note: input.note?.trim() || null, createdAt: at,
    });
    c.status = nextStatusAfterActivity(c.status, input.outcome);
    c.updatedAt = at;
    audit(store, actor.id, "followup.activity", "follow_up", c.id, `Recorded ${input.activityType} (${input.outcome})`);
  },

  async completeFollowUp(actor, caseId) {
    requireCap(actor, "followup:work");
    const store = getPreviewStore();
    const c = store.cases.find((x) => x.id === caseId);
    if (!c || !visibleCase(actor, c)) throw new DataAccessError("not_found", "Case not found.");
    if (!isFollowUpOpen(c.status)) return;
    c.status = "completed";
    c.updatedAt = new Date().toISOString();
    audit(store, actor.id, "followup.completed", "follow_up", c.id, "Marked complete");
  },

  async openNotPresentCases(actor, serviceId, comparisonServiceId) {
    requireCap(actor, "followup:manage");
    const store = getPreviewStore();
    const current = attendeesOf(store, serviceId);
    const previous = attendeesOf(store, comparisonServiceId);
    let created = 0;
    const at = new Date().toISOString();
    for (const personId of previous) {
      if (current.has(personId)) continue;
      const exists = store.cases.some((c) => c.personId === personId && c.serviceId === serviceId && c.context === "not_present");
      if (exists) continue;
      store.cases.push({
        id: randomUUID(), personId, context: "not_present", serviceId, status: "pending_assignment",
        assignedTo: null, assignedBy: null, createdAt: at, updatedAt: at,
      });
      created++;
    }
    audit(store, actor.id, "followup.opened_not_present", "follow_up", serviceId, `Opened ${created} case(s)`);
    return { created };
  },

  async listFollowUpStaff(actor) {
    requireCap(actor, "followup:manage");
    const store = getPreviewStore();
    const ids = new Set(store.roles.filter((r) => can([r.role], "followup:work")).map((r) => r.userId));
    return [...ids]
      .map((id) => ({ id, name: nameOf(store.persons.get(id)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  // ---------------- Members ----------------
  async getFollowUpCounts(actor) {
    requireCap(actor, "followup:work");
    const manage = can(actor.roles, "followup:manage");
    const cases = [...getPreviewStore().cases.values()].filter((c) => manage || c.assignedTo === actor.id);
    const open = cases.filter((c) => isFollowUpOpen(c.status));
    return {
      total: cases.length,
      open: open.length,
      unassigned: open.filter((c) => !c.assignedTo).length,
      completed: cases.length - open.length,
    };
  },

  async listMembers(actor, filters, now) {
    requireCap(actor, "members:view");
    const store = getPreviewStore();
    const all = activePersons(store).filter((p) => {
      if (!matchesSearch(p, filters.search)) return false;
      switch (filters.category) {
        case "new":
          return isNew(p, now);
        case "first_timer":
          return p.firstTimerFlag;
        case "never_attended":
          return !p.firstSeenAt;
        case "incomplete":
          return p.authUserId !== null && !p.profileComplete;
        case "no_account":
          return p.authUserId === null;
        default:
          return true;
      }
    });
    all.sort((a, b) => (filters.sort === "newest" ? b.createdAt.localeCompare(a.createdAt) : nameOf(a).localeCompare(nameOf(b))));
    const { items, total } = pageOf(all, filters.page, filters.pageSize);
    return { total, items: items.map((p) => ({ ...memberItem(store, p), createdAt: p.createdAt })) };
  },

  async getMember(actor, id) {
    requireCap(actor, "members:view");
    const store = getPreviewStore();
    const p = store.persons.get(id);
    if (!p || p.mergedIntoId) return null;
    const seesFollowUp = can(actor.roles, "followup:manage");
    const ft = seesFollowUp ? store.firstTimers.get(id) : undefined;
    return {
      ...toProfile(p),
      hasAccount: p.authUserId !== null,
      firstTimerDetails: ft
        ? { referralSource: ft.referralSource, referralSourceOther: ft.referralSourceOther, preferredContactPeriod: ft.preferredContactPeriod }
        : null,
      followUps: seesFollowUp
        ? [...store.cases.values()]
            .filter((c) => c.personId === id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((c) => ({
              id: c.id,
              context: c.context,
              status: c.status,
              serviceTitle: store.services.get(c.serviceId)?.title ?? "",
              serviceStartsAt: store.services.get(c.serviceId)?.startsAt ?? c.createdAt,
              createdAt: c.createdAt,
            }))
        : null,
    };
  },

  async updateMember(actor, id, input) {
    requireCap(actor, "members:merge");
    const store = getPreviewStore();
    const p = store.persons.get(id);
    if (!p || p.mergedIntoId) throw new DataAccessError("not_found", "Member not found.");
    Object.assign(p, input);
    audit(store, actor.id, "member.updated", "profile", id, `Edited member details for ${nameOf(p)}`);
  },

  async searchMembers(actor, query, limit) {
    requireCap(actor, "members:view");
    const store = getPreviewStore();
    const q = query.trim().toLowerCase();
    const phone = normalisePhone(query);
    return activePersons(store)
      .filter((p) => {
        if (!q) return true;
        return nameOf(p).toLowerCase().includes(q) || (p.email ?? "").includes(q) || (phone !== null && p.phone === phone);
      })
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
      .slice(0, limit)
      .map((p) => memberItem(store, p));
  },

  async listDuplicateCandidates(actor) {
    requireCap(actor, "members:merge");
    const store = getPreviewStore();
    const groups: DuplicateCandidate[] = [];
    const by = (key: "email" | "phone") => {
      const map = new Map<string, PPerson[]>();
      for (const p of activePersons(store)) {
        const v = p[key]?.toLowerCase();
        if (!v) continue;
        map.set(v, [...(map.get(v) ?? []), p]);
      }
      for (const list of map.values()) {
        if (list.length > 1) groups.push({ matchOn: key, people: list.map((p) => memberItem(store, p)) });
      }
    };
    by("email");
    by("phone");
    return groups;
  },

  async mergeProfiles(actor, keepId, removeId) {
    requireCap(actor, "members:merge");
    const store = getPreviewStore();
    const keep = store.persons.get(keepId);
    const remove = store.persons.get(removeId);
    if (!keep || !remove || keep.mergedIntoId || remove.mergedIntoId) throw new DataAccessError("not_found", "Record not found.");
    if (remove.authUserId) {
      throw new DataAccessError("conflict", "The record being merged away has a sign-in account. Keep that record instead, or resolve manually.");
    }
    const keepServices = new Set(store.attendance.filter((a) => a.personId === keepId).map((a) => a.serviceId));
    store.attendance = store.attendance.filter((a) => {
      if (a.personId !== removeId) return true;
      if (keepServices.has(a.serviceId)) return false; // keep unique (person, service)
      a.personId = keepId;
      return true;
    });
    for (const c of store.cases) if (c.personId === removeId) c.personId = keepId;
    const firstAt = store.attendance.filter((a) => a.personId === keepId).map((a) => a.checkedInAt).sort()[0];
    keep.firstSeenAt = firstAt ?? keep.firstSeenAt;
    keep.phone ??= remove.phone;
    keep.email ??= remove.email;
    remove.mergedIntoId = keepId;
    audit(store, actor.id, "members.merged", "profile", keepId, "Merged a duplicate record");
  },

  // ---------------- Announcements ----------------
  async listLiveAnnouncements(now, limit) {
    return [...getPreviewStore().announcements.values()]
      .filter((a) => isAnnouncementLive(a, now))
      .sort((a, b) => (b.publishAt ?? b.createdAt).localeCompare(a.publishAt ?? a.createdAt))
      .slice(0, limit)
      .map(toAnnouncement);
  },

  async getLiveAnnouncement(id, now) {
    const a = getPreviewStore().announcements.get(id);
    return a && isAnnouncementLive(a, now) ? toAnnouncement(a) : null;
  },

  async listAllAnnouncements(actor) {
    requireCap(actor, "announcements:manage");
    return [...getPreviewStore().announcements.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toAnnouncement);
  },

  async getAnnouncement(actor, id) {
    requireCap(actor, "announcements:manage");
    const a = getPreviewStore().announcements.get(id);
    return a ? toAnnouncement(a) : null;
  },

  async createAnnouncement(actor, input, image) {
    requireCap(actor, "announcements:manage");
    const store = getPreviewStore();
    const at = new Date().toISOString();
    let imageId: string | null = null;
    if (image) {
      imageId = randomUUID();
      store.media.set(imageId, image);
    }
    const a: PAnnouncement = { id: randomUUID(), ...input, imageId, createdBy: actor.id, createdAt: at, updatedAt: at };
    store.announcements.set(a.id, a);
    audit(store, actor.id, "announcement.created", "announcement", a.id, `Created "${a.title}"`);
    return toAnnouncement(a);
  },

  async updateAnnouncement(actor, id, input, image) {
    requireCap(actor, "announcements:manage");
    const store = getPreviewStore();
    const a = store.announcements.get(id);
    if (!a) throw new DataAccessError("not_found", "Announcement not found.");
    Object.assign(a, input, { updatedAt: new Date().toISOString() });
    if (image === "remove" || image) {
      if (a.imageId) store.media.delete(a.imageId);
      a.imageId = null;
    }
    if (image && image !== "remove") {
      a.imageId = randomUUID();
      store.media.set(a.imageId, image);
    }
    audit(store, actor.id, "announcement.updated", "announcement", id, `Updated "${a.title}"`);
    return toAnnouncement(a);
  },

  async setAnnouncementStatus(actor, id, status) {
    requireCap(actor, "announcements:manage");
    const store = getPreviewStore();
    const a = store.announcements.get(id);
    if (!a) throw new DataAccessError("not_found", "Announcement not found.");
    a.status = status;
    if (status === "published" && !a.publishAt) a.publishAt = new Date().toISOString();
    a.updatedAt = new Date().toISOString();
    audit(store, actor.id, "announcement.status", "announcement", id, `Status → ${status}`);
  },

  // ---------------- Roles ----------------
  async listRoleAssignments(actor) {
    requireCap(actor, "roles:manage");
    const store = getPreviewStore();
    return store.roles
      .map((r) => {
        const p = store.persons.get(r.userId);
        return {
          id: r.id, userId: r.userId, userName: nameOf(p), userEmail: p?.email ?? null, role: r.role,
          assignedByName: r.assignedBy ? nameOf(store.persons.get(r.assignedBy)) : null, createdAt: r.createdAt,
        };
      })
      .sort((a, b) => a.userName.localeCompare(b.userName));
  },

  async assignRole(actor, email, role) {
    requireCap(actor, "roles:manage");
    const store = getPreviewStore();
    const user = [...store.users.values()].find((u) => u.email === email);
    if (!user || !user.emailVerified) {
      throw new DataAccessError("not_found", "No verified account uses that email. The person must register and verify first.");
    }
    if (store.roles.some((r) => r.userId === user.id && r.role === role)) {
      throw new DataAccessError("conflict", "That person already has this role.");
    }
    store.roles.push({ id: randomUUID(), userId: user.id, role, assignedBy: actor.id, createdAt: new Date().toISOString() });
    audit(store, actor.id, "role.assigned", "admin_role", user.id, `Assigned ${role}`);
  },

  async revokeRole(actor, assignmentId) {
    requireCap(actor, "roles:manage");
    const store = getPreviewStore();
    const r = store.roles.find((x) => x.id === assignmentId);
    if (!r) throw new DataAccessError("not_found", "Role assignment not found.");
    if (r.role === "super_admin") {
      if (r.userId === actor.id) throw new DataAccessError("conflict", "You cannot remove your own super administrator role.");
      if (store.roles.filter((x) => x.role === "super_admin").length <= 1) {
        throw new DataAccessError("conflict", "At least one super administrator must remain.");
      }
    }
    store.roles = store.roles.filter((x) => x.id !== assignmentId);
    audit(store, actor.id, "role.revoked", "admin_role", r.userId, `Revoked ${r.role}`);
  },

  async listAuditLog(actor, limit) {
    requireCap(actor, "roles:manage");
    const store = getPreviewStore();
    return store.audit.slice(0, limit).map((e) => ({
      id: e.id,
      actorName: e.actorId ? nameOf(store.persons.get(e.actorId)) : null,
      action: e.action,
      entityType: e.entityType,
      at: e.at,
      summary: e.summary,
    }));
  },
};
