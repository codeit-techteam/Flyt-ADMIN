/**
 * Live Service Areas admin API client.
 * Backed by `/admin/service-areas/*` on FLYT Backend.
 */

import { apiRequest } from "@/lib/api-client";

export type OperatingCityStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "COMING_SOON"
  | "TEMPORARILY_SUSPENDED";

export type ServiceZoneStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "COMING_SOON"
  | "TEMPORARILY_SUSPENDED"
  | "MAINTENANCE";

export type ServiceAreaCity = {
  id: string;
  code: string;
  name: string;
  state: string;
  country: string;
  timezone: string;
  currency: string;
  status: OperatingCityStatus;
  latitude: number;
  longitude: number;
  radiusKm: number;
  boundaryGeoJson: unknown | null;
  launchDate: string | null;
  acceptingBookings: boolean;
  supportedCategories: string[] | null;
  supportedModes: string[];
  zoneCount?: number;
  activeZoneCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type ServiceAreaZone = {
  id: string;
  code: string;
  name: string;
  city: string;
  cityId: string | null;
  description: string | null;
  status: ServiceZoneStatus;
  isActive: boolean;
  priority: number;
  centerLat: number | null;
  centerLng: number | null;
  areaSqKm: number | null;
  boundaryGeoJson: unknown | null;
  hasGeometry: boolean;
  acceptingBookings: boolean;
  dispatchEnabled: boolean;
  scheduledRidesEnabled: boolean;
  operatingHours: unknown | null;
  supportedCategories: string[] | null;
  supportedModes: string[] | null;
  restrictionReason: string | null;
  restrictionStartsAt: string | null;
  restrictionEndsAt: string | null;
  activeRides?: number;
  searchingRides?: number;
  availablePilots?: number | null;
  demandLevel?: string | null;
  completedRidesToday?: number;
  createdAt: string;
  updatedAt: string;
};

export type ServiceAreasOverview = {
  totals: {
    cities: number;
    activeCities: number;
    inactiveCities: number;
    zones: number;
    activeZones: number;
    inactiveZones: number;
    acceptingRides: number;
    temporarilySuspended: number;
    vehicleCategories: number;
    supportedModes: string[];
  };
  cities: ServiceAreaCity[];
  vehicleCategories: Array<{
    id: string;
    code: string;
    name: string;
    capacity: number;
    isActive: boolean;
  }>;
  modes: Array<{
    id: string;
    label: string;
    description: string;
    customerSupported: boolean;
    pilotDispatchSupported: boolean;
  }>;
};

export type ConfigWarning = {
  severity: "error" | "warning" | "info";
  code: string;
  description: string;
  cityId?: string | null;
  zoneId?: string | null;
  recommendedAction: string;
  fixPath?: string;
};

export type GeometryValidation = {
  valid: boolean;
  errors: string[];
  warnings: string[];
  areaSqKm: number | null;
  center: { lat: number; lng: number } | null;
  ringPointCount: number;
  overlaps: Array<{ zoneId: string; code: string; name: string }>;
};

const BASE = "/admin/service-areas";

export async function fetchServiceAreasOverview() {
  return apiRequest<ServiceAreasOverview>(`${BASE}/overview`);
}

export async function fetchServiceAreaCities(params?: {
  status?: OperatingCityStatus;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiRequest<{ items: ServiceAreaCity[] }>(`${BASE}/cities${suffix}`);
}

export async function createServiceAreaCity(body: Record<string, unknown>) {
  return apiRequest<ServiceAreaCity>(`${BASE}/cities`, { method: "POST", body });
}

export async function updateServiceAreaCity(id: string, body: Record<string, unknown>) {
  return apiRequest<ServiceAreaCity>(`${BASE}/cities/${id}`, { method: "PATCH", body });
}

export async function activateServiceAreaCity(id: string, reason?: string) {
  return apiRequest<ServiceAreaCity>(`${BASE}/cities/${id}/activate`, {
    method: "POST",
    body: { reason },
  });
}

export async function deactivateServiceAreaCity(id: string, reason?: string) {
  return apiRequest<ServiceAreaCity>(`${BASE}/cities/${id}/deactivate`, {
    method: "POST",
    body: { reason },
  });
}

export async function suspendServiceAreaCity(id: string, reason?: string) {
  return apiRequest<ServiceAreaCity>(`${BASE}/cities/${id}/suspend`, {
    method: "POST",
    body: { reason },
  });
}

export async function fetchServiceAreaZones(params?: {
  cityId?: string;
  status?: ServiceZoneStatus;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.cityId) qs.set("cityId", params.cityId);
  if (params?.status) qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiRequest<{
    items: ServiceAreaZone[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>(`${BASE}/zones${suffix}`);
}

export async function fetchServiceAreaZone(id: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}`);
}

export async function createServiceAreaZone(body: Record<string, unknown>) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones`, { method: "POST", body });
}

export async function updateServiceAreaZone(id: string, body: Record<string, unknown>) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}`, { method: "PATCH", body });
}

export async function activateServiceAreaZone(id: string, reason?: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/activate`, {
    method: "POST",
    body: { reason },
  });
}

export async function deactivateServiceAreaZone(id: string, reason?: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/deactivate`, {
    method: "POST",
    body: { reason },
  });
}

export async function suspendServiceAreaZone(id: string, reason?: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/suspend`, {
    method: "POST",
    body: { reason },
  });
}

export async function resumeServiceAreaZone(id: string, reason?: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/resume`, {
    method: "POST",
    body: { reason },
  });
}

export async function duplicateServiceAreaZone(id: string) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/duplicate`, { method: "POST", body: {} });
}

export async function deleteServiceAreaZone(id: string) {
  return apiRequest<{ deleted: boolean; id: string }>(`${BASE}/zones/${id}`, {
    method: "DELETE",
  });
}

export async function updateZoneGeometry(id: string, boundaryGeoJson: unknown) {
  return apiRequest<ServiceAreaZone & { validation: GeometryValidation }>(
    `${BASE}/zones/${id}/geometry`,
    { method: "PUT", body: { boundaryGeoJson } },
  );
}

export async function validateZoneGeometry(body: {
  boundaryGeoJson: unknown;
  cityId?: string;
  excludeZoneId?: string;
}) {
  return apiRequest<GeometryValidation>(`${BASE}/geometry/validate`, {
    method: "POST",
    body,
  });
}

export async function updateZoneAvailability(id: string, body: Record<string, unknown>) {
  return apiRequest<ServiceAreaZone>(`${BASE}/zones/${id}/availability`, {
    method: "PUT",
    body,
  });
}

export async function fetchZonePerformance(id: string, from?: string, to?: string) {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiRequest<{
    zoneId: string;
    totalRides: number;
    completedRides: number;
    cancelledRides: number;
    activeRides: number;
    searchingRides: number;
    completionRate: number | null;
    cancellationRate: number | null;
    grossBookingValue: number;
  }>(`${BASE}/zones/${id}/performance${suffix}`);
}

export async function fetchServiceAreaCategories() {
  return apiRequest<{
    items: Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      capacity: number;
      isActive: boolean;
      sortOrder: number;
      vehicleCount: number;
      serviceCategoryCount: number;
    }>;
  }>(`${BASE}/categories`);
}

export async function updateServiceAreaCategory(id: string, body: Record<string, unknown>) {
  return apiRequest(`${BASE}/categories/${id}`, { method: "PATCH", body });
}

export async function fetchModePolicies() {
  return apiRequest<{
    modes: Array<{
      id: string;
      label: string;
      eligibility?: string;
      cities: Array<{ cityId: string; enabled: boolean }>;
    }>;
  }>(`${BASE}/modes`);
}

export async function updateCityModes(cityId: string, modes: string[]) {
  return apiRequest(`${BASE}/cities/${cityId}/modes`, {
    method: "PATCH",
    body: { modes },
  });
}

export async function fetchConfigurationWarnings() {
  return apiRequest<{
    warningCount: number;
    errorCount: number;
    warnings: ConfigWarning[];
  }>(`${BASE}/configuration/validate`);
}

export async function fetchServiceAreaAuditLogs(page = 1, limit = 20) {
  return apiRequest<{
    items: Array<{
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      metadata: unknown;
      createdAt: string;
      actor: { id: string; email: string | null; phone: string | null } | null;
    }>;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>(`${BASE}/audit-logs?page=${page}&limit=${limit}`);
}

export function exportServiceAreasConfigCsv(
  cities: ServiceAreaCity[],
  zones: ServiceAreaZone[],
): string {
  const lines = [
    "type,id,code,name,city,status,acceptingBookings,updatedAt",
    ...cities.map(
      (c) =>
        `city,${c.id},${c.code},"${c.name}",,${c.status},${c.acceptingBookings},${c.updatedAt}`,
    ),
    ...zones.map(
      (z) =>
        `zone,${z.id},${z.code},"${z.name}",${z.cityId ?? z.city},${z.status},${z.acceptingBookings},${z.updatedAt}`,
    ),
  ];
  return lines.join("\n");
}

export function downloadTextFile(filename: string, content: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
