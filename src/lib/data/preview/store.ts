import "server-only";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import type {
  AdminRole,
  AnnouncementStatus,
  CheckInMethod,
  ContactPeriod,
  FollowUpActivityType,
  FollowUpContext,
  FollowUpOutcome,
  FollowUpStatus,
  Gender,
  ReferralSource,
  Service,
  ServiceSchedule,
} from "@/lib/domain/types";
import { addMinutes, fromLocalParts, localWeekday, toLocalParts } from "@/lib/datetime";

/**
 * PREVIEW MODE ONLY — in-memory sample data.
 *
 * Exists so the complete frontend can be exercised before Supabase is
 * connected. Everything here is fictional, lives only in server memory, and
 * resets whenever the server restarts. It is never used when Supabase is
 * configured (see src/lib/data/index.ts).
 */

export interface PUser {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  emailVerified: boolean;
  otp: { hash: string; expiresAt: number; attempts: number } | null;
}

export interface PPerson {
  id: string;
  authUserId: string | null;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  firstTimerFlag: boolean;
  firstSeenAt: string | null;
  profileComplete: boolean;
  mergedIntoId: string | null;
  createdAt: string;
}

export interface PFirstTimer {
  personId: string;
  referralSource: ReferralSource;
  referralSourceOther: string | null;
  preferredContactPeriod: ContactPeriod;
  firstVisitServiceId: string | null;
  createdAt: string;
}

export interface PQrToken {
  id: string;
  serviceId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdBy: string;
}

export interface PAttendance {
  id: string;
  personId: string;
  serviceId: string;
  checkedInAt: string;
  method: CheckInMethod;
  status: "present";
  recordedBy: string | null;
}

export interface PCase {
  id: string;
  personId: string;
  context: FollowUpContext;
  serviceId: string;
  status: FollowUpStatus;
  assignedTo: string | null;
  assignedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PActivity {
  id: string;
  caseId: string;
  actorId: string;
  activityType: FollowUpActivityType;
  outcome: FollowUpOutcome;
  note: string | null;
  createdAt: string;
}

export interface PAnnouncement {
  id: string;
  title: string;
  description: string;
  imageId: string | null;
  publishAt: string | null;
  expiresAt: string | null;
  status: AnnouncementStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PRole {
  id: string;
  userId: string;
  role: AdminRole;
  assignedBy: string | null;
  createdAt: string;
}

export interface PAudit {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  at: string;
  summary: string;
}

export interface PreviewStore {
  users: Map<string, PUser>;
  persons: Map<string, PPerson>;
  firstTimers: Map<string, PFirstTimer>;
  services: Map<string, Service>;
  schedules: Map<string, ServiceSchedule>;
  qrTokens: PQrToken[];
  attendance: PAttendance[];
  cases: PCase[];
  activities: PActivity[];
  announcements: Map<string, PAnnouncement>;
  media: Map<string, { contentType: string; bytes: Uint8Array }>;
  roles: PRole[];
  audit: PAudit[];
  rateLimits: Map<string, { count: number; resetAt: number }>;
}

export const PREVIEW_PASSWORD = "Preview2026";

export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 32).toString("hex");
}

function makeUserRecord(email: string, password: string, verified: boolean): PUser {
  const salt = randomBytes(16).toString("hex");
  return {
    id: randomUUID(),
    email,
    salt,
    passwordHash: hashPassword(password, salt),
    emailVerified: verified,
    otp: null,
  };
}

/** Deterministic PRNG so the sample dataset is stable across restarts. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "Adaeze", "Tobi", "Chiamaka", "Emeka", "Funmilayo", "Ifeanyi", "Kemi", "Oluwaseun", "Ngozi", "Babatunde",
  "Amaka", "Segun", "Ifeoma", "Yetunde", "Chidi", "Bisola", "Uche", "Damilola", "Nkechi", "Kunle",
  "Zainab", "Obinna", "Temitope", "Halima", "Femi", "Ebere", "Ayodele", "Chinonso", "Folake", "Ikenna",
  "Morenike", "Tunde", "Ogechi", "Rotimi", "Adanna", "Gbenga", "Ifunanya", "Bolaji", "Somto", "Jumoke",
];
const LAST_NAMES = [
  "Okonkwo", "Adebayo", "Eze", "Ogunleye", "Nwosu", "Balogun", "Okafor", "Afolabi", "Chukwu", "Bello",
  "Oyelaran", "Nnamdi", "Adeyemi", "Ibrahim", "Olaniyan", "Uzor", "Fashola", "Obi", "Akinola", "Ezeani",
];
const REFERRALS: ReferralSource[] = [
  "friend_family", "invited_by_member", "social_media", "event_programme", "online_search", "walk_in",
];
const PERIODS: ContactPeriod[] = ["morning", "afternoon", "evening", "anytime"];

function seed(now: Date): PreviewStore {
  const rand = mulberry32(2026);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const nowIso = now.toISOString();

  const store: PreviewStore = {
    users: new Map(),
    persons: new Map(),
    firstTimers: new Map(),
    services: new Map(),
    schedules: new Map(),
    qrTokens: [],
    attendance: [],
    cases: [],
    activities: [],
    announcements: new Map(),
    media: new Map(),
    roles: [],
    audit: [],
    rateLimits: new Map(),
  };

  // ----- Staff & demo accounts (sign in with PREVIEW_PASSWORD) -----
  const accounts: Array<{ email: string; first: string; last: string; roles: AdminRole[] }> = [
    { email: "member@preview.local", first: "Daniel", last: "Okafor", roles: [] },
    { email: "super@preview.local", first: "Grace", last: "Adeyemi", roles: ["super_admin"] },
    { email: "attendance@preview.local", first: "Samuel", last: "Eze", roles: ["attendance_admin"] },
    { email: "content@preview.local", first: "Ruth", last: "Bello", roles: ["content_admin"] },
    { email: "leader@preview.local", first: "Joshua", last: "Ibrahim", roles: ["leadership_viewer"] },
    { email: "volunteer@preview.local", first: "Esther", last: "Nwosu", roles: ["follow_up_volunteer"] },
    { email: "volunteer2@preview.local", first: "Peter", last: "Afolabi", roles: ["follow_up_volunteer"] },
  ];
  const superId: string[] = [];
  const volunteerIds: string[] = [];
  const accountPersonIds: string[] = [];
  for (const [i, a] of accounts.entries()) {
    const user = makeUserRecord(a.email, PREVIEW_PASSWORD, true);
    store.users.set(user.id, user);
    store.persons.set(user.id, {
      id: user.id,
      authUserId: user.id,
      firstName: a.first,
      lastName: a.last,
      email: a.email,
      phone: `+23480300000${(i + 10).toString().padStart(2, "0")}`,
      dateOfBirth: `198${i}-0${(i % 9) + 1}-1${i}`,
      gender: i % 2 === 0 ? "male" : "female",
      firstTimerFlag: false,
      firstSeenAt: null,
      profileComplete: true,
      mergedIntoId: null,
      createdAt: addMinutes(nowIso, -60 * 24 * 120),
    });
    accountPersonIds.push(user.id);
    for (const role of a.roles) {
      store.roles.push({ id: randomUUID(), userId: user.id, role, assignedBy: null, createdAt: addMinutes(nowIso, -60 * 24 * 90) });
      if (role === "super_admin") superId.push(user.id);
      if (role === "follow_up_volunteer") volunteerIds.push(user.id);
    }
  }
  const adminId = superId[0];

  // ----- Congregation (records without sign-in accounts, as if imported) -----
  const congregation: Array<{ id: string; regularity: number; joinWeek: number }> = [];
  for (let i = 0; i < 64; i++) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7) % LAST_NAMES.length];
    const id = randomUUID();
    const phoneSuffix = (1000000 + i * 7919).toString().slice(-7);
    store.persons.set(id, {
      id,
      authUserId: null,
      firstName: first,
      lastName: last,
      email: `${first}.${last}${i}`.toLowerCase() + "@example.com",
      phone: `+234${pick(["803", "806", "813", "703", "905", "816"])}${phoneSuffix}`,
      dateOfBirth: `19${70 + (i % 30)}-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
      gender: i % 2 === 0 ? "female" : "male",
      firstTimerFlag: false,
      firstSeenAt: null,
      profileComplete: true,
      mergedIntoId: null,
      createdAt: addMinutes(nowIso, -60 * 24 * 100),
    });
    // ~20% joined during the last 5 weeks (week 0 = oldest of 8).
    const joinWeek = i < 50 ? 0 : 3 + (i % 5);
    congregation.push({ id, regularity: 0.35 + rand() * 0.6, joinWeek });
  }
  for (const id of accountPersonIds) congregation.push({ id, regularity: 0.85, joinWeek: 0 });

  // ----- Recurring schedules -----
  const sunday: ServiceSchedule = {
    id: randomUUID(),
    title: "Sunday Celebration Service",
    serviceType: "sunday",
    weekday: 0,
    startTime: "08:00",
    durationMinutes: 180,
    checkinOpensMinutesBefore: 60,
    checkinClosesMinutesAfter: 150,
    active: true,
  };
  const midweek: ServiceSchedule = {
    id: randomUUID(),
    title: "Midweek Service",
    serviceType: "midweek",
    weekday: 3,
    startTime: "17:30",
    durationMinutes: 120,
    checkinOpensMinutesBefore: 45,
    checkinClosesMinutesAfter: 90,
    active: true,
  };
  store.schedules.set(sunday.id, sunday);
  store.schedules.set(midweek.id, midweek);

  // Past 8 weeks + next 2 weeks of services for both schedules.
  const today = toLocalParts(nowIso).date;
  const todayWeekday = localWeekday(nowIso);
  for (const schedule of [sunday, midweek]) {
    const daysBack = (todayWeekday - schedule.weekday + 7) % 7;
    for (let w = -8; w <= 2; w++) {
      const base = new Date(`${today}T12:00:00Z`);
      base.setUTCDate(base.getUTCDate() - daysBack + w * 7);
      const date = base.toISOString().slice(0, 10);
      const svc = buildServiceFromSchedule(schedule, date);
      store.services.set(svc.id, svc);
    }
  }
  const all = [...store.services.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const s of all) {
    if (Date.parse(s.checkinClosesAt) <= now.getTime()) s.status = "closed";
  }
  // Open check-in on the next service so the preview check-in flow works immediately.
  const next = all.find((s) => Date.parse(s.checkinClosesAt) > now.getTime());
  if (next) next.status = "open";

  // ----- Attendance for past services -----
  const past = all.filter((s) => s.status === "closed");
  const sundays = past.filter((s) => s.serviceType === "sunday");
  const weekIndexOf = (s: Service) => {
    const idx = sundays.findIndex((x) => x.startsAt > s.startsAt);
    return idx === -1 ? sundays.length : idx;
  };
  for (const s of past) {
    const week = weekIndexOf(s);
    const factor = s.serviceType === "sunday" ? 1 : 0.55;
    for (const member of congregation) {
      if (week < member.joinWeek) continue;
      const isJoinService = week === member.joinWeek && s.serviceType === "sunday" && member.joinWeek > 0;
      if (!isJoinService && rand() > member.regularity * factor) continue;
      const checkedInAt = addMinutes(s.startsAt, Math.floor(rand() * 70) - 40);
      store.attendance.push({
        id: randomUUID(),
        personId: member.id,
        serviceId: s.id,
        checkedInAt,
        method: rand() > 0.08 ? "qr" : "manual",
        status: "present",
        recordedBy: null,
      });
    }
  }
  // Dedupe safeguard — the unique (person, service) rule holds in the seed too.
  const seen = new Set<string>();
  store.attendance = store.attendance.filter((a) => {
    const k = `${a.personId}:${a.serviceId}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // First-seen + first-timer details + follow-up cases for recent first visits.
  const byPerson = new Map<string, PAttendance[]>();
  for (const a of store.attendance) {
    const list = byPerson.get(a.personId) ?? [];
    list.push(a);
    byPerson.set(a.personId, list);
  }
  const statuses: FollowUpStatus[] = ["pending_assignment", "assigned", "contact_attempted", "contacted", "completed"];
  let caseIdx = 0;
  for (const member of congregation) {
    const list = (byPerson.get(member.id) ?? []).sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));
    const person = store.persons.get(member.id)!;
    if (list.length === 0) continue;
    person.firstSeenAt = list[0].checkedInAt;
    if (member.joinWeek === 0) continue;
    person.firstTimerFlag = true;
    store.firstTimers.set(member.id, {
      personId: member.id,
      referralSource: pick(REFERRALS),
      referralSourceOther: null,
      preferredContactPeriod: pick(PERIODS),
      firstVisitServiceId: list[0].serviceId,
      createdAt: list[0].checkedInAt,
    });
    const status = statuses[caseIdx++ % statuses.length];
    const assignedTo = status === "pending_assignment" ? null : volunteerIds[caseIdx % volunteerIds.length];
    const created = list[0].checkedInAt;
    const c: PCase = {
      id: randomUUID(),
      personId: member.id,
      context: "first_visit",
      serviceId: list[0].serviceId,
      status,
      assignedTo,
      assignedBy: assignedTo ? adminId : null,
      createdAt: created,
      updatedAt: addMinutes(created, 60 * 30),
    };
    store.cases.push(c);
    if (status === "contact_attempted" || status === "contacted" || status === "completed") {
      store.activities.push({
        id: randomUUID(),
        caseId: c.id,
        actorId: assignedTo!,
        activityType: "call",
        outcome: status === "contact_attempted" ? "no_answer" : "reached",
        note: status === "contact_attempted" ? "Will try again in the evening." : "Thanked them for visiting; shared service times.",
        createdAt: addMinutes(created, 60 * 28),
      });
    }
  }

  // A likely duplicate pair: a manually captured record sharing a phone number.
  const someone = store.persons.get(congregation[4].id)!;
  const dupId = randomUUID();
  store.persons.set(dupId, {
    ...someone,
    id: dupId,
    email: null,
    firstName: someone.firstName,
    lastName: someone.lastName,
    firstSeenAt: null,
    createdAt: addMinutes(nowIso, -60 * 24 * 10),
  });

  // ----- Announcements (sample content) -----
  const ann = (
    title: string,
    description: string,
    publishOffsetDays: number | null,
    expiryOffsetDays: number | null,
    status: AnnouncementStatus,
  ) => {
    const id = randomUUID();
    store.announcements.set(id, {
      id,
      title,
      description,
      imageId: null,
      publishAt: publishOffsetDays === null ? null : addMinutes(nowIso, publishOffsetDays * 24 * 60),
      expiresAt: expiryOffsetDays === null ? null : addMinutes(nowIso, expiryOffsetDays * 24 * 60),
      status,
      createdBy: adminId,
      createdAt: addMinutes(nowIso, -60 * 24 * 14),
      updatedAt: addMinutes(nowIso, -60 * 24 * 2),
    });
  };
  ann(
    "Welcome to the Ado Road member app",
    "You can now check in to services by scanning the QR code at the entrance, see what's happening this week, and keep your details up to date in one place.",
    -6, null, "published",
  );
  ann(
    "Workers' meeting this Saturday",
    "All departments are invited to the monthly workers' meeting in the main auditorium. Please arrive 15 minutes early so we can start on time.",
    -2, 4, "published",
  );
  ann(
    "Join the follow-up team",
    "Do you enjoy making people feel welcome? The follow-up team calls first-time guests during the week. Speak to the welcome desk after service to sign up.",
    -1, 21, "published",
  );
  ann("New members' class", "Our next new members' class starts soon. Details will be shared here.", 3, 30, "published");
  ann("Last month's prayer week", "Thank you to everyone who joined us for the week of prayer.", -40, -10, "published");
  ann("Building project update (draft)", "Draft update for review by the content team.", null, null, "draft");

  store.audit.push({
    id: randomUUID(),
    actorId: null,
    action: "preview.seeded",
    entityType: "system",
    entityId: null,
    at: nowIso,
    summary: "Preview sample data generated",
  });
  return store;
}

export function buildServiceFromSchedule(schedule: ServiceSchedule, localDate: string): Service {
  const startsAt = fromLocalParts(localDate, schedule.startTime);
  return {
    id: randomUUID(),
    title: schedule.title,
    serviceType: schedule.serviceType,
    startsAt,
    endsAt: addMinutes(startsAt, schedule.durationMinutes),
    checkinOpensAt: addMinutes(startsAt, -schedule.checkinOpensMinutesBefore),
    checkinClosesAt: addMinutes(startsAt, schedule.checkinClosesMinutesAfter),
    status: "scheduled",
    scheduleId: schedule.id,
    createdAt: new Date().toISOString(),
  };
}

const globalForStore = globalThis as unknown as { __dcPreviewStore?: PreviewStore };

export function getPreviewStore(): PreviewStore {
  globalForStore.__dcPreviewStore ??= seed(new Date());
  return globalForStore.__dcPreviewStore;
}

export function newUserRecord(email: string, password: string): PUser {
  return makeUserRecord(email, password, false);
}
