"use client";

import { Badge } from "@/components/ui/badge";
import type { BadgeTone } from "@/lib/status";
import type { SosResponderOpsStatus } from "@/types";

const LABELS: Record<SosResponderOpsStatus, string> = {
  AVAILABLE: "Available",
  RESPONDING: "Responding",
  BUSY: "Busy",
  OFFLINE: "Offline",
  LOCATION_STALE: "Stale GPS",
  INELIGIBLE: "Ineligible",
  OPTED_OUT: "Opted out",
  PAUSED: "Paused",
};

function tone(status: SosResponderOpsStatus): BadgeTone {
  switch (status) {
    case "AVAILABLE":
      return "success";
    case "RESPONDING":
      return "info";
    case "BUSY":
    case "LOCATION_STALE":
    case "PAUSED":
      return "warning";
    case "INELIGIBLE":
    case "OPTED_OUT":
      return "danger";
    default:
      return "neutral";
  }
}

export function ResponderStatusBadge({
  status,
}: {
  status: SosResponderOpsStatus | string | undefined | null;
}) {
  const key = (status ?? "OFFLINE").toUpperCase() as SosResponderOpsStatus;
  const label = LABELS[key] ?? String(status ?? "Unknown");
  return <Badge tone={tone(key)}>{label}</Badge>;
}
