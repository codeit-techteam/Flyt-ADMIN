import type { HeatmapConfigValues, HeatmapIntensity } from "@/services/heatmap";

export const DEMAND_WINDOW_PRESETS = [60, 180, 300, 600] as const;
export const FRESHNESS_PRESETS = [15, 30, 60, 90] as const;

export const HEATMAP_DRAFT_FIELDS = [
  "resolution",
  "demandWindowSeconds",
  "pilotFreshnessSeconds",
  "greenThreshold",
  "yellowThreshold",
  "orangeThreshold",
  "redThreshold",
  "zeroSupplyIntensity",
  "emaAlpha",
  "hysteresisMargin",
  "broadcastIntervalMs",
  "snapshotIntervalSeconds",
  "enabled",
] as const;

export type HeatmapDraftField = (typeof HEATMAP_DRAFT_FIELDS)[number];

export const HEATMAP_FIELD_LABELS: Record<HeatmapDraftField, string> = {
  resolution: "H3 resolution",
  demandWindowSeconds: "Demand window",
  pilotFreshnessSeconds: "Pilot GPS freshness",
  greenThreshold: "Green threshold",
  yellowThreshold: "Yellow threshold",
  orangeThreshold: "Orange threshold",
  redThreshold: "Red threshold",
  zeroSupplyIntensity: "Zero-supply intensity",
  emaAlpha: "EMA alpha",
  hysteresisMargin: "Hysteresis margin",
  broadcastIntervalMs: "Broadcast interval",
  snapshotIntervalSeconds: "Snapshot interval",
  enabled: "Enabled",
};

const IMPACTFUL = new Set<HeatmapDraftField>([
  "resolution",
  "demandWindowSeconds",
  "pilotFreshnessSeconds",
  "greenThreshold",
  "yellowThreshold",
  "orangeThreshold",
  "redThreshold",
  "enabled",
]);

export function resolutionDescription(resolution: number): string {
  if (resolution === 8) {
    return "Resolution 8 uses city-scale cells of about 0.74 km². Higher resolution means smaller cells. Lower resolution means larger cells.";
  }
  if (resolution === 9) {
    return "Resolution 9 uses neighbourhood cells of about 0.11 km². Higher resolution means smaller cells. Lower resolution means larger cells.";
  }
  return "Supported H3 resolutions are 8 and 9.";
}

export function classifyReferencePressure(
  pressure: number,
  thresholds: Pick<
    HeatmapConfigValues,
    "greenThreshold" | "yellowThreshold" | "orangeThreshold" | "redThreshold"
  >,
): HeatmapIntensity {
  if (pressure <= 0) return "GREY";
  if (pressure >= thresholds.redThreshold) return "RED";
  if (pressure >= thresholds.orangeThreshold) return "ORANGE";
  if (pressure >= thresholds.yellowThreshold) return "YELLOW";
  return "GREEN";
}

export function validateHeatmapDraft(draft: HeatmapConfigValues): string | null {
  if (![8, 9].includes(draft.resolution)) return "H3 resolution must be 8 or 9";
  if (
    !Number.isInteger(draft.demandWindowSeconds) ||
    draft.demandWindowSeconds < 30 ||
    draft.demandWindowSeconds > 3600
  ) {
    return "Demand window must be an integer between 30 and 3600 seconds";
  }
  if (
    !Number.isInteger(draft.pilotFreshnessSeconds) ||
    draft.pilotFreshnessSeconds < 10 ||
    draft.pilotFreshnessSeconds > 600
  ) {
    return "Pilot GPS freshness must be an integer between 10 and 600 seconds";
  }
  const thresholds = [
    draft.greenThreshold,
    draft.yellowThreshold,
    draft.orangeThreshold,
    draft.redThreshold,
  ];
  if (thresholds.some((value) => !Number.isFinite(value) || value < 0)) {
    return "Thresholds must be non-negative numbers";
  }
  if (
    !(
      draft.greenThreshold < draft.yellowThreshold &&
      draft.yellowThreshold < draft.orangeThreshold &&
      draft.orangeThreshold < draft.redThreshold
    )
  ) {
    return "Thresholds must be strictly ordered: green < yellow < orange < red";
  }
  if (draft.emaAlpha < 0.05 || draft.emaAlpha > 1) return "EMA alpha must be between 0.05 and 1";
  if (draft.hysteresisMargin < 0) return "Hysteresis margin must be non-negative";
  if (
    !Number.isInteger(draft.broadcastIntervalMs) ||
    draft.broadcastIntervalMs < 1000 ||
    draft.broadcastIntervalMs > 120000
  ) {
    return "Broadcast interval must be an integer between 1000 and 120000 milliseconds";
  }
  if (
    !Number.isInteger(draft.snapshotIntervalSeconds) ||
    draft.snapshotIntervalSeconds < 15 ||
    draft.snapshotIntervalSeconds > 3600
  ) {
    return "Snapshot interval must be an integer between 15 and 3600 seconds";
  }
  return null;
}

function sameValue(left: unknown, right: unknown): boolean {
  if (typeof left === "number" && typeof right === "number") return Math.abs(left - right) < 1e-6;
  return left === right;
}

export function buildHeatmapPatch(
  draft: HeatmapConfigValues,
  effective: HeatmapConfigValues,
  inherited: HeatmapConfigValues,
): Record<string, number | boolean | string | null> {
  const patch: Record<string, number | boolean | string | null> = {};
  for (const field of HEATMAP_DRAFT_FIELDS) {
    const next = draft[field];
    const current = effective[field];
    if (sameValue(next, current)) continue;
    const parent = inherited[field];
    patch[field] = sameValue(next, parent) ? null : (next as number | boolean | string);
  }
  return patch;
}

export function patchIsImpactful(patch: Record<string, unknown>): boolean {
  return Object.keys(patch).some((field) => IMPACTFUL.has(field as HeatmapDraftField));
}

export function formatPatchValue(field: HeatmapDraftField, value: unknown): string {
  if (value === null) return "Inherited";
  if (field === "demandWindowSeconds" || field === "pilotFreshnessSeconds" || field === "snapshotIntervalSeconds") {
    return `${value} seconds`;
  }
  if (field === "broadcastIntervalMs") return `${value} ms`;
  if (field === "enabled") return value ? "Enabled" : "Disabled";
  return String(value);
}
