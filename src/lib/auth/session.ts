import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { DataAccessError, getAuthService } from "@/lib/data";
import type { Actor } from "@/lib/data";
import type { SessionUser } from "@/lib/domain/types";
import { withNext } from "@/lib/safe-redirect";
import { can, type Capability } from "./permissions";

/**
 * Data Access Layer for the session. Every page and server action resolves
 * the user through these helpers, so authorisation never depends on the UI.
 * `cache` dedupes the lookup within a single request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  return getAuthService().getSessionUser();
});

export function toActor(user: SessionUser): Actor {
  return { id: user.id, roles: user.roles };
}

/** Signed in + verified. Redirects to sign-in (preserving `next`) otherwise. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(withNext("/sign-in", next));
  if (!user.emailVerified) redirect(withNext(`/verify?email=${encodeURIComponent(user.email)}`, next));
  return user;
}

/** Signed in, verified and onboarded. */
export async function requireMember(next?: string): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!user.profileComplete) redirect(withNext("/onboarding", next));
  return user;
}

/** First admin page a user may open, used after a capability check fails. */
export function defaultAdminPath(user: SessionUser): string {
  if (can(user.roles, "reports:view")) return "/admin";
  if (can(user.roles, "followup:work")) return "/admin/follow-up";
  if (can(user.roles, "announcements:manage")) return "/admin/announcements";
  if (can(user.roles, "roles:manage")) return "/admin/roles";
  return "/home";
}

export async function requireCapability(capability: Capability, next?: string): Promise<SessionUser> {
  const user = await requireMember(next);
  if (!can(user.roles, capability)) {
    const fallback = defaultAdminPath(user);
    // No admin role at all: say so on the home page instead of bouncing silently.
    if (fallback === "/home") redirect("/home?notice=no-admin-role");
    redirect(fallback === next ? "/home" : fallback);
  }
  return user;
}

/**
 * For server actions: resolve the acting admin or throw `forbidden`. Actions
 * must never trust the UI having hidden a button.
 */
export async function actorWith(capability: Capability): Promise<Actor> {
  const user = await getSessionUser();
  if (!user || !user.emailVerified || !user.profileComplete || !can(user.roles, capability)) {
    throw new DataAccessError("forbidden", "You do not have permission to do that.");
  }
  return toActor(user);
}
