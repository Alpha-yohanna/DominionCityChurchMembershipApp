import { ANNOUNCEMENT_IMAGE_MAX_BYTES } from "@/lib/validation/admin";

export type ImageCheck = { ok: true; contentType: "image/jpeg" | "image/png" | "image/webp" } | { ok: false; error: string };

/**
 * Validates an uploaded flyer by its actual file signature (magic bytes), not
 * the client-supplied MIME type or extension. SVG is deliberately not allowed
 * (it can carry scripts).
 */
export function checkImageBytes(bytes: Uint8Array): ImageCheck {
  if (bytes.byteLength === 0) return { ok: false, error: "The image file is empty." };
  if (bytes.byteLength > ANNOUNCEMENT_IMAGE_MAX_BYTES) return { ok: false, error: "Images must be 3 MB or smaller." };
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ok: true, contentType: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return { ok: true, contentType: "image/png" };
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b.byteLength >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ok: true, contentType: "image/webp" };
  return { ok: false, error: "Upload a JPG, PNG or WebP image." };
}
