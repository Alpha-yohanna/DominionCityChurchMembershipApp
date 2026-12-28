import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { DataAccessError } from "@/lib/data/repository";

/**
 * Maps database errors to DataAccessError. PT4xx codes are raised on purpose by
 * our SQL functions with user-facing messages; every other message is internal,
 * so it is replaced or marked "unavailable" (logged on the server, never shown).
 */
export function toDataAccessError(error: PostgrestError): DataAccessError {
  switch (error.code) {
    case "PT403":
      return new DataAccessError("forbidden", error.message);
    case "PT404":
      return new DataAccessError("not_found", error.message);
    case "PT409":
      return new DataAccessError("conflict", error.message);
    case "PT422":
      return new DataAccessError("invalid", error.message);
    case "42501": // insufficient_privilege / RLS
      return new DataAccessError("forbidden", "You do not have permission to do that.");
    case "23505": // unique_violation
      return new DataAccessError("conflict", "That record already exists.");
    case "23502": // not_null_violation
    case "23514": // check_violation
    case "22P02": // invalid_text_representation
      return new DataAccessError("invalid", "Some of the details aren't valid. Please check them and try again.");
    case "PGRST202": // function not found: a migration has not been applied
      console.error("[database] missing function:", error.message);
      return new DataAccessError(
        "invalid",
        "This feature needs a database update that hasn't been applied yet. See Supabase setup in the README.",
      );
    default:
      return new DataAccessError("unavailable", `Database error ${error.code || "(network)"}: ${error.message}`);
  }
}

/** Unwraps a PostgREST response, throwing a DataAccessError on failure. */
export function unwrap<T>(res: { data: T; error: PostgrestError | null }): T {
  if (res.error) throw toDataAccessError(res.error);
  return res.data;
}
