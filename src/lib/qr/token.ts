import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getQrTokenSecret } from "@/lib/server-config";

/**
 * QR token design
 * ---------------
 * URL token  = base64url(HMAC-SHA256(QR_TOKEN_SECRET, "qr:v1:<token row id>"))
 * Stored     = sha256(URL token) only.
 *
 * - The QR contains no personal data — just /c/<opaque token>.
 * - A database leak yields neither usable tokens nor the signing secret.
 * - Admins can re-display/print a QR at any time because the server can
 *   recompute the token from the row id + secret.
 * - Revocation / regeneration = new row; old hash no longer resolves.
 */

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function deriveQrToken(tokenId: string): string {
  return createHmac("sha256", getQrTokenSecret()).update(`qr:v1:${tokenId}`).digest("base64url");
}

export function hashQrToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cheap shape check before any lookup — rejects junk without touching the store. */
export function isWellFormedQrToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkInPath(token: string): string {
  return `/c/${token}`;
}
