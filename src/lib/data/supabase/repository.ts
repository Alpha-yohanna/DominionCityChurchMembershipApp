import "server-only";
import { randomUUID } from "node:crypto";
import { can, canAny, type Capability } from "@/lib/auth/permissions";
import {
  DataAccessError,
  NEW_MEMBER_DAYS,
  type Actor,
  type AttendanceFilters,
  type Repository,
  type ServiceInput,
  type UploadedImage,
} from "@/lib/data/repository";
import { formatShortDate } from "@/lib/datetime";
import { getCheckInWindowState } from "@/lib/domain/rules";
import type {
  Announcement,
  AnnouncementStatus,
  AttendanceEntry,
  AttendanceRecord,
  AttendanceRow,
  AuditEntry,
  CheckInMethod,
  CheckInResult,
  ContactPeriod,
  DuplicateCandidate,
  FollowUpActivity,
  FollowUpCase,
  FollowUpContext,
  FollowUpStatus,
  Gender,
  MemberListItem,
  QrTokenInfo,
  ReferralSource,
  RoleAssignment,
  Service,
  ServiceSchedule,
  ServiceStatus,
  ServiceSummary,
  ServiceType,
  StaffMember,
  TrendPoint,
} from "@/lib/domain/types";
import type { PostgrestError } from "@supabase/supabase-js";
import { normalisePhone } from "@/lib/phone";
import { deriveQrToken, hashQrToken } from "@/lib/qr/token";
import { createSupabasePublicClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { toDataAccessError, unwrap } from "./errors";

/**
 * Supabase implementation of the Repository contract.
 *
 * Reads of simple records are plain selects under Row Level Security. Writes,
 * reports and lists that combine people's data are SQL functions
 * (supabase/migrations/*_functions.sql) that identify the caller from the
 * session, check capabilities, and return JSON in the domain-type shape. The
 * capability checks here only turn an empty RLS result into a clear error; the
 * database is what enforces access.
 */

const FLYER_BUCKET = "announcement-images";
const FLYER_EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: string) => UUID.test(v);

function requireId(id: string, what: string): string {
  if (!isUuid(id)) throw new DataAccessError("not_found", `${what} not found.`);
  return id;
}

function requireAny(actor: Actor, ...caps: Capability[]) {
  if (!canAny(actor.roles, caps)) throw new DataAccessError("forbidden", "You do not have permission to do that.");
}

/** Calls a SQL function as the signed-in user. */
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createSupabaseServerClient();
  return unwrap(await supabase.rpc(fn, args)) as T;
}

const iso = (v: string) => new Date(v).toISOString();
const isoOrNull = (v: string | null) => (v ? iso(v) : null);

// ---------- Row mapping ----------

interface ServiceRow {
  id: string;
  title: string;
  service_type: ServiceType;
  starts_at: string;
  ends_at: string;
  checkin_opens_at: string;
  checkin_closes_at: string;
  status: ServiceStatus;
  schedule_id: string | null;
  created_at: string;
}
const SERVICE_COLUMNS =
  "id, title, service_type, starts_at, ends_at, checkin_opens_at, checkin_closes_at, status, schedule_id, created_at";

const toService = (r: ServiceRow): Service => ({
  id: r.id,
  title: r.title,
  serviceType: r.service_type,
  startsAt: iso(r.starts_at),
  endsAt: iso(r.ends_at),
  checkinOpensAt: iso(r.checkin_opens_at),
  checkinClosesAt: iso(r.checkin_closes_at),
  status: r.status,
  scheduleId: r.schedule_id,
  createdAt: iso(r.created_at),
});

const toServiceArgs = (i: ServiceInput) => ({
  p_title: i.title,
  p_service_type: i.serviceType,
  p_starts_at: i.startsAt,
  p_ends_at: i.endsAt,
  p_checkin_opens_at: i.checkinOpensAt,
  p_checkin_closes_at: i.checkinClosesAt,
});

interface AttendanceDbRow {
  id: string;
  person_id: string;
  service_id: string;
  checked_in_at: string;
  method: CheckInMethod;
}
const ATTENDANCE_COLUMNS = "id, person_id, service_id, checked_in_at, method";

const toAttendance = (r: AttendanceDbRow): AttendanceRecord => ({
  id: r.id,
  personId: r.person_id,
  serviceId: r.service_id,
  checkedInAt: iso(r.checked_in_at),
  method: r.method,
  status: "present",
});

interface AnnouncementRow {
  id: string;
  title: string;
  description: string;
  image_path: string | null;
  publish_at: string | null;
  expires_at: string | null;
  status: AnnouncementStatus;
  created_at: string;
  updated_at: string;
}
const ANNOUNCEMENT_COLUMNS = "id, title, description, image_path, publish_at, expires_at, status, created_at, updated_at";

const toAnnouncement = (r: AnnouncementRow): Announcement => ({
  id: r.id,
  title: r.title,
  description: r.description,
  imageUrl: r.image_path ? createSupabasePublicClient().storage.from(FLYER_BUCKET).getPublicUrl(r.image_path).data.publicUrl : null,
  publishAt: isoOrNull(r.publish_at),
  expiresAt: isoOrNull(r.expires_at),
  status: r.status,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

// ---------- Flyers ----------

async function uploadFlyer(image: UploadedImage): Promise<string> {
  const path = `${randomUUID()}.${FLYER_EXTENSIONS[image.contentType]}`;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.storage
    .from(FLYER_BUCKET)
    .upload(path, image.bytes, { contentType: image.contentType, cacheControl: "31536000" });
  if (error) throw new DataAccessError("unavailable", `Flyer upload failed: ${error.message}`);
  return path;
}

/** Best effort: a leftover file is harmless, so it never fails the save. */
async function removeFlyer(path: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.storage.from(FLYER_BUCKET).remove([path]);
  if (error) console.error("[storage] could not remove flyer:", error.message);
}

/** Uploads first, then saves; the new file is removed again if saving fails. */
async function withFlyer<T>(image: UploadedImage | null, save: (path: string | null) => Promise<T>): Promise<T> {
  const path = image ? await uploadFlyer(image) : null;
  try {
    return await save(path);
  } catch (err) {
    if (path) await removeFlyer(path);
    throw err;
  }
}

// ---------- Lists and counts ----------

/** Row counts arrive separately from the (empty) body of a count query. */
function countOf(res: { count: number | null; error: PostgrestError | null }): number {
  if (res.error) throw toDataAccessError(res.error);
  if (res.count === null) throw new DataAccessError("unavailable", "The database did not return a count.");
  return res.count;
}

/**
 * One PostgREST `or` filter per word, so "Ada Obi" matches first + last name.
 * Values are quoted; characters that could break out of the quotes or act as
 * wildcards are dropped.
 */
function searchFilters(search: string | undefined): string[] {
  const words = (search ?? "").replace(/["\\%*]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 6);
  const contains = (columns: string[], w: string) => columns.map((c) => `${c}.ilike."%${w}%"`).join(",");
  const phone = normalisePhone(search ?? "");
  if (phone) return [`phone.eq."${phone}"`];
  return words.map((w) => contains(["first_name", "last_name", "email", "phone"], w));
}

const pageRange = (page: number, pageSize: number) => [(page - 1) * pageSize, page * pageSize - 1] as const;

/** PostgREST answers a page past the end with this error; treat it as an empty page. */
const isPastLastPage = (e: PostgrestError | null) => e?.code === "PGRST103";

interface AttendanceEntryRow extends AttendanceDbRow {
  person: { first_name: string; last_name: string; email: string | null; phone: string | null; first_seen_at: string | null };
  service: { title: string; starts_at: string };
}

const validAttendanceFilters = (f: AttendanceFilters) =>
  (!f.serviceId || isUuid(f.serviceId)) && (!f.personId || isUuid(f.personId));

export const supabaseRepository: Repository = {
  // ---------------- Profiles ----------------
  async getOwnProfile(actor) {
    const supabase = await createSupabaseServerClient();
    const p = unwrap(
      await supabase
        .from("people")
        .select("id, first_name, last_name, email, phone, date_of_birth, gender, first_timer_flag, first_seen_at, profile_complete, created_at")
        .eq("id", actor.id)
        .maybeSingle(),
    );
    if (!p) return null;
    return {
      id: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      email: p.email,
      phone: p.phone,
      dateOfBirth: p.date_of_birth,
      gender: p.gender as Gender | null,
      firstTimerFlag: p.first_timer_flag,
      firstSeenAt: isoOrNull(p.first_seen_at),
      profileComplete: p.profile_complete,
      createdAt: iso(p.created_at),
    };
  },

  async completeProfile(_actor, input) {
    await rpc("complete_profile", {
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_phone: normalisePhone(input.phone),
      p_date_of_birth: input.dateOfBirth,
      p_gender: input.gender,
      p_first_timer: input.firstTimer,
      p_referral_source: input.firstTimerDetails?.referralSource ?? null,
      p_referral_source_other: input.firstTimerDetails?.referralSourceOther ?? null,
      p_preferred_contact_period: input.firstTimerDetails?.preferredContactPeriod ?? null,
    });
  },

  async updateOwnProfile(_actor, input) {
    await rpc("update_own_profile", {
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_phone: normalisePhone(input.phone),
    });
  },

  // ---------------- Services ----------------
  async listServices(actor, opts = {}) {
    requireAny(actor, "services:manage", "reports:view", "attendance:view", "followup:manage");
    const supabase = await createSupabaseServerClient();
    let query = supabase.from("services").select(SERVICE_COLUMNS).order("starts_at", { ascending: false });
    if (opts.from) query = query.gte("starts_at", opts.from);
    if (opts.to) query = query.lte("starts_at", opts.to);
    if (opts.limit) query = query.limit(opts.limit);
    return unwrap(await query.overrideTypes<ServiceRow[], { merge: false }>())!.map(toService);
  },

  async getService(actor, id) {
    requireAny(actor, "admin:access");
    if (!isUuid(id)) return null;
    const supabase = await createSupabaseServerClient();
    const row = unwrap(await supabase.from("services").select(SERVICE_COLUMNS).eq("id", id).maybeSingle<ServiceRow>());
    return row && toService(row);
  },

  async getUpcomingServices(now, limit) {
    const supabase = await createSupabaseServerClient();
    const rows = unwrap(
      await supabase
        .from("services")
        .select(SERVICE_COLUMNS)
        .neq("status", "cancelled")
        .gt("checkin_closes_at", now.toISOString())
        .order("starts_at")
        .limit(limit)
        .overrideTypes<ServiceRow[], { merge: false }>(),
    );
    return rows!.map(toService);
  },

  async createService(_actor, input) {
    return rpc<Service>("create_service", toServiceArgs(input));
  },

  async updateService(_actor, id, input) {
    return rpc<Service>("update_service", { p_id: requireId(id, "Service"), ...toServiceArgs(input) });
  },

  async setServiceStatus(_actor, id, status) {
    await rpc("set_service_status", { p_id: requireId(id, "Service"), p_status: status });
  },

  async listSchedules(actor) {
    requireAny(actor, "services:manage");
    const supabase = await createSupabaseServerClient();
    const rows = unwrap(
      await supabase
        .from("service_schedules")
        .select(
          "id, title, service_type, weekday, start_time, duration_minutes, checkin_opens_minutes_before, checkin_closes_minutes_after, active",
        )
        .order("weekday")
        .order("start_time"),
    );
    return rows!.map<ServiceSchedule>((r) => ({
      id: r.id,
      title: r.title,
      serviceType: r.service_type as ServiceType,
      weekday: r.weekday,
      startTime: String(r.start_time).slice(0, 5),
      durationMinutes: r.duration_minutes,
      checkinOpensMinutesBefore: r.checkin_opens_minutes_before,
      checkinClosesMinutesAfter: r.checkin_closes_minutes_after,
      active: r.active,
    }));
  },

  async createSchedule(_actor, input) {
    const id = await rpc<string>("create_schedule", {
      p_title: input.title,
      p_service_type: input.serviceType,
      p_weekday: input.weekday,
      p_start_time: input.startTime,
      p_duration_minutes: input.durationMinutes,
      p_checkin_opens_minutes_before: input.checkinOpensMinutesBefore,
      p_checkin_closes_minutes_after: input.checkinClosesMinutesAfter,
    });
    return { id, ...input, active: true };
  },

  async setScheduleActive(_actor, id, active) {
    await rpc("set_schedule_active", { p_id: requireId(id, "Schedule"), p_active: active });
  },

  async generateServicesFromSchedules(_actor, weeks) {
    return { created: await rpc<number>("generate_services", { p_weeks: weeks }) };
  },

  // ---------------- QR tokens ----------------
  async getActiveQrToken(actor, serviceId) {
    requireAny(actor, "services:manage");
    if (!isUuid(serviceId)) return null;
    const supabase = await createSupabaseServerClient();
    const t = unwrap(
      await supabase
        .from("service_qr_tokens")
        .select("id, service_id, created_at, expires_at, revoked_at")
        .eq("service_id", serviceId)
        .is("revoked_at", null)
        .maybeSingle(),
    );
    if (!t) return null;
    return { id: t.id, serviceId: t.service_id, createdAt: iso(t.created_at), expiresAt: isoOrNull(t.expires_at), revokedAt: null };
  },

  async issueQrToken(_actor, serviceId) {
    // Only the hash leaves this server; the URL token is re-derived from the id when displayed.
    const id = randomUUID();
    return rpc<QrTokenInfo>("issue_qr_token", {
      p_service_id: requireId(serviceId, "Service"),
      p_token_id: id,
      p_token_hash: hashQrToken(deriveQrToken(id)),
    });
  },

  async revokeQrToken(_actor, serviceId) {
    await rpc("revoke_qr_token", { p_service_id: requireId(serviceId, "Service") });
  },

  async resolveQrTokenHash(tokenHash, now) {
    // Runs before sign-in too, so it always uses the signed-out client.
    const { data, error } = await createSupabasePublicClient().rpc("resolve_qr_token", { p_token_hash: tokenHash });
    if (error) throw toDataAccessError(error);
    const res = data as { state: "valid"; service: Service } | { state: "invalid" | "revoked" | "expired" };
    return res.state === "valid" ? { ...res, windowState: getCheckInWindowState(res.service, now) } : res;
  },

  // ---------------- Attendance ----------------
  async checkIn(_actor, tokenHash) {
    // The database clock decides the window and the recorded time.
    return rpc<CheckInResult>("check_in", { p_token_hash: tokenHash });
  },

  async getOwnAttendanceForService(actor, serviceId) {
    const supabase = await createSupabaseServerClient();
    const row = unwrap(
      await supabase
        .from("attendance")
        .select(ATTENDANCE_COLUMNS)
        .eq("person_id", actor.id)
        .eq("service_id", serviceId)
        .maybeSingle<AttendanceDbRow>(),
    );
    return row && toAttendance(row);
  },

  async listOwnAttendance(actor, limit) {
    const supabase = await createSupabaseServerClient();
    const rows = unwrap(
      await supabase
        .from("attendance")
        .select(`${ATTENDANCE_COLUMNS}, service:services!inner(${SERVICE_COLUMNS})`)
        .eq("person_id", actor.id)
        .order("checked_in_at", { ascending: false })
        .limit(limit)
        .overrideTypes<Array<AttendanceDbRow & { service: ServiceRow }>, { merge: false }>(),
    );
    return rows!.map((r) => ({ ...toAttendance(r), service: toService(r.service) }));
  },

  async listAttendanceForService(_actor, serviceId, search) {
    return rpc<AttendanceRow[]>("list_service_attendance", {
      p_service_id: requireId(serviceId, "Service"),
      p_search: search ?? null,
    });
  },

  async recordManualAttendance(_actor, serviceId, personId) {
    await rpc("record_manual_attendance", {
      p_service_id: requireId(serviceId, "Service"),
      p_person_id: requireId(personId, "Member"),
    });
  },

  async removeAttendance(_actor, attendanceId) {
    await rpc("remove_attendance", { p_id: requireId(attendanceId, "Record") });
  },

  async listAttendance(actor, filters) {
    requireAny(actor, "attendance:view");
    if (!validAttendanceFilters(filters)) return { items: [], total: 0 };
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from("attendance")
      .select(
        `${ATTENDANCE_COLUMNS}, person:people!attendance_person_id_fkey!inner(first_name, last_name, email, phone, first_seen_at), service:services!inner(title, starts_at)`,
        { count: "exact" },
      );
    if (filters.serviceId) query = query.eq("service_id", filters.serviceId);
    if (filters.personId) query = query.eq("person_id", filters.personId);
    if (filters.from) query = query.gte("service.starts_at", filters.from);
    if (filters.before) query = query.lt("service.starts_at", filters.before);
    for (const f of searchFilters(filters.search)) query = query.or(f, { referencedTable: "person" });
    const res = await query
      .order("checked_in_at", { ascending: false })
      .order("id")
      .range(...pageRange(filters.page, filters.pageSize))
      .overrideTypes<AttendanceEntryRow[], { merge: false }>();
    if (isPastLastPage(res.error)) return { items: [], total: res.count ?? 0 };
    const items = unwrap(res)!.map<AttendanceEntry>((r) => ({
      attendanceId: r.id,
      personId: r.person_id,
      name: `${r.person.first_name} ${r.person.last_name}`.trim(),
      phone: r.person.phone,
      email: r.person.email,
      checkedInAt: iso(r.checked_in_at),
      method: r.method,
      // first_seen_at is kept equal to the person's earliest check-in.
      firstVisit: r.person.first_seen_at === r.checked_in_at,
      serviceId: r.service_id,
      serviceTitle: r.service.title,
      serviceStartsAt: iso(r.service.starts_at),
    }));
    return { items, total: countOf(res) };
  },

  async getAttendanceStats(actor, filters) {
    requireAny(actor, "attendance:view");
    if (!validAttendanceFilters(filters)) return { total: 0, qr: 0, manual: 0 };
    const supabase = await createSupabaseServerClient();
    const count = async (method: CheckInMethod) => {
      let query = supabase
        .from("attendance")
        .select("id, service:services!inner(starts_at)", { count: "exact", head: true })
        .eq("method", method);
      if (filters.serviceId) query = query.eq("service_id", filters.serviceId);
      if (filters.personId) query = query.eq("person_id", filters.personId);
      if (filters.from) query = query.gte("service.starts_at", filters.from);
      if (filters.before) query = query.lt("service.starts_at", filters.before);
      return countOf(await query);
    };
    const [qr, manual] = await Promise.all([count("qr"), count("manual")]);
    return { total: qr + manual, qr, manual };
  },

  // ---------------- Reporting ----------------
  async getDashboardTotals(actor, now) {
    requireAny(actor, "reports:view");
    const supabase = await createSupabaseServerClient();
    // Row Level Security would silently count only the viewer's own rows, so
    // figures the role may not see are left out rather than shown wrong.
    const members = can(actor.roles, "members:view");
    const attendance = can(actor.roles, "attendance:view");
    const newSince = new Date(now.getTime() - NEW_MEMBER_DAYS * 86_400_000).toISOString();
    const people = () =>
      supabase.from("people").select("id", { count: "exact", head: true }).is("merged_into_id", null).not("auth_user_id", "is", null);
    const [registeredMembers, newMembers, totalAttendance, active] = await Promise.all([
      members ? people().then(countOf) : null,
      members ? people().gte("created_at", newSince).then(countOf) : null,
      attendance ? supabase.from("attendance").select("id", { count: "exact", head: true }).then(countOf) : null,
      supabase
        .from("services")
        .select(SERVICE_COLUMNS)
        .in("status", ["scheduled", "open"])
        .gt("checkin_closes_at", now.toISOString())
        .overrideTypes<ServiceRow[], { merge: false }>(),
    ]);
    const activeServices = unwrap(active)!.map(toService);
    return {
      registeredMembers,
      newMembers,
      totalAttendance,
      activeServices: activeServices.length,
      openForCheckIn: activeServices.filter((s) => getCheckInWindowState(s, now) === "open").length,
    };
  },

  async getComparisonService(actor, serviceId) {
    requireAny(actor, "reports:view");
    const service = await supabaseRepository.getService(actor, serviceId);
    if (!service) return null;
    const supabase = await createSupabaseServerClient();
    const row = unwrap(
      await supabase
        .from("services")
        .select(SERVICE_COLUMNS)
        .eq("service_type", service.serviceType)
        .lt("starts_at", service.startsAt)
        .neq("status", "cancelled")
        .order("starts_at", { ascending: false })
        .limit(1)
        .maybeSingle<ServiceRow>(),
    );
    return row && toService(row);
  },

  async getServiceSummary(_actor, serviceId, comparisonServiceId) {
    if (!isUuid(serviceId)) return null;
    return rpc<ServiceSummary | null>("get_service_summary", {
      p_service_id: serviceId,
      p_comparison_id: comparisonServiceId && isUuid(comparisonServiceId) ? comparisonServiceId : null,
    });
  },

  async getAttendanceTrend(_actor, limit, serviceType) {
    const points = await rpc<Array<Omit<TrendPoint, "label">>>("get_attendance_trend", {
      p_limit: limit,
      p_service_type: serviceType ?? null,
    });
    return points.map((p) => ({ ...p, label: formatShortDate(p.startsAt) }));
  },

  // ---------------- Follow-up ----------------
  async listFollowUpCases(_actor, filters) {
    const { assigneeId, serviceId, status } = filters;
    const unassigned = assigneeId === "unassigned";
    // Filters come from the URL; an id that can't exist matches nothing.
    if ((serviceId && !isUuid(serviceId)) || (assigneeId && !unassigned && !isUuid(assigneeId))) return [];
    return rpc<FollowUpCase[]>("list_follow_up_cases", {
      p_context: filters.context ?? null,
      p_status: status && status !== "open" ? status : null,
      p_open_only: status === "open",
      p_service_id: serviceId || null,
      p_assignee_id: assigneeId && !unassigned ? assigneeId : null,
      p_unassigned: unassigned,
      p_search: filters.search ?? null,
    });
  },

  async getFollowUpActivities(_actor, caseId) {
    return rpc<FollowUpActivity[]>("list_follow_up_activities", { p_case_id: requireId(caseId, "Case") });
  },

  async assignFollowUp(_actor, caseId, assigneeId) {
    if (!isUuid(assigneeId)) throw new DataAccessError("invalid", "That person is not on the follow-up team.");
    await rpc("assign_follow_up", { p_case_id: requireId(caseId, "Case"), p_assignee_id: assigneeId });
  },

  async recordFollowUpActivity(_actor, input) {
    await rpc("record_follow_up_activity", {
      p_case_id: requireId(input.caseId, "Case"),
      p_activity_type: input.activityType,
      p_outcome: input.outcome,
      p_note: input.note ?? null,
    });
  },

  async completeFollowUp(_actor, caseId) {
    await rpc("complete_follow_up", { p_case_id: requireId(caseId, "Case") });
  },

  async openNotPresentCases(_actor, serviceId, comparisonServiceId) {
    const created = await rpc<number>("open_not_present_cases", {
      p_service_id: requireId(serviceId, "Service"),
      p_comparison_id: requireId(comparisonServiceId, "Service"),
    });
    return { created };
  },

  async listFollowUpStaff() {
    return rpc<StaffMember[]>("list_follow_up_staff");
  },

  async getFollowUpCounts(actor) {
    requireAny(actor, "followup:work");
    const supabase = await createSupabaseServerClient();
    const cases = () => supabase.from("follow_up_cases").select("id", { count: "exact", head: true });
    const closed = "(completed,no_further_contact)";
    const [total, open, unassigned] = await Promise.all([
      cases().then(countOf),
      cases().not("status", "in", closed).then(countOf),
      cases().not("status", "in", closed).is("assigned_to", null).then(countOf),
    ]);
    return { total, open, unassigned, completed: total - open };
  },

  // ---------------- Members ----------------
  async listMembers(actor, filters, now) {
    requireAny(actor, "members:view");
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from("people")
      .select(
        "id, auth_user_id, first_name, last_name, email, phone, first_seen_at, created_at, visits:attendance!attendance_person_id_fkey(count), last:attendance!attendance_person_id_fkey(checked_in_at)",
        { count: "exact" },
      )
      .is("merged_into_id", null);
    switch (filters.category) {
      case "new":
        query = query
          .not("auth_user_id", "is", null)
          .gte("created_at", new Date(now.getTime() - NEW_MEMBER_DAYS * 86_400_000).toISOString());
        break;
      case "first_timer":
        query = query.eq("first_timer_flag", true);
        break;
      case "never_attended":
        query = query.is("first_seen_at", null);
        break;
      case "incomplete":
        query = query.not("auth_user_id", "is", null).eq("profile_complete", false);
        break;
      case "no_account":
        query = query.is("auth_user_id", null);
        break;
    }
    for (const f of searchFilters(filters.search)) query = query.or(f);
    query =
      filters.sort === "newest"
        ? query.order("created_at", { ascending: false })
        : query.order("first_name").order("last_name");
    const res = await query
      .order("id")
      .order("checked_in_at", { referencedTable: "last", ascending: false })
      .limit(1, { referencedTable: "last" })
      .range(...pageRange(filters.page, filters.pageSize))
      .overrideTypes<
        Array<{
          id: string;
          auth_user_id: string | null;
          first_name: string;
          last_name: string;
          email: string | null;
          phone: string | null;
          first_seen_at: string | null;
          created_at: string;
          visits: Array<{ count: number }>;
          last: Array<{ checked_in_at: string }>;
        }>,
        { merge: false }
      >();
    if (isPastLastPage(res.error)) return { items: [], total: res.count ?? 0 };
    const items = unwrap(res)!.map((p) => ({
      id: p.id,
      name: `${p.first_name} ${p.last_name}`.trim(),
      email: p.email,
      phone: p.phone,
      firstSeenAt: isoOrNull(p.first_seen_at),
      attendanceCount: p.visits[0]?.count ?? 0,
      lastAttendedAt: isoOrNull(p.last[0]?.checked_in_at ?? null),
      hasAccount: p.auth_user_id !== null,
      createdAt: iso(p.created_at),
    }));
    return { items, total: countOf(res) };
  },

  async getMember(actor, id) {
    requireAny(actor, "members:view");
    if (!isUuid(id)) return null;
    const seesFollowUp = can(actor.roles, "followup:manage");
    const supabase = await createSupabaseServerClient();
    const [personRes, detailsRes, casesRes] = await Promise.all([
      supabase
        .from("people")
        .select(
          "id, auth_user_id, first_name, last_name, email, phone, date_of_birth, gender, first_timer_flag, first_seen_at, profile_complete, created_at",
        )
        .eq("id", id)
        .is("merged_into_id", null)
        .maybeSingle(),
      seesFollowUp
        ? supabase
            .from("first_timer_details")
            .select("referral_source, referral_source_other, preferred_contact_period")
            .eq("person_id", id)
            .maybeSingle()
        : null,
      seesFollowUp
        ? supabase
            .from("follow_up_cases")
            .select("id, context, status, created_at, service:services!inner(title, starts_at)")
            .eq("person_id", id)
            .order("created_at", { ascending: false })
            .overrideTypes<
              Array<{
                id: string;
                context: FollowUpContext;
                status: FollowUpStatus;
                created_at: string;
                service: { title: string; starts_at: string };
              }>,
              { merge: false }
            >()
        : null,
    ]);
    const p = unwrap(personRes);
    if (!p) return null;
    const details = detailsRes && unwrap(detailsRes);
    const cases = casesRes && unwrap(casesRes);
    return {
      id: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      email: p.email,
      phone: p.phone,
      dateOfBirth: p.date_of_birth,
      gender: p.gender as Gender | null,
      firstTimerFlag: p.first_timer_flag,
      firstSeenAt: isoOrNull(p.first_seen_at),
      profileComplete: p.profile_complete,
      createdAt: iso(p.created_at),
      hasAccount: p.auth_user_id !== null,
      firstTimerDetails: details && {
        referralSource: details.referral_source as ReferralSource,
        referralSourceOther: details.referral_source_other,
        preferredContactPeriod: details.preferred_contact_period as ContactPeriod,
      },
      followUps:
        cases &&
        cases.map((c) => ({
          id: c.id,
          context: c.context,
          status: c.status,
          serviceTitle: c.service.title,
          serviceStartsAt: iso(c.service.starts_at),
          createdAt: iso(c.created_at),
        })),
    };
  },

  async updateMember(_actor, id, input) {
    await rpc("admin_update_member", {
      p_id: requireId(id, "Member"),
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_phone: input.phone,
      p_date_of_birth: input.dateOfBirth,
      p_gender: input.gender,
    });
  },

  async searchMembers(_actor, query, limit) {
    return rpc<MemberListItem[]>("search_members", { p_query: query, p_phone: normalisePhone(query), p_limit: limit });
  },

  async listDuplicateCandidates() {
    return rpc<DuplicateCandidate[]>("list_duplicate_candidates");
  },

  async mergeProfiles(_actor, keepId, removeId) {
    await rpc("merge_people", { p_keep_id: requireId(keepId, "Record"), p_remove_id: requireId(removeId, "Record") });
  },

  // ---------------- Announcements ----------------
  async listLiveAnnouncements(now, limit) {
    // Called inside "use cache": the signed-out client only ever sees live items.
    const at = now.toISOString();
    const rows = unwrap(
      await createSupabasePublicClient()
        .from("announcements")
        .select(ANNOUNCEMENT_COLUMNS)
        .eq("status", "published")
        .lte("publish_at", at)
        .or(`expires_at.is.null,expires_at.gt.${at}`)
        .order("publish_at", { ascending: false })
        .limit(limit)
        .overrideTypes<AnnouncementRow[], { merge: false }>(),
    );
    return rows!.map(toAnnouncement);
  },

  async getLiveAnnouncement(id) {
    if (!isUuid(id)) return null;
    const row = unwrap(
      await createSupabasePublicClient().from("announcements").select(ANNOUNCEMENT_COLUMNS).eq("id", id).maybeSingle<AnnouncementRow>(),
    );
    return row && toAnnouncement(row);
  },

  async listAllAnnouncements(actor) {
    requireAny(actor, "announcements:manage");
    const supabase = await createSupabaseServerClient();
    const rows = unwrap(
      await supabase
        .from("announcements")
        .select(ANNOUNCEMENT_COLUMNS)
        .order("updated_at", { ascending: false })
        .overrideTypes<AnnouncementRow[], { merge: false }>(),
    );
    return rows!.map(toAnnouncement);
  },

  async getAnnouncement(actor, id) {
    requireAny(actor, "announcements:manage");
    if (!isUuid(id)) return null;
    const supabase = await createSupabaseServerClient();
    const row = unwrap(await supabase.from("announcements").select(ANNOUNCEMENT_COLUMNS).eq("id", id).maybeSingle<AnnouncementRow>());
    return row && toAnnouncement(row);
  },

  async createAnnouncement(actor, input, image) {
    requireAny(actor, "announcements:manage");
    return withFlyer(image, async (path) =>
      toAnnouncement(
        await rpc<AnnouncementRow>("create_announcement", {
          p_title: input.title,
          p_description: input.description,
          p_publish_at: input.publishAt,
          p_expires_at: input.expiresAt,
          p_status: input.status,
          p_image_path: path,
        }),
      ),
    );
  },

  async updateAnnouncement(actor, id, input, image) {
    requireAny(actor, "announcements:manage");
    requireId(id, "Announcement");
    const supabase = await createSupabaseServerClient();
    const before = unwrap(
      await supabase.from("announcements").select("image_path").eq("id", id).maybeSingle<{ image_path: string | null }>(),
    );
    const saved = await withFlyer(image === "remove" ? null : image, async (path) =>
      toAnnouncement(
        await rpc<AnnouncementRow>("update_announcement", {
          p_id: id,
          p_title: input.title,
          p_description: input.description,
          p_publish_at: input.publishAt,
          p_expires_at: input.expiresAt,
          p_status: input.status,
          p_change_image: image !== null,
          p_image_path: path,
        }),
      ),
    );
    if (image !== null && before?.image_path) await removeFlyer(before.image_path);
    return saved;
  },

  async setAnnouncementStatus(_actor, id, status) {
    await rpc("set_announcement_status", { p_id: requireId(id, "Announcement"), p_status: status });
  },

  // ---------------- Roles ----------------
  async listRoleAssignments() {
    return rpc<RoleAssignment[]>("list_role_assignments");
  },

  async assignRole(_actor, email, role) {
    await rpc("assign_role", { p_email: email, p_role: role });
  },

  async revokeRole(_actor, assignmentId) {
    await rpc("revoke_role", { p_assignment_id: requireId(assignmentId, "Role assignment") });
  },

  async listAuditLog(_actor, limit) {
    return rpc<AuditEntry[]>("list_audit_log", { p_limit: limit });
  },
};
