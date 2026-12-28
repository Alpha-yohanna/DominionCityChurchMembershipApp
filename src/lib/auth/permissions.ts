import type { AdminRole } from "@/lib/domain/types";

/**
 * Capability model. UI and server actions derive from this table;
 * the database has its own copy in private.role_has_capability(). Change both. A member with no admin role has none of these.
 */
export const CAPABILITIES = [
  "admin:access",
  "reports:view",
  "services:manage",
  "attendance:view",
  "attendance:export",
  "attendance:correct",
  "members:view",
  "members:merge",
  "followup:manage",
  "followup:work",
  "announcements:manage",
  "roles:manage",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const ROLE_CAPABILITIES: Record<AdminRole, readonly Capability[]> = {
  follow_up_volunteer: ["admin:access", "followup:work"],
  attendance_admin: [
    "admin:access",
    "reports:view",
    "services:manage",
    "attendance:view",
    "attendance:export",
    "attendance:correct",
    "members:view",
    "members:merge",
    "followup:manage",
    "followup:work",
  ],
  content_admin: ["admin:access", "announcements:manage"],
  leadership_viewer: ["admin:access", "reports:view"],
  super_admin: CAPABILITIES,
};

export function capabilitiesFor(roles: readonly AdminRole[]): Set<Capability> {
  const set = new Set<Capability>();
  for (const role of roles) {
    for (const cap of ROLE_CAPABILITIES[role] ?? []) set.add(cap);
  }
  return set;
}

export function can(roles: readonly AdminRole[], capability: Capability): boolean {
  return capabilitiesFor(roles).has(capability);
}

export function canAny(roles: readonly AdminRole[], capabilities: readonly Capability[]): boolean {
  const caps = capabilitiesFor(roles);
  return capabilities.some((c) => caps.has(c));
}
