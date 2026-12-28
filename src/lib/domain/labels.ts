import type {
  AdminRole,
  AnnouncementVisibility,
  ContactPeriod,
  FollowUpActivityType,
  FollowUpContext,
  FollowUpOutcome,
  FollowUpStatus,
  Gender,
  ReferralSource,
  ServiceType,
  CheckInWindowState,
} from "./types";

export const CHURCH_NAME = "Dominion City";
export const CHAPTER_NAME = "Ado Road";
export const CHURCH_FULL_NAME = "Dominion City Ado Road";
export const CHURCH_TIMEZONE = "Africa/Lagos";

export const ROLE_LABELS: Record<AdminRole, string> = {
  follow_up_volunteer: "Follow-up Volunteer",
  attendance_admin: "Attendance Administrator",
  content_admin: "Content Administrator",
  leadership_viewer: "Leadership / Reporting",
  super_admin: "Super Administrator",
};

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  follow_up_volunteer: "Works only on follow-up cases assigned to them.",
  attendance_admin: "Manages services, QR codes, attendance records and follow-up.",
  content_admin: "Creates, schedules and publishes announcements and flyers.",
  leadership_viewer: "Views aggregate attendance reporting.",
  super_admin: "Manages roles and has full administrative access.",
};

export const GENDER_LABELS: Record<Gender, string> = {
  female: "Female",
  male: "Male",
  prefer_not_to_say: "Prefer not to say",
};

export const REFERRAL_LABELS: Record<ReferralSource, string> = {
  friend_family: "Friend or Family",
  invited_by_member: "Invited by a Member",
  social_media: "Social Media",
  event_programme: "Event or Programme",
  online_search: "Online Search",
  walk_in: "Walk-in or Passed By",
  other: "Other",
};

export const CONTACT_PERIOD_LABELS: Record<ContactPeriod, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  anytime: "Anytime",
};

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  sunday: "Sunday Service",
  midweek: "Midweek Service",
  special: "Special Service",
};

export const WINDOW_STATE_LABELS: Record<CheckInWindowState, string> = {
  upcoming: "Check-in not yet open",
  open: "Check-in open",
  closed: "Check-in closed",
  cancelled: "Cancelled",
};

export const FOLLOW_UP_STATUS_LABELS: Record<FollowUpStatus, string> = {
  new: "New",
  pending_assignment: "Pending Assignment",
  assigned: "Assigned",
  contact_attempted: "Contact Attempted",
  contacted: "Contacted",
  completed: "Follow-up Completed",
  no_further_contact: "No Further Contact Requested",
};

export const FOLLOW_UP_CONTEXT_LABELS: Record<FollowUpContext, string> = {
  first_visit: "First-Time Attendee",
  not_present: "Previous-Service Attendee Not Present",
};

export const ACTIVITY_TYPE_LABELS: Record<FollowUpActivityType, string> = {
  call: "Phone call",
  sms: "SMS",
  whatsapp: "WhatsApp",
  visit: "Visit",
  email: "Email",
  note: "Note",
};

export const OUTCOME_LABELS: Record<FollowUpOutcome, string> = {
  reached: "Reached",
  no_answer: "No answer",
  call_back_requested: "Asked to be contacted later",
  wrong_number: "Wrong number",
  no_further_contact_requested: "Requested no further contact",
  note_only: "Note only",
};

export const ANNOUNCEMENT_VISIBILITY_LABELS: Record<AnnouncementVisibility, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
  expired: "Expired",
  archived: "Archived",
};

export const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
