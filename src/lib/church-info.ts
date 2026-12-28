/**
 * Permanent church information shown to members and visitors. Edit it here and
 * every page updates. It is deliberately separate from announcements and from
 * the attendance services managed at /admin/services: nothing here creates
 * services, QR codes or attendance records.
 */

export const CHURCH_TAGLINE = "Connecting people, building faith and keeping our church family informed.";

export interface SundayService {
  id: "first" | "second";
  label: string;
  /** Official service name, when it has one. */
  name: string | null;
  day: string;
  startTime: string;
  endTime: string;
  description: string;
}

export const SUNDAY_SERVICES: readonly SundayService[] = [
  {
    id: "first",
    label: "First Service",
    name: "Business & Career Service",
    day: "Every Sunday",
    startTime: "8:30 AM",
    endTime: "9:30 AM",
    description: "Start your Sunday with faith and practical wisdom for your work, business and career.",
  },
  {
    id: "second",
    label: "Second Service",
    name: null,
    day: "Every Sunday",
    startTime: "9:30 AM",
    endTime: "12:00 PM",
    description: "Join the church family for worship, prayer and the Word.",
  },
];

export const CHURCH_ADDRESS = {
  venue: "Golden Heart Place",
  lines: ["Dominion Event Centre", "No. 15 Addo Road", "By GB Supermarket, Ajah", "Lagos, Nigeria"],
} as const;

/** A map search for the written address, not a pinned location. */
export const DIRECTIONS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  [CHURCH_ADDRESS.venue, ...CHURCH_ADDRESS.lines].join(", "),
)}`;

export type SocialPlatform = "youtube" | "tiktok" | "instagram" | "facebook";

export interface SocialLink {
  platform: SocialPlatform;
  name: string;
  detail: string;
  href: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    platform: "youtube",
    name: "YouTube Live",
    detail: "Watch live service",
    href: "https://www.youtube.com/live/CckuAhTDQu8?si=6oVfJ9bZ2PbfBS4R",
  },
  {
    platform: "tiktok",
    name: "TikTok",
    detail: "@dominioncityaddo",
    href: "https://www.tiktok.com/@dominioncityaddo?_r=1&_t=ZS-9Caf3UTlrxU",
  },
  {
    platform: "instagram",
    name: "Instagram",
    detail: "@dominioncityaddo_",
    href: "https://www.instagram.com/dominioncityaddo_?bqrl=aWhqdzF5MjM5d3lq",
  },
  {
    platform: "facebook",
    name: "Facebook",
    detail: "Dominion City Addo",
    href: "https://www.facebook.com/dominioncityaddo",
  },
];
