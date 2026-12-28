import "server-only";
import { getBackendMode } from "@/lib/config";
import type { AuthService, Repository } from "./repository";
import { previewAuth } from "./preview/auth";
import { previewRepository } from "./preview/repository";
import { supabaseAuth } from "./supabase/auth";
import { supabaseRepository } from "./supabase/repository";

/**
 * Single switch between data adapters. UI code only ever imports from here.
 * Preview (in-memory sample data) is used only when Supabase isn't configured.
 */
export function getRepository(): Repository {
  return getBackendMode() === "preview" ? previewRepository : supabaseRepository;
}

export function getAuthService(): AuthService {
  return getBackendMode() === "preview" ? previewAuth : supabaseAuth;
}

export { DataAccessError } from "./repository";
export type { Actor } from "./repository";
