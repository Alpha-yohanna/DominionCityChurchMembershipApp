import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { publicConfig } from "@/lib/config";
import { checkInPath, deriveQrToken } from "./token";

/**
 * Public origin used inside printed QR codes. In production set
 * NEXT_PUBLIC_APP_URL (e.g. https://app.example.org) so codes never depend on
 * request headers; the header fallback is for local development only.
 */
async function appOrigin(): Promise<string> {
  if (publicConfig.appUrl) return publicConfig.appUrl.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function getCheckInUrl(tokenId: string): Promise<string> {
  return `${await appOrigin()}${checkInPath(deriveQrToken(tokenId))}`;
}

/** SVG markup for a check-in QR (contains only the opaque check-in URL). */
export async function renderQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    color: { dark: "#102a43", light: "#ffffff" },
  });
}
