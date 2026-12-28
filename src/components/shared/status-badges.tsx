import { Badge } from "@/components/ui/badge";
import {
  ANNOUNCEMENT_VISIBILITY_LABELS,
  FOLLOW_UP_STATUS_LABELS,
  WINDOW_STATE_LABELS,
} from "@/lib/domain/labels";
import type { AnnouncementVisibility, CheckInWindowState, FollowUpStatus } from "@/lib/domain/types";

type Variant = "success" | "warning" | "danger" | "info" | "neutral";

const WINDOW_VARIANT: Record<CheckInWindowState, Variant> = {
  open: "success",
  upcoming: "info",
  closed: "neutral",
  cancelled: "danger",
};

export function WindowStateBadge({ state }: { state: CheckInWindowState }) {
  return (
    <Badge variant={WINDOW_VARIANT[state]}>
      {state === "open" && <span className="size-1.5 rounded-full bg-success" aria-hidden />}
      {WINDOW_STATE_LABELS[state]}
    </Badge>
  );
}

const FOLLOW_UP_VARIANT: Record<FollowUpStatus, Variant> = {
  new: "info",
  pending_assignment: "warning",
  assigned: "info",
  contact_attempted: "warning",
  contacted: "success",
  completed: "neutral",
  no_further_contact: "neutral",
};

export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
  return <Badge variant={FOLLOW_UP_VARIANT[status]}>{FOLLOW_UP_STATUS_LABELS[status]}</Badge>;
}

const VISIBILITY_VARIANT: Record<AnnouncementVisibility, Variant> = {
  live: "success",
  scheduled: "info",
  draft: "neutral",
  expired: "warning",
  archived: "neutral",
};

export function VisibilityBadge({ visibility }: { visibility: AnnouncementVisibility }) {
  return <Badge variant={VISIBILITY_VARIANT[visibility]}>{ANNOUNCEMENT_VISIBILITY_LABELS[visibility]}</Badge>;
}
