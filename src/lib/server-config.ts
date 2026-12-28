import "server-only";
import { randomBytes } from "node:crypto";
import { isPreviewMode } from "./config";

/**
 * Server-only secrets. Importing this module from a Client Component fails
 * the build (via "server-only"), so these values can never reach the browser.
 */

const PREVIEW_QR_SECRET = "preview-only-qr-secret-not-for-production";

export function getQrTokenSecret(): string {
  const secret = process.env.QR_TOKEN_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (isPreviewMode()) return PREVIEW_QR_SECRET;
  throw new Error("QR_TOKEN_SECRET must be set (at least 32 characters) when Supabase is configured.");
}

const globalForSecrets = globalThis as unknown as { __dcPreviewSessionSecret?: string };

/** Signs the preview-mode session cookie. Random per server process. */
export function getPreviewSessionSecret(): string {
  globalForSecrets.__dcPreviewSessionSecret ??= randomBytes(32).toString("hex");
  return globalForSecrets.__dcPreviewSessionSecret;
}
