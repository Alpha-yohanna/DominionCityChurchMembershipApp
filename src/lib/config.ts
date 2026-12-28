/**
 * Public configuration (safe to reach the browser). Only NEXT_PUBLIC_* values
 * belong here — never service-role keys or signing secrets.
 */
export const publicConfig = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  // Supabase's dashboard now calls this the "publishable" key; either name works.
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
};

export type BackendMode = "preview" | "supabase";

/**
 * "preview" runs the full UI against an in-memory sample dataset so the
 * frontend can be built and reviewed before the database exists. It is
 * selected automatically when Supabase is not configured and is clearly
 * labelled in the UI. It never holds real member data.
 *
 * A half-finished configuration counts as "supabase" and fails with a clear
 * error, so a deployment can never silently serve sample data.
 */
export function getBackendMode(): BackendMode {
  return publicConfig.supabaseUrl || publicConfig.supabaseAnonKey ? "supabase" : "preview";
}

export function isPreviewMode(): boolean {
  return getBackendMode() === "preview";
}

export function requireSupabaseConfig(): { url: string; key: string } {
  const { supabaseUrl: url, supabaseAnonKey: key } = publicConfig;
  if (!url || !key) throw new Error("Set both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, or neither for preview mode.");
  return { url, key };
}
