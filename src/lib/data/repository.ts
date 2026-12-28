import type {
  AdminRole,
  Announcement,
  AnnouncementStatus,
  AttendanceEntry,
  AttendanceRecord,
  AttendanceStats,
  AuditEntry,
  AttendanceRow,
  CheckInMethod,
  CheckInResult,
  DashboardTotals,
  DuplicateCandidate,
  FirstTimerDetails,
  FollowUpActivity,
  FollowUpActivityType,
  FollowUpCase,
  FollowUpContext,
  FollowUpCounts,
  FollowUpOutcome,
  FollowUpStatus,
  Gender,
  MemberDetail,
  MemberListItem,
  Profile,
  QrTokenInfo,
  RoleAssignment,
  Service,
  ServiceSchedule,
  ServiceStatus,
  ServiceSummary,
  ServiceType,
  SessionUser,
  StaffMember,
  TokenResolution,
  TrendPoint,
} from "@/lib/domain/types";

/**
 * The data-access contract for the whole app.
 *
 * Every method that touches member data receives the acting user. Adapters
 * MUST enforce scope themselves (the Supabase adapter via RLS + SECURITY
 * DEFINER functions; the preview adapter in code). Server actions also check
 * capabilities first, so authorisation is enforced in depth, never only in UI.
 */

export class DataAccessError extends Error {
  constructor(
    public readonly code: "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable",
    message: string,
  ) {
    super(message);
    this.name = "DataAccessError";
  }
}

export interface Actor {
  id: string;
  roles: readonly AdminRole[];
}

// ---------- Auth ----------

export type SignUpResult =
  | { ok: true; email: string; previewCode?: string }
  | { ok: false; error: "email_taken" | "rate_limited" | "unavailable" };

export type SignInResult =
  | { ok: true; user: SessionUser }
  | { ok: false; error: "invalid_credentials" | "email_not_verified" | "rate_limited" | "unavailable" };

export type VerifyOtpResult =
  | { ok: true; user: SessionUser }
  | { ok: false; error: "invalid_or_expired" | "rate_limited" | "unavailable" };

export interface AuthService {
  getSessionUser(): Promise<SessionUser | null>;
  signUp(input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<SignUpResult>;
  verifyEmailOtp(email: string, token: string): Promise<VerifyOtpResult>;
  resendEmailOtp(email: string): Promise<{ ok: boolean; previewCode?: string }>;
  signIn(email: string, password: string): Promise<SignInResult>;
  signOut(): Promise<void>;
}

// ---------- Inputs ----------

export interface CompleteProfileInput {
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  gender: Gender;
  firstTimer: boolean;
  firstTimerDetails: FirstTimerDetails | null;
}

export interface ServiceInput {
  title: string;
  serviceType: ServiceType;
  startsAt: string;
  endsAt: string;
  checkinOpensAt: string;
  checkinClosesAt: string;
}

export type ScheduleInput = Omit<ServiceSchedule, "id" | "active">;

export interface AnnouncementInput {
  title: string;
  description: string;
  publishAt: string | null;
  expiresAt: string | null;
  status: AnnouncementStatus;
}

export interface UploadedImage {
  contentType: string;
  bytes: Uint8Array;
}

export interface FollowUpFilters {
  context?: FollowUpContext;
  status?: FollowUpStatus | "open";
  serviceId?: string;
  assigneeId?: string | "unassigned";
  search?: string;
}

export const MEMBER_CATEGORIES = ["new", "first_timer", "never_attended", "incomplete", "no_account"] as const;
export type MemberCategory = (typeof MEMBER_CATEGORIES)[number];

/** How long a registration counts as "new". */
export const NEW_MEMBER_DAYS = 30;

export interface MemberFilters {
  search?: string;
  category?: MemberCategory;
  sort?: "name" | "newest";
  page: number;
  pageSize: number;
}

export interface UpdateMemberInput {
  firstName: string;
  lastName: string;
  phone: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
}

export interface AttendanceFilters {
  serviceId?: string;
  personId?: string;
  /** Service start time, inclusive lower and exclusive upper bound (ISO). */
  from?: string;
  before?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

// ---------- Repository ----------

export interface Repository {
  // Profiles
  getOwnProfile(actor: Actor): Promise<Profile | null>;
  completeProfile(actor: Actor, input: CompleteProfileInput): Promise<void>;
  updateOwnProfile(actor: Actor, input: { firstName: string; lastName: string; phone: string }): Promise<void>;

  // Services
  listServices(actor: Actor, opts?: { from?: string; to?: string; limit?: number }): Promise<Service[]>;
  getService(actor: Actor, id: string): Promise<Service | null>;
  /** Public-safe: the next service a member could attend (no member data). */
  getUpcomingServices(now: Date, limit: number): Promise<Service[]>;
  createService(actor: Actor, input: ServiceInput): Promise<Service>;
  updateService(actor: Actor, id: string, input: ServiceInput): Promise<Service>;
  setServiceStatus(actor: Actor, id: string, status: ServiceStatus): Promise<void>;
  listSchedules(actor: Actor): Promise<ServiceSchedule[]>;
  createSchedule(actor: Actor, input: ScheduleInput): Promise<ServiceSchedule>;
  setScheduleActive(actor: Actor, id: string, active: boolean): Promise<void>;
  /** Idempotent: never creates two services for the same schedule + date. */
  generateServicesFromSchedules(actor: Actor, weeks: number, now: Date): Promise<{ created: number }>;

  // QR tokens
  getActiveQrToken(actor: Actor, serviceId: string): Promise<QrTokenInfo | null>;
  /** Revokes any active token for the service and issues a new one. */
  issueQrToken(actor: Actor, serviceId: string): Promise<QrTokenInfo>;
  revokeQrToken(actor: Actor, serviceId: string): Promise<void>;
  resolveQrTokenHash(tokenHash: string, now: Date): Promise<TokenResolution>;

  // Attendance
  /** Atomic + idempotent: unique (person, service) at the storage layer. */
  checkIn(actor: Actor, tokenHash: string, now: Date): Promise<CheckInResult>;
  getOwnAttendanceForService(actor: Actor, serviceId: string): Promise<AttendanceRecord | null>;
  listOwnAttendance(actor: Actor, limit: number): Promise<Array<AttendanceRecord & { service: Service }>>;
  listAttendanceForService(actor: Actor, serviceId: string, search?: string): Promise<AttendanceRow[]>;
  recordManualAttendance(actor: Actor, serviceId: string, personId: string, method: CheckInMethod): Promise<void>;
  removeAttendance(actor: Actor, attendanceId: string): Promise<void>;
  /** Newest check-ins first, across services. */
  listAttendance(
    actor: Actor,
    filters: AttendanceFilters & { search?: string; page: number; pageSize: number },
  ): Promise<Page<AttendanceEntry>>;
  getAttendanceStats(actor: Actor, filters: AttendanceFilters): Promise<AttendanceStats>;

  // Reporting (aggregate)
  getDashboardTotals(actor: Actor, now: Date): Promise<DashboardTotals>;
  getServiceSummary(actor: Actor, serviceId: string, comparisonServiceId?: string): Promise<ServiceSummary | null>;
  getAttendanceTrend(actor: Actor, limit: number, serviceType?: ServiceType): Promise<TrendPoint[]>;
  /** Default comparison = the most recent earlier service of the same type. */
  getComparisonService(actor: Actor, serviceId: string): Promise<Service | null>;

  // Follow-up
  listFollowUpCases(actor: Actor, filters: FollowUpFilters): Promise<FollowUpCase[]>;
  getFollowUpActivities(actor: Actor, caseId: string): Promise<FollowUpActivity[]>;
  assignFollowUp(actor: Actor, caseId: string, assigneeId: string): Promise<void>;
  recordFollowUpActivity(
    actor: Actor,
    input: { caseId: string; activityType: FollowUpActivityType; outcome: FollowUpOutcome; note?: string },
  ): Promise<void>;
  completeFollowUp(actor: Actor, caseId: string): Promise<void>;
  /** Opens "not present" cases for comparison attendees missing from the service. Idempotent. */
  openNotPresentCases(actor: Actor, serviceId: string, comparisonServiceId: string): Promise<{ created: number }>;
  listFollowUpStaff(actor: Actor): Promise<StaffMember[]>;
  /** Counts only the cases the actor may see. */
  getFollowUpCounts(actor: Actor): Promise<FollowUpCounts>;

  // Members
  listMembers(actor: Actor, filters: MemberFilters, now: Date): Promise<Page<MemberListItem & { createdAt: string }>>;
  getMember(actor: Actor, id: string): Promise<MemberDetail | null>;
  updateMember(actor: Actor, id: string, input: UpdateMemberInput): Promise<void>;
  searchMembers(actor: Actor, query: string, limit: number): Promise<MemberListItem[]>;
  listDuplicateCandidates(actor: Actor): Promise<DuplicateCandidate[]>;
  mergeProfiles(actor: Actor, keepId: string, removeId: string): Promise<void>;

  // Announcements
  listLiveAnnouncements(now: Date, limit: number): Promise<Announcement[]>;
  getLiveAnnouncement(id: string, now: Date): Promise<Announcement | null>;
  listAllAnnouncements(actor: Actor): Promise<Announcement[]>;
  getAnnouncement(actor: Actor, id: string): Promise<Announcement | null>;
  createAnnouncement(actor: Actor, input: AnnouncementInput, image: UploadedImage | null): Promise<Announcement>;
  updateAnnouncement(
    actor: Actor,
    id: string,
    input: AnnouncementInput,
    image: UploadedImage | null | "remove",
  ): Promise<Announcement>;
  setAnnouncementStatus(actor: Actor, id: string, status: AnnouncementStatus): Promise<void>;

  // Roles
  listRoleAssignments(actor: Actor): Promise<RoleAssignment[]>;
  assignRole(actor: Actor, email: string, role: AdminRole): Promise<void>;
  revokeRole(actor: Actor, assignmentId: string): Promise<void>;
  listAuditLog(actor: Actor, limit: number): Promise<AuditEntry[]>;
}
