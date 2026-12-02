/**
 * Live finance / payments / payouts / cash collections against FLYT-Backend admin APIs.
 */

import { env } from "@/config/env";
import { apiRequest, getStoredAccessToken } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import type { PaymentStatus, Transaction } from "@/types";
import { mapBackendPayment } from "@/services/admin-live-mappers";

function isLive(): boolean {
  return getDataMode() === "live" && !env.demoMode && Boolean(getStoredAccessToken());
}

export type FinanceOverview = {
  range: { from: string; to: string };
  grossRideValue: number;
  collectedPayments: number;
  pendingPayments: number;
  cashRides: number;
  onlineRides: number;
  refundsAmount: number;
  refundsCount: number;
  flytCommission: number;
  pilotEarnings: number;
  fareVolume: number;
  pendingPayoutsAmount: number;
  pendingPayoutsCount: number;
  completedPayoutsAmount: number;
  completedPayoutsCount: number;
  unsettledCashAmount: number;
  unsettledCashCommissionDue: number;
  unsettledCashCount: number;
};

export type CommissionRow = {
  id: string;
  rideId: string;
  fareAmount: number;
  commissionPercent: number;
  commissionAmount: number;
  pilotPayable: number;
  createdAt: string;
  ride?: {
    rideNumber?: string | null;
    status?: string;
    mode?: string;
    pilot?: { id: string; firstName?: string | null; lastName?: string | null } | null;
    customer?: { id: string; firstName?: string | null; lastName?: string | null } | null;
  } | null;
};

export type PayoutRow = {
  id: string;
  pilotId: string;
  amount: number;
  status: string;
  periodStart: string;
  periodEnd: string;
  reference?: string | null;
  processedAt?: string | null;
  createdAt: string;
  pilot?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    user?: { phone?: string | null };
  } | null;
};

export type CashCollectionRow = {
  id: string;
  rideId: string;
  pilotId: string;
  amountCollected: number;
  commissionDue: number;
  settled: boolean;
  settledAt?: string | null;
  createdAt: string;
  ride?: { rideNumber?: string | null; status?: string } | null;
  pilot?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    user?: { phone?: string | null };
  } | null;
};

export async function getFinanceOverview(opts?: {
  from?: string;
  to?: string;
}): Promise<FinanceOverview | null> {
  if (!isLive()) return null;
  const params = new URLSearchParams();
  if (opts?.from) params.set("from", opts.from);
  if (opts?.to) params.set("to", opts.to);
  const qs = params.toString();
  return apiRequest<FinanceOverview>(`/admin/finance/overview${qs ? `?${qs}` : ""}`);
}

export async function listLivePayments(filters?: {
  status?: string;
  q?: string;
}): Promise<Transaction[]> {
  if (!isLive()) return [];
  const params = new URLSearchParams({ limit: "100", page: "1" });
  if (filters?.status && filters.status !== "all") {
    params.set("status", filters.status.toUpperCase());
  }
  if (filters?.q) params.set("q", filters.q);
  const live = await apiRequest<{ items: unknown[] }>(`/admin/payments?${params}`);
  return (live.items ?? []).map((row) => mapBackendPayment(row as never));
}

export async function getPaymentDetail(paymentId: string) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest<Record<string, unknown>>(`/admin/payments/${paymentId}`);
}

export async function listCommissions(): Promise<CommissionRow[]> {
  if (!isLive()) return [];
  const live = await apiRequest<{ items: CommissionRow[] }>(
    "/admin/commissions?limit=100&page=1",
  );
  return live.items ?? [];
}

export async function listPayouts(status?: string): Promise<PayoutRow[]> {
  if (!isLive()) return [];
  const params = new URLSearchParams({ limit: "100", page: "1" });
  if (status && status !== "all") params.set("status", status);
  const live = await apiRequest<{ items: PayoutRow[] }>(`/admin/payouts?${params}`);
  return live.items ?? [];
}

export async function markPayoutPaid(payoutId: string, reference?: string) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest(`/admin/payouts/${payoutId}/mark-paid`, {
    method: "POST",
    body: { reference },
  });
}

export async function listCashCollections(settled?: "true" | "false"): Promise<CashCollectionRow[]> {
  if (!isLive()) return [];
  const params = new URLSearchParams({ limit: "100", page: "1" });
  if (settled) params.set("settled", settled);
  const live = await apiRequest<{ items: CashCollectionRow[] }>(
    `/admin/cash-collections?${params}`,
  );
  return live.items ?? [];
}

export async function settleCashCollection(collectionId: string) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest(`/admin/cash-collections/${collectionId}/settle`, { method: "POST" });
}

export function mapPayoutStatus(status: string): PaymentStatus {
  switch (status.toUpperCase()) {
    case "PAID":
      return "paid";
    case "FAILED":
    case "CANCELLED":
      return "failed";
    default:
      return "pending";
  }
}

export type PricingConfigRow = {
  id: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  waitingPerMinute: number;
  freeWaitingMinutes?: number;
  bookingFee?: number;
  nightSurchargePercent?: number;
  nightStartMinute?: number | null;
  nightEndMinute?: number | null;
  airportSurcharge?: number;
  taxPercent?: number;
  minimumFare: number;
  cancellationFee: number;
  commissionPercent: number;
  isActive: boolean;
  version?: number;
  currency: string;
  serviceCategoryId?: string;
  vehicleCategoryId?: string;
  cityId?: string | null;
  zoneId?: string | null;
  serviceCategory?: { id: string; code: string; name: string } | null;
  vehicleCategory?: { id: string; code: string; name: string } | null;
  zone?: { id: string; code: string; name: string } | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type PricingCatalog = {
  serviceCategories: Array<{
    id: string;
    code: string;
    name: string;
    vehicleCategoryId?: string;
  }>;
  vehicleCategories: Array<{ id: string; code: string; name: string }>;
  zones: Array<{
    id: string;
    code: string;
    name: string;
    cityId?: string | null;
    city?: string | null;
  }>;
};

export type PricingAuditRow = {
  id: string;
  action: string;
  entityId?: string | null;
  metadata?: unknown;
  createdAt: string;
  actor?: {
    id: string;
    phone?: string | null;
    admin?: { firstName?: string | null; lastName?: string | null } | null;
  } | null;
};

export async function listPricingConfigurations(filters?: {
  q?: string;
  isActive?: boolean;
  serviceCategoryId?: string;
  vehicleCategoryId?: string;
  zoneId?: string;
  cityId?: string;
}): Promise<PricingConfigRow[]> {
  if (!isLive()) return [];
  const qs = new URLSearchParams();
  if (filters?.q) qs.set("q", filters.q);
  if (filters?.isActive != null) qs.set("isActive", String(filters.isActive));
  if (filters?.serviceCategoryId) qs.set("serviceCategoryId", filters.serviceCategoryId);
  if (filters?.vehicleCategoryId) qs.set("vehicleCategoryId", filters.vehicleCategoryId);
  if (filters?.zoneId) qs.set("zoneId", filters.zoneId);
  if (filters?.cityId) qs.set("cityId", filters.cityId);
  const q = qs.toString();
  return apiRequest<PricingConfigRow[]>(`/admin/pricing-configurations${q ? `?${q}` : ""}`);
}

export async function getPricingCatalog(): Promise<PricingCatalog> {
  if (!isLive()) {
    return { serviceCategories: [], vehicleCategories: [], zones: [] };
  }
  return apiRequest<PricingCatalog>("/admin/pricing-catalog");
}

export async function createPricingConfiguration(input: {
  serviceCategoryId: string;
  vehicleCategoryId: string;
  cityId?: string | null;
  zoneId?: string | null;
  currency?: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  waitingPerMinute?: number;
  freeWaitingMinutes?: number;
  bookingFee?: number;
  nightSurchargePercent?: number;
  nightStartMinute?: number | null;
  nightEndMinute?: number | null;
  airportSurcharge?: number;
  taxPercent?: number;
  minimumFare: number;
  cancellationFee?: number;
  commissionPercent: number;
  isActive?: boolean;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}): Promise<PricingConfigRow> {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest<PricingConfigRow>("/admin/pricing-configurations", {
    method: "POST",
    body: input,
  });
}

export type ServiceCatalogue = {
  serviceCategories: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    vehicleCategoryId: string;
    vehicleCategoryCode: string;
    capacity: number;
    isActive: boolean;
    activePricingCount: number;
    bookable: boolean;
  }>;
  vehicleCategories: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    capacity: number;
    isActive: boolean;
    sortOrder: number;
  }>;
};

export async function getServiceCatalogue(): Promise<ServiceCatalogue> {
  if (!isLive()) return { serviceCategories: [], vehicleCategories: [] };
  return apiRequest<ServiceCatalogue>("/admin/service-categories");
}

export async function createVehicleCategory(input: {
  code: string;
  name: string;
  description?: string;
  capacity: number;
  sortOrder?: number;
}) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest("/admin/service-categories/vehicle-categories", { method: "POST", body: input });
}

export async function createServiceCategory(input: {
  code: string;
  name: string;
  description?: string;
  vehicleCategoryId: string;
}) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest("/admin/service-categories", { method: "POST", body: input });
}

export async function setServiceCategoryActive(id: string, isActive: boolean) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest(`/admin/service-categories/${id}`, { method: "PATCH", body: { isActive } });
}

export async function duplicatePricingConfiguration(configId: string): Promise<PricingConfigRow> {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest<PricingConfigRow>(`/admin/pricing-configurations/${configId}/duplicate`, {
    method: "POST",
  });
}

export async function listPricingConfigurationHistory(
  configId: string,
): Promise<PricingAuditRow[]> {
  if (!isLive()) return [];
  return apiRequest<PricingAuditRow[]>(`/admin/pricing-configurations/${configId}/history`);
}

export async function updatePricingConfiguration(
  configId: string,
  patch: Partial<{
    baseFare: number;
    perKmRate: number;
    perMinuteRate: number;
    waitingPerMinute: number;
    freeWaitingMinutes: number;
    bookingFee: number;
    nightSurchargePercent: number;
    nightStartMinute: number | null;
    nightEndMinute: number | null;
    airportSurcharge: number;
    taxPercent: number;
    minimumFare: number;
    cancellationFee: number;
    commissionPercent: number;
    isActive: boolean;
    cityId: string | null;
    zoneId: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
  }>,
) {
  if (!isLive()) throw new Error("Live backend required");
  return apiRequest<PricingConfigRow>(`/admin/pricing-configurations/${configId}`, {
    method: "PATCH",
    body: patch,
  });
}
