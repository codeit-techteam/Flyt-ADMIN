/**
 * Admin surge pricing API — commercial multipliers are independent of HeatMap colour.
 */

import { env } from "@/config/env";
import { apiRequest, getStoredAccessToken } from "@/lib/api-client";

export interface SurgeThresholdBand {
  minPressure: number;
  maxPressure: number | null;
  multiplier: number;
}

export interface SurgePolicy {
  id: string;
  name: string;
  cityId: string;
  zoneId: string | null;
  categoryId: string | null;
  h3CellId: string | null;
  enabled: boolean;
  published: boolean;
  emergencyDisabled: boolean;
  priority: number;
  maximumMultiplier: number | string;
  entryPressure: number | string;
  exitPressure: number | string;
  minimumDemand: number;
  minimumSupply?: number;
  thresholds: SurgeThresholdBand[] | unknown;
  version: number;
  updatedAt: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
}

export interface SurgeAnalytics {
  cityId: string | null;
  windowHours: number;
  snapshotCount: number;
  activeSurgeZones: number;
  averageDemandPressure: number;
  surgeAdjustedQuoteCount: number;
  activePolicies: number;
  latest: Array<{
    h3CellId: string;
    categoryId: string;
    appliedMultiplier: number;
    demandPressure: number;
    activeDemand: number;
    availableSupply: number;
    eligibilityStatus: string;
    calculatedAt: string;
  }>;
}

export interface SurgeAuditRow {
  id: string;
  policyId: string | null;
  actorId: string;
  action: string;
  reason: string | null;
  createdAt: string;
}

function isLive(): boolean {
  return Boolean(env.hasBackend && !env.demoMode && getStoredAccessToken());
}

const demoPolicies: SurgePolicy[] = [
  {
    id: "demo-policy-1",
    name: "Hyderabad city default (draft)",
    cityId: "hyderabad",
    zoneId: null,
    categoryId: null,
    h3CellId: null,
    enabled: false,
    published: false,
    emergencyDisabled: false,
    priority: 100,
    maximumMultiplier: 1.5,
    entryPressure: 0.5,
    exitPressure: 0.35,
    minimumDemand: 2,
    thresholds: [
      { minPressure: 0, maxPressure: 0.5, multiplier: 1 },
      { minPressure: 0.5, maxPressure: 1.0, multiplier: 1.05 },
      { minPressure: 1.0, maxPressure: 1.5, multiplier: 1.1 },
      { minPressure: 1.5, maxPressure: 2.0, multiplier: 1.25 },
      { minPressure: 2.0, maxPressure: 3.0, multiplier: 1.4 },
      { minPressure: 3.0, maxPressure: null, multiplier: 1.5 },
    ],
    version: 1,
    updatedAt: new Date().toISOString(),
    effectiveFrom: new Date().toISOString(),
    effectiveUntil: null,
  },
];

export async function listSurgePolicies(cityId = "hyderabad"): Promise<{
  policies: SurgePolicy[];
  activeSnapshots: unknown[];
}> {
  if (!isLive()) {
    return { policies: demoPolicies, activeSnapshots: [] };
  }
  return apiRequest(`/admin/pricing/surge?cityId=${encodeURIComponent(cityId)}`);
}

export async function getSurgeAnalytics(cityId = "hyderabad"): Promise<SurgeAnalytics> {
  if (!isLive()) {
    return {
      cityId,
      windowHours: 24,
      snapshotCount: 0,
      activeSurgeZones: 0,
      averageDemandPressure: 0,
      surgeAdjustedQuoteCount: 0,
      activePolicies: 0,
      latest: [],
    };
  }
  return apiRequest(`/admin/pricing/surge/analytics?cityId=${encodeURIComponent(cityId)}`);
}

export async function listSurgeHistory(policyId?: string): Promise<SurgeAuditRow[]> {
  if (!isLive()) return [];
  const q = policyId ? `?policyId=${encodeURIComponent(policyId)}` : "";
  return apiRequest(`/admin/pricing/surge/history${q}`);
}

export async function enableSurgePolicy(policyId: string): Promise<SurgePolicy> {
  if (!isLive()) throw new Error("Backend required");
  return apiRequest(`/admin/pricing/surge/${policyId}/enable`, { method: "POST" });
}

export async function disableSurgePolicy(policyId: string): Promise<SurgePolicy> {
  if (!isLive()) throw new Error("Backend required");
  return apiRequest(`/admin/pricing/surge/${policyId}/disable`, { method: "POST" });
}

export async function publishSurgePolicy(policyId: string): Promise<SurgePolicy> {
  if (!isLive()) throw new Error("Backend required");
  return apiRequest(`/admin/pricing/surge/${policyId}/publish`, { method: "POST" });
}

export async function previewSurgePolicy(
  policyId: string,
  body: { activeDemand: number; availableSupply: number },
): Promise<{
  appliedMultiplier: number;
  demandPressure: number;
  eligibilityStatus: string;
  eligibilityReason: string;
}> {
  if (!isLive()) {
    const pressure = body.availableSupply === 0
      ? Math.min(10, body.activeDemand)
      : body.activeDemand / Math.max(1, body.availableSupply);
    return {
      appliedMultiplier: pressure >= 1.5 ? 1.25 : 1,
      demandPressure: pressure,
      eligibilityStatus: pressure >= 1.5 ? "ELIGIBLE" : "INELIGIBLE",
      eligibilityReason: "Demo preview",
    };
  }
  return apiRequest(`/admin/pricing/surge/${policyId}/preview`, {
    method: "POST",
    body,
  });
}

export async function emergencyDisableSurge(input: {
  reason: string;
  cityId?: string;
  zoneId?: string;
}): Promise<void> {
  if (!isLive()) throw new Error("Backend required");
  await apiRequest(`/admin/pricing/surge/emergency-disable`, {
    method: "POST",
    body: input,
  });
}

export async function emergencyEnableSurge(scope?: {
  cityId?: string;
  zoneId?: string;
}): Promise<void> {
  if (!isLive()) throw new Error("Backend required");
  await apiRequest(`/admin/pricing/surge/emergency-enable`, {
    method: "POST",
    body: scope ?? {},
  });
}

export type SurgeCellRow = {
  h3CellId: string;
  cityId: string;
  zoneId: string | null;
  categoryId: string;
  activeDemand: number;
  availableSupply: number;
  demandPressure: number;
  appliedMultiplier: number;
  proposedMultiplier: number;
  eligibilityStatus: string;
  eligibilityReason: string | null;
  policyId: string | null;
  policyVersion: number | null;
  degraded: boolean;
  dataFreshnessSeconds: number;
  calculatedAt: string;
};

export async function listSurgeCells(cityId?: string): Promise<SurgeCellRow[]> {
  if (!isLive()) return [];
  const q = cityId ? `?cityId=${encodeURIComponent(cityId)}` : "";
  return apiRequest(`/admin/pricing/surge/cells${q}`);
}

export async function getSurgeCellDetail(
  cellId: string,
  cityId?: string,
): Promise<SurgeCellRow | null> {
  if (!isLive()) return null;
  const q = cityId ? `?cityId=${encodeURIComponent(cityId)}` : "";
  return apiRequest(`/admin/pricing/surge/cells/${encodeURIComponent(cellId)}${q}`);
}

export type CreateSurgePolicyInput = {
  name: string;
  cityId: string;
  zoneId?: string | null;
  categoryId?: string | null;
  enabled?: boolean;
  published?: boolean;
  priority?: number;
  minimumDemand?: number;
  minimumSupply?: number;
  maximumMultiplier?: number;
  entryPressure?: number;
  exitPressure?: number;
  thresholds?: SurgeThresholdBand[];
  effectiveFrom?: string;
  effectiveUntil?: string | null;
};

export async function createSurgePolicy(input: CreateSurgePolicyInput): Promise<SurgePolicy> {
  if (!isLive()) throw new Error("Backend required");
  return apiRequest<SurgePolicy>("/admin/pricing/surge", {
    method: "POST",
    body: input,
  });
}

export async function updateSurgePolicy(
  policyId: string,
  patch: Partial<CreateSurgePolicyInput>,
): Promise<SurgePolicy> {
  if (!isLive()) throw new Error("Backend required");
  return apiRequest<SurgePolicy>(`/admin/pricing/surge/${policyId}`, {
    method: "PATCH",
    body: patch,
  });
}
