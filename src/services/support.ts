/**
 * Live support tickets + promotions against FLYT-Backend admin APIs.
 */

import { env } from "@/config/env";
import { apiRequest, getStoredAccessToken } from "@/lib/api-client";
import type { PromoCode, SupportTicket, TicketStatus } from "@/types";

function isLive(): boolean {
  return env.hasBackend && !env.demoMode && Boolean(getStoredAccessToken());
}

type BackendTicket = {
  id: string;
  subject: string;
  body: string;
  status: string;
  assignedTo?: string | null;
  agentName?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    experience?: string | null;
    user?: { phone?: string | null };
  } | null;
};

type BackendPromotion = {
  id: string;
  code: string;
  description?: string | null;
  discountType: string;
  discountValue: number;
  maxUses?: number | null;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export function mapTicketStatus(status?: string | null): TicketStatus {
  switch ((status ?? "").toUpperCase()) {
    case "IN_PROGRESS":
      return "investigating";
    case "RESOLVED":
      return "resolved";
    case "CLOSED":
      return "resolved";
    default:
      return "open";
  }
}

export function backendTicketStatus(status: TicketStatus): string {
  switch (status) {
    case "investigating":
    case "pending":
    case "awaiting_info":
    case "escalated":
      return "IN_PROGRESS";
    case "resolved":
      return "RESOLVED";
    default:
      return "OPEN";
  }
}

export function mapBackendTicket(row: BackendTicket): SupportTicket {
  const name = [row.customer?.firstName, row.customer?.lastName].filter(Boolean).join(" ").trim();
  const closed = ["RESOLVED", "CLOSED"].includes((row.status ?? "").toUpperCase());
  return {
    id: row.id,
    subject: row.subject,
    description: row.body,
    category: "other",
    requesterName: name || "Customer",
    requesterId: row.customer?.id ?? "",
    requesterType: "customer",
    requesterTier: row.customer?.experience ?? "STANDARD",
    rideId: null,
    channel: "in_app",
    status: mapTicketStatus(row.status),
    priority: "p3",
    agentName: row.agentName ?? null,
    slaMinutesLeft: closed ? null : 240,
    city: "—",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapBackendPromotion(row: BackendPromotion): PromoCode {
  const now = Date.now();
  const ends = new Date(row.endsAt).getTime();
  let status: PromoCode["status"] = "paused";
  if (row.isActive && ends >= now) status = "active";
  else if (ends < now) status = "expired";

  const type = row.discountType.toLowerCase() === "percent" ? "percent" : "flat";

  return {
    id: row.id,
    code: row.code,
    discountType: type,
    discountValue: Number(row.discountValue),
    status,
    usageCount: row.usedCount,
    maxUsage: row.maxUses ?? null,
    endsAt: row.endsAt,
  };
}

export async function listLiveTickets(filters?: {
  q?: string;
  status?: string;
}): Promise<{ items: SupportTicket[]; counts: Record<string, number> }> {
  if (!isLive()) return { items: [], counts: {} };
  const params = new URLSearchParams({ limit: "100", page: "1" });
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.status && filters.status !== "all") {
    params.set("status", backendTicketStatus(filters.status as TicketStatus));
  }
  const live = await apiRequest<{
    items: BackendTicket[];
    counts?: { open: number; inProgress: number; resolved: number; closed: number; total: number };
  }>(`/admin/support-tickets?${params}`);
  return {
    items: (live.items ?? []).map(mapBackendTicket),
    counts: {
      open: live.counts?.open ?? 0,
      investigating: live.counts?.inProgress ?? 0,
      resolved: (live.counts?.resolved ?? 0) + (live.counts?.closed ?? 0),
      all: live.counts?.total ?? live.items?.length ?? 0,
    },
  };
}

export async function getLiveTicket(id: string): Promise<SupportTicket | null> {
  if (!isLive()) return null;
  const live = await apiRequest<BackendTicket>(`/admin/support-tickets/${id}`);
  return mapBackendTicket(live);
}

export async function updateLiveTicket(
  id: string,
  patch: { status?: TicketStatus; assignToSelf?: boolean },
): Promise<SupportTicket> {
  if (!isLive()) throw new Error("Live backend required");
  const body: Record<string, unknown> = {};
  if (patch.status) body.status = backendTicketStatus(patch.status);
  if (patch.assignToSelf) body.assignToSelf = true;
  const live = await apiRequest<BackendTicket>(`/admin/support-tickets/${id}`, {
    method: "PATCH",
    body,
  });
  return mapBackendTicket(live);
}

export async function listLivePromotions(): Promise<PromoCode[]> {
  if (!isLive()) return [];
  const live = await apiRequest<{ items: BackendPromotion[] }>("/admin/promotions?limit=100&page=1");
  return (live.items ?? []).map(mapBackendPromotion);
}

export async function setPromotionActive(id: string, isActive: boolean): Promise<PromoCode> {
  if (!isLive()) throw new Error("Live backend required");
  const live = await apiRequest<BackendPromotion>(`/admin/promotions/${id}`, {
    method: "PATCH",
    body: { isActive },
  });
  return mapBackendPromotion(live);
}

export async function createLivePromotion(input: {
  code: string;
  discountType: "percent" | "flat";
  discountValue: number;
  maxUses?: number | null;
  startsAt: string;
  endsAt: string;
  description?: string;
}): Promise<PromoCode> {
  if (!isLive()) throw new Error("Live backend required");
  const live = await apiRequest<BackendPromotion>("/admin/promotions", {
    method: "POST",
    body: input,
  });
  return mapBackendPromotion(live);
}
