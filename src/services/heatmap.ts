/**
 * Live H3 demand heatmap admin API client.
 * Intensity is operational guidance only — never auto-linked to surge pricing.
 */

import { env } from "@/config/env";
import { ApiError, apiRequest, getStoredAccessToken } from "@/lib/api-client";

export type HeatmapIntensity = "GREY" | "GREEN" | "YELLOW" | "ORANGE" | "RED";

export type HeatmapFreshnessStatus =
  | "live"
  | "stale"
  | "empty"
  | "disabled"
  | "offline"
  | "updating"
  | "error";

export interface HeatmapCellRow {
  h3CellId: string;
  categoryId: string;
  activeDemand: number;
  availablePilots: number;
  demandPressure: number;
  smoothedPressure?: number;
  intensity: HeatmapIntensity;
  color?: HeatmapIntensity;
  unmetDemand?: boolean;
  calculatedAt: string;
  dataFreshnessSeconds?: number;
  resolution?: number;
  center?: { latitude: number; longitude: number };
  /** Closed WGS84 ring from backend H3 geometry for Google Maps polygons. */
  vertices?: Array<{ latitude: number; longitude: number }>;
  insights?: string[];
  cityId?: string;
}

export interface HeatmapLegendItem {
  color: HeatmapIntensity;
  label: string;
  minPressure: number;
  maxPressure: number | null;
}

export interface HeatmapInitial {
  cityId: string;
  categoryId: string | null;
  zoneId?: string | null;
  resolution: number;
  resolutionMismatch?: boolean;
  updatedAt: string;
  staleAfterSeconds?: number;
  cells: HeatmapCellRow[];
  legend?: HeatmapLegendItem[];
  isDemo: boolean;
  appliedConfig?: {
    resolution: number;
    demandWindowSeconds: number;
    pilotFreshnessSeconds: number;
    configVersion: number | null;
    scopeKey: string | null;
    enabled: boolean;
    generatedAt: string;
  };
}

export interface HeatmapHealth {
  cityId: string;
  enabled: boolean;
  resolution: number;
  lastUpdatedAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
  hasData?: boolean;
  staleAfterSeconds?: number;
  status?: HeatmapFreshnessStatus;
  metrics: Record<string, number>;
}

export interface HeatmapConfigurationRow {
  id: string;
  cityId: string;
  zoneId: string | null;
  categoryId: string | null;
  resolution: number;
  demandWindowSeconds: number;
  pilotFreshnessSeconds: number;
  greenThreshold: number | string;
  yellowThreshold: number | string;
  orangeThreshold: number | string;
  redThreshold: number | string;
  zeroSupplyIntensity: HeatmapIntensity;
  emaAlpha?: number | string;
  hysteresisMargin?: number | string;
  enabled: boolean;
  updatedAt: string;
  zone?: { id: string; code: string; name: string } | null;
  category?: { id: string; code: string; name: string } | null;
}

export type HeatmapConfigScopeName = "GLOBAL" | "CITY" | "ZONE" | "CATEGORY";

export interface HeatmapConfigValues {
  resolution: number;
  demandWindowSeconds: number;
  pilotFreshnessSeconds: number;
  greenThreshold: number;
  yellowThreshold: number;
  orangeThreshold: number;
  redThreshold: number;
  zeroSupplyIntensity: HeatmapIntensity;
  emaAlpha: number;
  hysteresisMargin: number;
  broadcastIntervalMs: number;
  snapshotIntervalSeconds: number;
  enabled: boolean;
}

export interface HeatmapConfigFieldState {
  value: number | boolean | string;
  sourceScope: HeatmapConfigScopeName | "DEFAULT";
  sourceLabel: string;
  overriddenHere: boolean;
  matchesParent: boolean;
}

export interface HeatmapConfigView {
  scope: HeatmapConfigScopeName;
  scopeKey: string;
  cityId: string | null;
  zoneId: string | null;
  categoryId: string | null;
  recordId: string | null;
  version: number | null;
  access: "read" | "write";
  breadcrumb: Array<{ scope: string; label: string }>;
  enabled: boolean;
  fields: Record<string, HeatmapConfigFieldState>;
  effective: HeatmapConfigValues;
  inherited: HeatmapConfigValues;
  resolutionSummary: { areaKm2: number; description: string };
  updatedAt: string | null;
  updatedBy: string | null;
  supply: {
    fresh: number;
    stale: number;
    freshnessSeconds: number;
    sampledAt: string;
  } | null;
  separation: string;
  disabledBehavior: string;
  refreshScheduled?: boolean;
}

export interface HeatmapConfigHistoryItem {
  id: string;
  version: number | null;
  changedFields: string[];
  before: unknown;
  after: unknown;
  createdAt: string;
  updatedBy: string;
  restorable: boolean;
}

export interface HeatmapAnalytics {
  cityId: string;
  from: string;
  to: string;
  totals: {
    activeDemand: number;
    availablePilots: number;
    samples: number;
    avgPressure: number;
    uniqueCells?: number;
  };
  topCells?: HeatmapCellRow[];
  snapshots: HeatmapCellRow[];
  redisMetrics: Record<string, number>;
  cacheAvailable?: boolean;
  latestTotals?: {
    activeDemand: number;
    availablePilots: number;
    samples: number;
    avgPressure: number;
  };
  configurationContext?: {
    resolutions: number[];
    configVersions: number[];
    demandWindows: number[];
    multipleConfigurations: boolean;
    note: string;
  };
}

export interface HeatmapZone {
  id: string;
  code: string;
  name: string;
  city: string;
  cityId?: string | null;
  isActive: boolean;
  boundaryGeoJson: unknown;
}

export interface HeatmapPressureCells {
  cityId: string;
  categoryId: string;
  zoneId: string | null;
  zoneName: string | null;
  updatedAt: string;
  resolution: number;
  sort: string;
  cells: Array<
    HeatmapCellRow & {
      rank: number;
      zoneName: string | null;
      cityId: string;
    }
  >;
}

export interface ServiceCategoryOption {
  id: string;
  code: string;
  name: string;
  vehicleCategoryId?: string;
  isActive?: boolean;
}

export type HeatmapTimeRange =
  | "live"
  | "15m"
  | "30m"
  | "1h"
  | "3h"
  | "6h"
  | "24h";

export const HEATMAP_TIME_RANGE_OPTIONS: Array<{ value: HeatmapTimeRange; label: string }> = [
  { value: "live", label: "Live / Last 15 min" },
  { value: "15m", label: "Last 15 minutes" },
  { value: "30m", label: "Last 30 minutes" },
  { value: "1h", label: "Last 1 hour" },
  { value: "3h", label: "Last 3 hours" },
  { value: "6h", label: "Last 6 hours" },
  { value: "24h", label: "Last 24 hours" },
];

export function timeRangeToWindow(range: HeatmapTimeRange): { from: string; to: string } {
  const to = new Date();
  const minutes =
    range === "live" || range === "15m"
      ? 15
      : range === "30m"
        ? 30
        : range === "1h"
          ? 60
          : range === "3h"
            ? 180
            : range === "6h"
              ? 360
              : 24 * 60;
  const from = new Date(to.getTime() - minutes * 60_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function isLive(): boolean {
  return env.hasBackend && !env.demoMode && Boolean(getStoredAccessToken());
}

export function isHeatmapLive(): boolean {
  return isLive();
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function listServiceCategories(): Promise<ServiceCategoryOption[]> {
  if (!isLive()) {
    return [{ id: "demo-category", code: "CAB", name: "Cab (demo)" }];
  }
  const data = await apiRequest<ServiceCategoryOption[] | { items: ServiceCategoryOption[] }>(
    "/service-categories",
  );
  if (Array.isArray(data)) return data.filter((c) => c.isActive !== false);
  return (data.items ?? []).filter((c) => c.isActive !== false);
}

export async function getHeatmapHealth(cityId: string): Promise<HeatmapHealth> {
  if (!isLive()) {
    return {
      cityId,
      enabled: true,
      resolution: 8,
      lastUpdatedAt: null,
      ageSeconds: null,
      stale: true,
      hasData: false,
      status: "offline",
      metrics: { demand_events: 0, gps_events: 0, cell_updates: 0, broadcasts: 0 },
    };
  }
  return apiRequest<HeatmapHealth>(`/admin/heatmap/health${qs({ cityId })}`);
}

export async function getHeatmapAnalytics(input: {
  cityId: string;
  categoryId?: string;
  zoneId?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<HeatmapAnalytics> {
  if (!isLive()) {
    return {
      cityId: input.cityId,
      from: input.from ?? new Date(Date.now() - 86_400_000).toISOString(),
      to: input.to ?? new Date().toISOString(),
      totals: { activeDemand: 0, availablePilots: 0, samples: 0, avgPressure: 0, uniqueCells: 0 },
      topCells: [],
      snapshots: [],
      redisMetrics: {},
    };
  }
  return apiRequest<HeatmapAnalytics>(
    `/admin/heatmap/analytics${qs({
      cityId: input.cityId,
      categoryId: input.categoryId,
      zoneId: input.zoneId,
      from: input.from,
      to: input.to,
      limit: input.limit ?? 100,
    })}`,
  );
}

export async function listHeatmapConfigurations(cityId?: string): Promise<HeatmapConfigurationRow[]> {
  if (!isLive()) return [];
  const view = await getHeatmapConfigView({
    scope: cityId ? "CITY" : "GLOBAL",
    cityId,
  });
  if (!view?.recordId) return [];
  return [
    {
      id: view.recordId,
      cityId: view.cityId ?? cityId ?? "global",
      zoneId: view.zoneId,
      categoryId: view.categoryId,
      resolution: Number(view.effective.resolution),
      demandWindowSeconds: Number(view.effective.demandWindowSeconds),
      pilotFreshnessSeconds: Number(view.effective.pilotFreshnessSeconds),
      greenThreshold: Number(view.effective.greenThreshold),
      yellowThreshold: Number(view.effective.yellowThreshold),
      orangeThreshold: Number(view.effective.orangeThreshold),
      redThreshold: Number(view.effective.redThreshold),
      zeroSupplyIntensity: view.effective.zeroSupplyIntensity,
      emaAlpha: Number(view.effective.emaAlpha),
      hysteresisMargin: Number(view.effective.hysteresisMargin),
      enabled: Boolean(view.effective.enabled),
      updatedAt: view.updatedAt ?? new Date().toISOString(),
    },
  ];
}

export async function getHeatmapConfigView(input: {
  scope: HeatmapConfigScopeName;
  cityId?: string | null;
  zoneId?: string | null;
  categoryId?: string | null;
}): Promise<HeatmapConfigView | null> {
  if (!isLive()) return null;
  return apiRequest<HeatmapConfigView>(
    `/admin/heatmap/configuration${qs({
      scope: input.scope,
      cityId: input.cityId,
      zoneId: input.zoneId,
      categoryId: input.categoryId,
    })}`,
  );
}

export async function saveHeatmapConfig(body: {
  scope: HeatmapConfigScopeName;
  cityId?: string | null;
  zoneId?: string | null;
  categoryId?: string | null;
  expectedVersion: number | null;
  patch: Record<string, number | boolean | string | null>;
}): Promise<HeatmapConfigView> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to update heatmap configuration", 0, "NOT_CONFIGURED");
  }
  return apiRequest<HeatmapConfigView>("/admin/heatmap/configuration", {
    method: "POST",
    body: {
      scope: body.scope,
      cityId: body.cityId,
      zoneId: body.zoneId,
      categoryId: body.categoryId,
      expectedVersion: body.expectedVersion,
      ...body.patch,
    },
  });
}

export async function resetHeatmapConfigScope(body: {
  scope: HeatmapConfigScopeName;
  cityId?: string | null;
  zoneId?: string | null;
  categoryId?: string | null;
  expectedVersion: number | null;
}): Promise<HeatmapConfigView> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to reset heatmap configuration", 0, "NOT_CONFIGURED");
  }
  return apiRequest<HeatmapConfigView>("/admin/heatmap/configuration/reset", {
    method: "POST",
    body,
  });
}

export async function getHeatmapConfigHistory(input: {
  scope: HeatmapConfigScopeName;
  cityId?: string | null;
  zoneId?: string | null;
  categoryId?: string | null;
}): Promise<{ scopeKey: string; items: HeatmapConfigHistoryItem[] }> {
  if (!isLive()) return { scopeKey: "", items: [] };
  return apiRequest(`/admin/heatmap/configuration/history${qs({
    scope: input.scope,
    cityId: input.cityId,
    zoneId: input.zoneId,
    categoryId: input.categoryId,
  })}`);
}

export async function rollbackHeatmapConfig(body: {
  scope: HeatmapConfigScopeName;
  cityId?: string | null;
  zoneId?: string | null;
  categoryId?: string | null;
  auditId: string;
  expectedVersion: number | null;
}): Promise<HeatmapConfigView> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to restore heatmap configuration", 0, "NOT_CONFIGURED");
  }
  return apiRequest<HeatmapConfigView>("/admin/heatmap/configuration/rollback", {
    method: "POST",
    body,
  });
}

export async function previewHeatmapConfig(body: {
  cityId?: string | null;
  resolution: number;
  demandWindowSeconds: number;
  pilotFreshnessSeconds: number;
  greenThreshold: number;
  yellowThreshold: number;
  orangeThreshold: number;
  redThreshold: number;
}): Promise<{
  resolutionSummary: { areaKm2: number; description: string };
  referenceClassification: Array<{ pressure: number; intensity: HeatmapIntensity; note: string }>;
  supply: HeatmapConfigView["supply"];
}> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to preview heatmap configuration", 0, "NOT_CONFIGURED");
  }
  return apiRequest("/admin/heatmap/configuration/preview", { method: "POST", body });
}

export async function updateHeatmapConfiguration(
  id: string,
  body: Partial<{
    resolution: number;
    demandWindowSeconds: number;
    pilotFreshnessSeconds: number;
    greenThreshold: number;
    yellowThreshold: number;
    orangeThreshold: number;
    redThreshold: number;
    zeroSupplyIntensity: HeatmapIntensity;
    emaAlpha: number;
    hysteresisMargin: number;
    enabled: boolean;
  }>,
): Promise<HeatmapConfigurationRow> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to update heatmap configuration", 0, "NOT_CONFIGURED");
  }
  return apiRequest<HeatmapConfigurationRow>(`/admin/heatmap/configuration/${id}`, {
    method: "PATCH",
    body,
  });
}

export async function getHeatmapInitial(input: {
  categoryId: string;
  cityId: string;
  zoneId?: string;
  resolution?: number;
}): Promise<HeatmapInitial> {
  if (!isLive()) {
    return {
      cityId: input.cityId,
      categoryId: input.categoryId,
      resolution: input.resolution ?? 8,
      updatedAt: new Date().toISOString(),
      staleAfterSeconds: 90,
      cells: [],
      legend: [],
      isDemo: true,
    };
  }
  return apiRequest<HeatmapInitial>(
    `/heatmap/initial${qs({
      cityId: input.cityId,
      categoryId: input.categoryId,
      zoneId: input.zoneId,
      resolution: input.resolution,
    })}`,
  );
}

export async function getHeatmapCell(input: {
  h3CellId: string;
  categoryId: string;
  cityId: string;
}): Promise<HeatmapCellRow> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to load cell details", 0, "NOT_CONFIGURED");
  }
  return apiRequest<HeatmapCellRow>(
    `/heatmap/cells/${encodeURIComponent(input.h3CellId)}${qs({
      categoryId: input.categoryId,
      cityId: input.cityId,
    })}`,
  );
}

export async function getHeatmapPressureCells(input: {
  cityId: string;
  categoryId: string;
  zoneId?: string;
  resolution?: number;
  limit?: number;
  sort?: "pressure" | "demand" | "supply" | "recent";
}): Promise<HeatmapPressureCells> {
  if (!isLive()) {
    return {
      cityId: input.cityId,
      categoryId: input.categoryId,
      zoneId: input.zoneId ?? null,
      zoneName: null,
      updatedAt: new Date().toISOString(),
      resolution: input.resolution ?? 8,
      sort: input.sort ?? "pressure",
      cells: [],
    };
  }
  return apiRequest<HeatmapPressureCells>(
    `/admin/heatmap/pressure-cells${qs({
      cityId: input.cityId,
      categoryId: input.categoryId,
      zoneId: input.zoneId,
      resolution: input.resolution,
      limit: input.limit ?? 40,
      sort: input.sort ?? "pressure",
    })}`,
  );
}

export async function listHeatmapZones(cityId: string): Promise<HeatmapZone[]> {
  if (!isLive()) return [];
  return apiRequest<HeatmapZone[]>(`/admin/heatmap/zones${qs({ cityId })}`);
}

export async function refreshHeatmapAggregation(cityId: string): Promise<{
  cityId: string;
  demandRestored: number;
  supplyRestored: number;
}> {
  if (!isLive()) {
    throw new ApiError("Connect the backend to refresh heatmap aggregation", 0, "NOT_CONFIGURED");
  }
  return apiRequest(`/admin/heatmap/recover`, {
    method: "POST",
    body: { cityId },
  });
}

export function intensityTone(
  intensity: HeatmapIntensity,
): "success" | "warning" | "danger" | "neutral" {
  if (intensity === "GREEN") return "success";
  if (intensity === "YELLOW" || intensity === "ORANGE") return "warning";
  if (intensity === "RED") return "danger";
  return "neutral";
}

export function validateThresholdOrder(input: {
  green: number;
  yellow: number;
  orange: number;
  red: number;
}): string | null {
  if (!(input.green < input.yellow && input.yellow < input.orange && input.orange < input.red)) {
    return "Thresholds must be strictly ordered: green < yellow < orange < red";
  }
  return null;
}
