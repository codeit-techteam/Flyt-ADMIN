/**
 * Live H3 demand heatmap admin API client.
 * Intensity is operational guidance only — never auto-linked to surge pricing.
 */

import { env } from "@/config/env";
import { ApiError, apiRequest, getStoredAccessToken } from "@/lib/api-client";

export type HeatmapIntensity = "GREY" | "GREEN" | "YELLOW" | "ORANGE" | "RED";

export interface HeatmapCellRow {
  h3CellId: string;
  categoryId: string;
  activeDemand: number;
  availablePilots: number;
  demandPressure: number;
  intensity: HeatmapIntensity;
  calculatedAt: string;
  center?: { latitude: number; longitude: number };
  /** Closed WGS84 ring from backend H3 geometry for Google Maps polygons. */
  vertices?: Array<{ latitude: number; longitude: number }>;
}

export interface HeatmapHealth {
  cityId: string;
  enabled: boolean;
  resolution: number;
  lastUpdatedAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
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
  enabled: boolean;
  updatedAt: string;
  zone?: { id: string; code: string; name: string } | null;
  category?: { id: string; code: string; name: string } | null;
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
  };
  snapshots: HeatmapCellRow[];
  redisMetrics: Record<string, number>;
}

function isLive(): boolean {
  return env.hasBackend && !env.demoMode && Boolean(getStoredAccessToken());
}

export function isHeatmapLive(): boolean {
  return isLive();
}

export async function getHeatmapHealth(cityId = "hyderabad"): Promise<HeatmapHealth> {
  if (!isLive()) {
    return {
      cityId,
      enabled: true,
      resolution: 8,
      lastUpdatedAt: new Date().toISOString(),
      ageSeconds: 12,
      stale: false,
      metrics: { demand_events: 0, gps_events: 0, cell_updates: 0, broadcasts: 0 },
    };
  }
  return apiRequest<HeatmapHealth>(`/admin/heatmap/health?cityId=${encodeURIComponent(cityId)}`);
}

export async function getHeatmapAnalytics(cityId = "hyderabad"): Promise<HeatmapAnalytics> {
  if (!isLive()) {
    return {
      cityId,
      from: new Date(Date.now() - 86_400_000).toISOString(),
      to: new Date().toISOString(),
      totals: { activeDemand: 0, availablePilots: 0, samples: 0, avgPressure: 0 },
      snapshots: [],
      redisMetrics: {},
    };
  }
  return apiRequest<HeatmapAnalytics>(
    `/admin/heatmap/analytics?cityId=${encodeURIComponent(cityId)}&limit=100`,
  );
}

export async function listHeatmapConfigurations(cityId = "hyderabad"): Promise<HeatmapConfigurationRow[]> {
  if (!isLive()) {
    return [
      {
        id: "demo-config",
        cityId,
        zoneId: null,
        categoryId: null,
        resolution: 8,
        demandWindowSeconds: 300,
        pilotFreshnessSeconds: 60,
        greenThreshold: 0.5,
        yellowThreshold: 1.5,
        orangeThreshold: 3,
        redThreshold: 5,
        zeroSupplyIntensity: "RED",
        enabled: true,
        updatedAt: new Date().toISOString(),
      },
    ];
  }
  return apiRequest<HeatmapConfigurationRow[]>(
    `/admin/heatmap/configuration?cityId=${encodeURIComponent(cityId)}`,
  );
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

export async function getHeatmapInitial(categoryId: string, cityId = "hyderabad") {
  if (!isLive()) {
    return {
      cityId,
      categoryId,
      resolution: 8,
      updatedAt: new Date().toISOString(),
      cells: [] as HeatmapCellRow[],
      isDemo: true,
    };
  }
  return apiRequest<{
    cityId: string;
    categoryId: string | null;
    resolution: number;
    updatedAt: string;
    cells: HeatmapCellRow[];
    isDemo: boolean;
  }>(`/heatmap/initial?cityId=${encodeURIComponent(cityId)}&categoryId=${encodeURIComponent(categoryId)}`);
}

export function intensityTone(intensity: HeatmapIntensity): "success" | "warning" | "danger" | "neutral" {
  if (intensity === "GREEN") return "success";
  if (intensity === "YELLOW" || intensity === "ORANGE") return "warning";
  if (intensity === "RED") return "danger";
  return "neutral";
}
