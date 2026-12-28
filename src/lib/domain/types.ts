/**
 * Core domain types shared by the UI and the data layer.
 * These mirror the PostgreSQL schema in supabase/migrations.
 */

export type ISODateString = string;

export const ADMIN_ROLES = [
  "follow_up_volunteer",
  "attendance_admin",
  "content_admin",
  "leadership_viewer",
  "super_admin",
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const GENDERS = ["female", "male", "prefer_not_to_say"] as const;
export type Gender = (typeof GENDERS)[number];

export const REFERRAL_SOURCES = [
  "friend_family",
  "invited_by_member",
  "social_media",
  "event_programme",
  "online_search",
  "walk_in",
  "other",
] as const;
export type ReferralSource = (typeof REFERRAL_SOURCES)[number];

export const CONTACT_PERIODS = ["morning", "afternoon", "evening", "anytime"] as const;
export type ContactPeriod = (typeof CONTACT_PERIODS)[number];

export const SERVICE_TYPES = ["sunday", "midweek", "special"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

/**
 * scheduled — check-in follows the configured window automatically.
 * open      — manually opened; check-in allowed until the window closes or an admin closes it.
 * closed    — check-in no longer accepted.
 * cancelled — service will not hold.
 */
export const SERVICE_STATUSES = ["scheduled", "open", "closed", "cancelled"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const CHECKIN_METHODS = ["qr", "manual"] as const;
export type CheckInMethod = (typeof CHECKIN_METHODS)[number];

export const FOLLOW_UP_STATUSES = [
  "new",
  "pending_assignment",
  "assigned",
  "contact_attempted",
  "contacted",
  "completed",
  "no_further_contact",
] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const FOLLOW_UP_CONTEXTS = ["first_visit", "not_present"] as const;
export type FollowUpContext = (typeof FOLLOW_UP_CONTEXTS)[number];

export const FOLLOW_UP_ACTIVITY_TYPES = ["call", "sms", "whatsapp", "visit", "email", "note"] as const;
export type FollowUpActivityType = (typeof FOLLOW_UP_ACTIVITY_TYPES)[number];

export const FOLLOW_UP_OUTCOMES = [
  "reached",
  "no_answer",
  "call_back_requested",
  "wrong_number",
  "no_further_contact_requested",
  "note_only",
] as const;
export type FollowUpOutcome = (typeof FOLLOW_UP_OUTCOMES)[number];

export const ANNOUNCEMENT_STATUSES = ["draft", "published", "archived"] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

/** The signed-in person as the UI needs them — deliberately narrow. */
export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  profileComplete: boolean;
  roles: AdminRole[];
}

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dateOfBirth: ISODateString | null;
  gender: Gender | null;
  firstTimerFlag: boolean;
  firstSeenAt: ISODateString | null;
  profileComplete: boolean;
  createdAt: ISODateString;
}

export interface FirstTimerDetails {
  referralSource: ReferralSource;
  referralSourceOther: string | null;
  preferredContactPeriod: ContactPeriod;
}

export interface Service {
  id: string;
  title: string;
  serviceType: ServiceType;
  startsAt: ISODateString;
  endsAt: ISODateString;
  checkinOpensAt: ISODateString;
  checkinClosesAt: ISODateString;
  status: ServiceStatus;
  scheduleId: string | null;
  createdAt: ISODateString;
}

export interface ServiceSchedule {
  id: string;
  title: string;
  serviceType: ServiceType;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** "HH:MM" in church local time (Africa/Lagos) */
  startTime: string;
  durationMinutes: number;
  checkinOpensMinutesBefore: number;
  checkinClosesMinutesAfter: number;
  active: boolean;
}

/** What the effective check-in state of a service is right now. */
export type CheckInWindowState = "upcoming" | "open" | "closed" | "cancelled";

export interface QrTokenInfo {
  id: string;
  serviceId: string;
  createdAt: ISODateString;
  expiresAt: ISODateString | null;
  revokedAt: ISODateString | null;
}

export interface AttendanceRecord {
  id: string;
  personId: string;
  serviceId: string;
  checkedInAt: ISODateString;
  method: CheckInMethod;
  status: "present";
}

export type CheckInOutcome =
  | "checked_in"
  | "already_checked_in"
  | "not_open_yet"
  | "closed"
  | "cancelled"
  | "invalid_token"
  | "revoked_token"
  | "expired_token"
  | "profile_incomplete"
  | "rate_limited";

export interface CheckInResult {
  outcome: CheckInOutcome;
  service?: Pick<Service, "id" | "title" | "startsAt" | "endsAt" | "serviceType">;
  checkedInAt?: ISODateString;
  firstVisit?: boolean;
}

export type TokenResolution =
  | { state: "valid"; service: Service; windowState: CheckInWindowState }
  | { state: "invalid" | "revoked" | "expired" };

export interface AttendanceRow {
  attendanceId: string;
  personId: string;
  name: string;
  phone: string | null;
  email: string | null;
  checkedInAt: ISODateString;
  method: CheckInMethod;
  firstVisit: boolean;
}

export interface ServiceSummary {
  service: Service;
  comparisonService: Service | null;
  totalCheckIns: number;
  uniqueAttendees: number;
  firstTimers: number;
  returningAttendees: number;
  notPresentFromComparison: number;
  comparisonAttendees: number;
  followUpPending: number;
  /** returning ÷ comparison attendees; null when comparison has no attendees */
  returnRate: number | null;
}

export interface TrendPoint {
  serviceId: string;
  label: string;
  startsAt: ISODateString;
  attendees: number;
  firstTimers: number;
}

export interface FollowUpCase {
  id: string;
  personId: string;
  personName: string;
  phone: string | null;
  /** Only included for roles permitted to see it. */
  email: string | null;
  context: FollowUpContext;
  serviceId: string;
  serviceTitle: string;
  serviceStartsAt: ISODateString;
  referralSource: ReferralSource | null;
  preferredContactPeriod: ContactPeriod | null;
  status: FollowUpStatus;
  assignedToId: string | null;
  assignedToName: string | null;
  lastActivityAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface FollowUpActivity {
  id: string;
  caseId: string;
  actorName: string;
  activityType: FollowUpActivityType;
  outcome: FollowUpOutcome;
  note: string | null;
  createdAt: ISODateString;
}

export interface MemberListItem {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  firstSeenAt: ISODateString | null;
  attendanceCount: number;
  lastAttendedAt: ISODateString | null;
  hasAccount: boolean;
}

/** Everything the member detail page shows. Fields the viewer may not see are null. */
export interface MemberDetail extends Profile {
  hasAccount: boolean;
  firstTimerDetails: FirstTimerDetails | null;
  /** null when the viewer cannot see follow-up records. */
  followUps: Array<{
    id: string;
    context: FollowUpContext;
    status: FollowUpStatus;
    serviceTitle: string;
    serviceStartsAt: ISODateString;
    createdAt: ISODateString;
  }> | null;
}

/** One check-in with its person and service, for lists that span services. */
export interface AttendanceEntry extends AttendanceRow {
  serviceId: string;
  serviceTitle: string;
  serviceStartsAt: ISODateString;
}

export interface AttendanceStats {
  total: number;
  qr: number;
  manual: number;
}

export interface FollowUpCounts {
  total: number;
  open: number;
  unassigned: number;
  completed: number;
}

/** Church-wide totals. A figure is null when the viewer's role may not see it. */
export interface DashboardTotals {
  registeredMembers: number | null;
  newMembers: number | null;
  totalAttendance: number | null;
  activeServices: number;
  openForCheckIn: number;
}

export interface DuplicateCandidate {
  matchOn: "email" | "phone";
  people: MemberListItem[];
}

export interface Announcement {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  publishAt: ISODateString | null;
  expiresAt: ISODateString | null;
  status: AnnouncementStatus;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Derived publication state used by the admin list. */
export type AnnouncementVisibility = "draft" | "scheduled" | "live" | "expired" | "archived";

export interface RoleAssignment {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  role: AdminRole;
  assignedByName: string | null;
  createdAt: ISODateString;
}

export interface StaffMember {
  id: string;
  name: string;
}

export interface AuditEntry {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  at: ISODateString;
  summary: string;
}
