import { NextResponse, type NextRequest } from "next/server";
import { isPreviewMode } from "@/lib/config";
import { getPreviewStore } from "@/lib/data/preview/store";

/**
 * PREVIEW MODE ONLY — serves flyer images uploaded to the in-memory store.
 * In production, flyers are served from Supabase Storage instead; this route
 * returns 404 whenever Supabase is configured.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/media/preview/[id]">) {
  const { id } = await ctx.params;
  if (!isPreviewMode() || !/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const media = getPreviewStore().media.get(id);
  if (!media) return new NextResponse(null, { status: 404 });
  return new NextResponse(Buffer.from(media.bytes), {
    headers: {
      "Content-Type": media.contentType,
      "Cache-Control": "public, max-age=3600, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
