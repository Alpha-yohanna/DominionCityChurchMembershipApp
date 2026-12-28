import "server-only";
import type { z } from "zod";
import { DataAccessError } from "@/lib/data";

/** Uniform result type for every server action. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

export function invalid(error: z.ZodError): ActionResult<never> {
  return { ok: false, error: "Please correct the highlighted fields.", fieldErrors: fieldErrorsFrom(error) };
}

/**
 * Converts thrown errors into safe, user-facing messages. Internal details are
 * logged on the server only — never sent to the browser.
 */
export function failure(err: unknown): ActionResult<never> {
  if (err instanceof DataAccessError) {
    if (err.code === "unavailable") {
      console.error("[action] backend unavailable:", err.message);
      return { ok: false, error: "The service is temporarily unavailable. Please try again shortly." };
    }
    return { ok: false, error: err.message };
  }
  // next/navigation redirect() and notFound() throw special errors that must propagate.
  if (err && typeof err === "object" && "digest" in err && typeof err.digest === "string" && err.digest.startsWith("NEXT_")) {
    throw err;
  }
  console.error("[action] unexpected error:", err);
  return { ok: false, error: "Something went wrong. Please try again." };
}
