import { FlaskConical } from "lucide-react";
import { isPreviewMode } from "@/lib/config";

/** Always-visible notice while the app runs on sample data. */
export function PreviewBanner() {
  if (!isPreviewMode()) return null;
  return (
    <div className="no-print border-b border-warning/25 bg-warning-soft px-4 py-1.5 text-center text-xs text-[#7a5212]">
      <FlaskConical className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
      <strong className="font-semibold">Preview mode</strong> — sample data only, not connected to a database. Changes reset
      when the server restarts.
    </div>
  );
}
