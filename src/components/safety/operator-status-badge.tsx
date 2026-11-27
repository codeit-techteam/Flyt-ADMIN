"use client";

import { Badge } from "@/components/ui/badge";
import type { BadgeTone } from "@/lib/status";
import type { SafetyOperatorStatus } from "@/types";

export function operatorStatusTone(status: SafetyOperatorStatus): BadgeTone {
  switch (status) {
    case "AVAILABLE":
      return "success";
    case "BUSY":
      return "warning";
    case "ON_BREAK":
      return "info";
    case "TRAINING":
      return "info";
    case "SUSPENDED":
      return "danger";
    case "INACTIVE":
      return "neutral";
    default:
      return "neutral";
  }
}

export function OperatorStatusBadge({ status }: { status: SafetyOperatorStatus }) {
  return (
    <Badge tone={operatorStatusTone(status)}>{status.replaceAll("_", " ")}</Badge>
  );
}
