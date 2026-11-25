/**
 * SOS Emergency Ops admin API client.
 *
 * Live: GET/POST /admin/sos/*
 * Demo fallbacks below are clearly labelled DEMO DATA — never treat as live ops.
 */

import { env } from "@/config/env";
import { ApiError, apiRequest, getStoredAccessToken } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import type {
  DataMode,
  SosCompensation,
  SosCompensationApprovalStatus,
  SosDashboardKpis,
  SosIncidentDetail,
  SosIncidentListItem,
  SosLiveStatus,
  SosResponder,
  SosTriggeredByRole,
} from "@/types";

const delay = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

/** Live calls need backend URL, demo off, and a stored admin JWT. */
function isLiveSosApi(): boolean {
  return env.hasBackend && !env.demoMode && Boolean(getStoredAccessToken());
}

export function isSosLive(): boolean {
  return isLiveSosApi();
}

export function withMode<T>(data: T): T & { mode: DataMode; isDemo: boolean } {
  const mode = getDataMode();
  return { ...data, mode, isDemo: !isLiveSosApi() };
}

export function personName(
  person?: { firstName?: string | null; lastName?: string | null; name?: string | null } | null,
): string {
  if (!person) return "—";
  if ("name" in person && person.name) return person.name;
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim();
  return name || "—";
}

export function asNumber(value: number | string | null | undefined | unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export const SOS_STATUS_LABEL: Record<SosLiveStatus, string> = {
  OPEN: "Open",
  TRIGGERED: "Triggered",
  INCIDENT_CREATED: "Created",
  CONTACTS_NOTIFIED: "Contacts notified",
  ADMIN_ALERTED: "Admin alerted",
  RESPONDER_SEARCHING: "Searching responders",
  RESPONDER_OFFERED: "Offers out",
  RESPONDER_ACCEPTED: "Responder accepted",
  RESPONDER_EN_ROUTE: "En route",
  RESPONDER_ARRIVED: "Arrived",
  ASSISTANCE_ACTIVE: "Assistance active",
  EMERGENCY_HANDOVER: "Emergency handover",
  ACKNOWLEDGED: "Acknowledged",
  NO_LOCATION: "No location",
  NO_RESPONDER_AVAILABLE: "No responder",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
  FALSE_ALARM: "False alarm",
  FALSE_ALARM_REVIEW: "False alarm review",
  FAILED: "Failed",
};

export const SOS_SEVERITY_LABEL = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
} as const;

export const TERMINAL_SOS_STATUSES: SosLiveStatus[] = [
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
  "FALSE_ALARM",
  "FAILED",
];

function isoMinutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

// ─── DEMO DATA fixtures (UI verification only) ───────────────────────────────

const DEMO_KPIS: SosDashboardKpis = {
  activeSosIncidents: 3,
  customerOriginated: 2,
  pilotOriginated: 1,
  unassignedEmergencies: 1,
  respondersSearching: 1,
  respondersAccepted: 1,
  incidentsAwaitingArrival: 1,
  requiringAdminIntervention: 1,
  completedIncidents: 1,
  pendingCompensationApprovals: 1,
};

let demoIncidents: SosIncidentListItem[] = [
  {
    id: "demo-sos-101",
    incidentNumber: "SOSDEMO101",
    status: "TRIGGERED",
    incidentType: "CUSTOMER_SOS",
    severity: "CRITICAL",
    triggeredByRole: "CUSTOMER",
    rideId: "demo-ride-sos-1",
    customer: { id: "demo-cust-sos-1", name: "Ananya Sharma", phone: "+919800011101" },
    pilot: { id: "demo-pilot-sos-1", name: "Suresh Reddy", phone: "+919800022101" },
    triggerTime: isoMinutesAgo(8),
    lastLatitude: 17.4401,
    lastLongitude: 78.3489,
    lastLocationAt: isoMinutesAgo(2),
    locationStale: false,
    respondersContacted: 2,
    assignedResponder: null,
    adminAcknowledged: false,
    acknowledgedAt: null,
  },
  {
    id: "demo-sos-102",
    incidentNumber: "SOSDEMO102",
    status: "RESPONDER_EN_ROUTE",
    incidentType: "PILOT_SOS",
    severity: "HIGH",
    triggeredByRole: "PILOT",
    rideId: "demo-ride-sos-2",
    customer: { id: "demo-cust-sos-2", name: "Rohit Menon", phone: "+919800011102" },
    pilot: { id: "demo-pilot-sos-2", name: "Imran Sheikh", phone: "+919800022102" },
    triggerTime: isoMinutesAgo(25),
    lastLatitude: 17.4399,
    lastLongitude: 78.4983,
    lastLocationAt: isoMinutesAgo(1),
    locationStale: false,
    respondersContacted: 4,
    assignedResponder: {
      pilotId: "demo-responder-1",
      name: "Karthik Iyer",
      status: "EN_ROUTE",
    },
    adminAcknowledged: true,
    acknowledgedAt: isoMinutesAgo(20),
  },
  {
    id: "demo-sos-103",
    incidentNumber: "SOSDEMO103",
    status: "NO_RESPONDER_AVAILABLE",
    incidentType: "CUSTOMER_SOS",
    severity: "HIGH",
    triggeredByRole: "CUSTOMER",
    rideId: "demo-ride-sos-3",
    customer: { id: "demo-cust-sos-3", name: "Divya Rao", phone: "+919800011103" },
    pilot: { id: "demo-pilot-sos-3", name: "Priya Nair", phone: "+919800022103" },
    triggerTime: isoMinutesAgo(40),
    lastLatitude: 17.4483,
    lastLongitude: 78.3915,
    lastLocationAt: isoMinutesAgo(18),
    locationStale: true,
    respondersContacted: 6,
    assignedResponder: null,
    adminAcknowledged: true,
    acknowledgedAt: isoMinutesAgo(35),
  },
  {
    id: "demo-sos-104",
    incidentNumber: "SOSDEMO104",
    status: "RESOLVED",
    incidentType: "ASSISTANCE_ESCALATION",
    severity: "MEDIUM",
    triggeredByRole: "ADMIN",
    rideId: "demo-ride-sos-4",
    customer: { id: "demo-cust-sos-4", name: "Meera Shah", phone: "+919800011104" },
    pilot: { id: "demo-pilot-sos-4", name: "Vikram Singh", phone: "+919800022104" },
    triggerTime: isoMinutesAgo(180),
    lastLatitude: 17.4126,
    lastLongitude: 78.4482,
    lastLocationAt: isoMinutesAgo(160),
    locationStale: true,
    respondersContacted: 3,
    assignedResponder: {
      pilotId: "demo-responder-2",
      name: "Asha Begum",
      status: "COMPLETED",
    },
    adminAcknowledged: true,
    acknowledgedAt: isoMinutesAgo(175),
  },
];

const demoResponders: SosResponder[] = [
  {
    id: "demo-resp-prof-1",
    pilotId: "demo-responder-1",
    optedIn: true,
    optedInAt: isoMinutesAgo(60 * 24 * 14),
    optedOutAt: null,
    totalResponses: 12,
    verifiedCompletions: 9,
    reliabilityScore: 86.5,
    createdAt: isoMinutesAgo(60 * 24 * 30),
    updatedAt: isoMinutesAgo(10),
    pilot: {
      id: "demo-responder-1",
      firstName: "Karthik",
      lastName: "Iyer",
      status: "APPROVED",
      availability: "ONLINE",
      location: {
        latitude: 17.442,
        longitude: 78.39,
        updatedAt: isoMinutesAgo(3),
        label: "Near Hitech City",
      },
    },
  },
  {
    id: "demo-resp-prof-2",
    pilotId: "demo-responder-2",
    optedIn: true,
    optedInAt: isoMinutesAgo(60 * 24 * 40),
    optedOutAt: null,
    totalResponses: 21,
    verifiedCompletions: 18,
    reliabilityScore: 92,
    createdAt: isoMinutesAgo(60 * 24 * 60),
    updatedAt: isoMinutesAgo(5),
    pilot: {
      id: "demo-responder-2",
      firstName: "Asha",
      lastName: "Begum",
      status: "APPROVED",
      availability: "BUSY",
      location: {
        latitude: 17.43,
        longitude: 78.41,
        updatedAt: isoMinutesAgo(8),
        label: "Jubilee Hills",
      },
    },
  },
  {
    id: "demo-resp-prof-3",
    pilotId: "demo-responder-3",
    optedIn: true,
    optedInAt: isoMinutesAgo(60 * 24 * 7),
    optedOutAt: null,
    totalResponses: 3,
    verifiedCompletions: 2,
    reliabilityScore: 71,
    createdAt: isoMinutesAgo(60 * 24 * 10),
    updatedAt: isoMinutesAgo(20),
    pilot: {
      id: "demo-responder-3",
      firstName: "Ravi",
      lastName: "Kumar",
      status: "APPROVED",
      availability: "OFFLINE",
      location: null,
    },
  },
];

let demoCompensation: SosCompensation[] = [
  {
    id: "demo-comp-1",
    incidentId: "demo-sos-104",
    responderPilotId: "demo-responder-2",
    baseReward: 150,
    additionalReward: 50,
    totalReward: 200,
    currency: "INR",
    approvalStatus: "PENDING_APPROVAL",
    payoutStatus: "PENDING",
    approvedBy: null,
    rejectedReason: null,
    transactionReference: null,
    approvedAt: null,
    paidAt: null,
    createdAt: isoMinutesAgo(120),
    updatedAt: isoMinutesAgo(120),
    incident: { incidentNumber: "SOSDEMO104", status: "RESOLVED" },
    pilot: { id: "demo-responder-2", firstName: "Asha", lastName: "Begum" },
  },
  {
    id: "demo-comp-2",
    incidentId: "demo-sos-old",
    responderPilotId: "demo-responder-1",
    baseReward: 150,
    additionalReward: 0,
    totalReward: 150,
    currency: "INR",
    approvalStatus: "APPROVED",
    payoutStatus: "PAID",
    approvedBy: "demo-admin",
    rejectedReason: null,
    transactionReference: "PAY-DEMO-991",
    approvedAt: isoMinutesAgo(60 * 24),
    paidAt: isoMinutesAgo(60 * 20),
    createdAt: isoMinutesAgo(60 * 30),
    updatedAt: isoMinutesAgo(60 * 20),
    incident: { incidentNumber: "SOSDEMO099", status: "CLOSED" },
    pilot: { id: "demo-responder-1", firstName: "Karthik", lastName: "Iyer" },
  },
];

function buildDemoDetail(id: string): SosIncidentDetail | null {
  const row = demoIncidents.find((i) => i.id === id);
  if (!row) return null;
  const triggerAt = row.triggerTime;
  return {
    id: row.id,
    incidentNumber: row.incidentNumber,
    status: row.status,
    incidentType: row.incidentType,
    severity: row.severity,
    triggeredByRole: row.triggeredByRole,
    rideId: row.rideId,
    customerId: row.customer?.id ?? null,
    pilotId: row.pilot?.id ?? null,
    triggerLatitude: row.lastLatitude,
    triggerLongitude: row.lastLongitude,
    triggerAccuracy: 18,
    triggerLocationAt: triggerAt,
    lastLatitude: row.lastLatitude,
    lastLongitude: row.lastLongitude,
    lastLocationAccuracy: 22,
    lastLocationAt: row.lastLocationAt,
    locationStale: row.locationStale,
    contactsNotifiedAt: isoMinutesAgo(7),
    adminAlertedAt: isoMinutesAgo(7),
    acknowledgedAt: row.acknowledgedAt,
    resolvedAt: row.status === "RESOLVED" || row.status === "CLOSED" ? isoMinutesAgo(150) : null,
    closedAt: row.status === "CLOSED" ? isoMinutesAgo(140) : null,
    resolutionReason: row.status === "RESOLVED" ? "Assistance completed" : null,
    createdAt: triggerAt,
    updatedAt: row.lastLocationAt ?? triggerAt,
    locationShareUrl: null,
    assignment: row.assignedResponder
      ? {
          id: `demo-assign-${row.id}`,
          pilotId: row.assignedResponder.pilotId,
          status: row.assignedResponder.status,
          acceptedAt: isoMinutesAgo(18),
          enRouteAt: row.assignedResponder.status === "EN_ROUTE" ? isoMinutesAgo(15) : null,
          arrivedAt: null,
        }
      : null,
    events: [
      {
        id: `${row.id}-ev-1`,
        eventType: "SOS_TRIGGERED",
        actorRole: row.triggeredByRole,
        createdAt: triggerAt,
        metadata: null,
      },
      {
        id: `${row.id}-ev-2`,
        eventType: "ADMIN_ALERTED",
        actorRole: "SYSTEM",
        createdAt: isoMinutesAgo(7),
        metadata: null,
      },
      ...(row.adminAcknowledged
        ? [
            {
              id: `${row.id}-ev-3`,
              eventType: "ADMIN_ACKNOWLEDGED",
              actorRole: "ADMIN",
              createdAt: row.acknowledgedAt ?? isoMinutesAgo(6),
              metadata: null,
            },
          ]
        : []),
      ...(row.assignedResponder
        ? [
            {
              id: `${row.id}-ev-4`,
              eventType: "RESPONDER_ACCEPTED",
              actorRole: "PILOT",
              createdAt: isoMinutesAgo(18),
              metadata: { pilotId: row.assignedResponder.pilotId },
            },
          ]
        : []),
    ],
    customer: row.customer,
    pilot: row.pilot,
    notifications: [
      {
        id: `${row.id}-n1`,
        incidentId: row.id,
        recipientUserId: null,
        channel: "SMS",
        notificationType: "CONTACT_ALERT",
        deliveryStatus: "DELIVERED",
        providerReference: "demo-sms-1",
        attemptedAt: isoMinutesAgo(7),
        deliveredAt: isoMinutesAgo(7),
        failureReason: null,
        createdAt: isoMinutesAgo(7),
      },
      {
        id: `${row.id}-n2`,
        incidentId: row.id,
        recipientUserId: "demo-admin",
        channel: "PUSH",
        notificationType: "ADMIN_ALERT",
        deliveryStatus: "DELIVERED",
        providerReference: null,
        attemptedAt: isoMinutesAgo(7),
        deliveredAt: isoMinutesAgo(7),
        failureReason: null,
        createdAt: isoMinutesAgo(7),
      },
    ],
    operatorActions: row.adminAcknowledged
      ? [
          {
            id: `${row.id}-oa-1`,
            incidentId: row.id,
            adminUserId: "demo-admin",
            actionType: "ACKNOWLEDGE",
            notes: "Operator acknowledged",
            metadata: null,
            createdAt: row.acknowledgedAt ?? isoMinutesAgo(6),
          },
        ]
      : [],
    offers: [
      {
        id: `${row.id}-offer-1`,
        incidentId: row.id,
        pilotId: "demo-responder-1",
        distanceMeters: 850,
        estimatedEtaSeconds: 240,
        score: 0.82,
        offerStatus: row.assignedResponder?.pilotId === "demo-responder-1" ? "ACCEPTED" : "EXPIRED",
        offeredAt: isoMinutesAgo(22),
        expiresAt: isoMinutesAgo(17),
        respondedAt:
          row.assignedResponder?.pilotId === "demo-responder-1" ? isoMinutesAgo(18) : null,
        rejectionReason: null,
        batchIndex: 0,
        pilot: { id: "demo-responder-1", firstName: "Karthik", lastName: "Iyer" },
      },
      {
        id: `${row.id}-offer-2`,
        incidentId: row.id,
        pilotId: "demo-responder-2",
        distanceMeters: 1200,
        estimatedEtaSeconds: 360,
        score: 0.74,
        offerStatus: row.assignedResponder?.pilotId === "demo-responder-2" ? "ACCEPTED" : "REJECTED",
        offeredAt: isoMinutesAgo(22),
        expiresAt: isoMinutesAgo(17),
        respondedAt: isoMinutesAgo(19),
        rejectionReason:
          row.assignedResponder?.pilotId === "demo-responder-2" ? null : "Busy on trip",
        batchIndex: 0,
        pilot: { id: "demo-responder-2", firstName: "Asha", lastName: "Begum" },
      },
    ],
    compensation: demoCompensation.find((c) => c.incidentId === row.id) ?? null,
    locationHistory:
      row.lastLatitude && row.lastLongitude
        ? [
            {
              latitude: row.lastLatitude,
              longitude: row.lastLongitude,
              accuracy: 22,
              recordedAt: row.lastLocationAt ?? triggerAt,
              source: "APP",
            },
            {
              latitude: row.lastLatitude - 0.002,
              longitude: row.lastLongitude + 0.001,
              accuracy: 30,
              recordedAt: triggerAt,
              source: "TRIGGER",
            },
          ]
        : [],
  };
}

function demoDashboard(): SosDashboardKpis {
  const active = demoIncidents.filter((i) => !TERMINAL_SOS_STATUSES.includes(i.status)).length;
  return {
    ...DEMO_KPIS,
    activeSosIncidents: active,
    customerOriginated: demoIncidents.filter(
      (i) => i.triggeredByRole === "CUSTOMER" && !TERMINAL_SOS_STATUSES.includes(i.status),
    ).length,
    pilotOriginated: demoIncidents.filter(
      (i) => i.triggeredByRole === "PILOT" && !TERMINAL_SOS_STATUSES.includes(i.status),
    ).length,
    unassignedEmergencies: demoIncidents.filter(
      (i) => !i.assignedResponder && !TERMINAL_SOS_STATUSES.includes(i.status),
    ).length,
    pendingCompensationApprovals: demoCompensation.filter(
      (c) => c.approvalStatus === "PENDING_APPROVAL",
    ).length,
  };
}

// ─── Live / demo API ─────────────────────────────────────────────────────────

export async function getSosDashboard(): Promise<
  SosDashboardKpis & { mode: DataMode; isDemo: boolean }
> {
  if (isLiveSosApi()) {
    const kpis = await apiRequest<SosDashboardKpis>("/admin/sos/dashboard");
    return withMode(kpis);
  }
  await delay();
  return withMode(demoDashboard());
}

/** Active SOS count for sidebar / topbar badges (avoids circular import with data.ts). */
export async function getLiveOpenSosCount(): Promise<number> {
  if (isLiveSosApi()) {
    const kpis = await apiRequest<SosDashboardKpis>("/admin/sos/dashboard");
    return kpis.activeSosIncidents;
  }
  await delay(80);
  return demoIncidents.filter((i) => !TERMINAL_SOS_STATUSES.includes(i.status)).length;
}

/** Preferred badge helper — same as getLiveOpenSosCount. */
export const getOpenSosCount = getLiveOpenSosCount;

export async function listSosIncidents(filters?: {
  status?: SosLiveStatus | string;
  triggeredByRole?: SosTriggeredByRole | string;
  unassigned?: boolean;
  limit?: number;
  offset?: number;
}): Promise<{
  total: number;
  items: SosIncidentListItem[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.triggeredByRole) qs.set("triggeredByRole", filters.triggeredByRole);
    if (filters?.unassigned) qs.set("unassigned", "true");
    if (filters?.limit) qs.set("limit", String(filters.limit));
    if (filters?.offset) qs.set("offset", String(filters.offset));
    const q = qs.toString();
    const data = await apiRequest<{ total: number; items: SosIncidentListItem[] }>(
      `/admin/sos/incidents${q ? `?${q}` : ""}`,
    );
    return withMode(data);
  }
  await delay();
  let items = [...demoIncidents];
  if (filters?.status) items = items.filter((i) => i.status === filters.status);
  if (filters?.triggeredByRole) {
    items = items.filter((i) => i.triggeredByRole === filters.triggeredByRole);
  }
  if (filters?.unassigned) {
    items = items.filter(
      (i) => !i.assignedResponder && !TERMINAL_SOS_STATUSES.includes(i.status),
    );
  }
  const offset = filters?.offset ?? 0;
  const limit = filters?.limit ?? 50;
  const total = items.length;
  return withMode({ total, items: items.slice(offset, offset + limit) });
}

export async function getSosIncident(incidentId: string): Promise<SosIncidentDetail | null> {
  if (isLiveSosApi()) {
    try {
      return await apiRequest<SosIncidentDetail>(`/admin/sos/incidents/${incidentId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }
  await delay();
  return buildDemoDetail(incidentId);
}

export async function acknowledgeSosIncident(
  incidentId: string,
  notes?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/acknowledge`, {
      method: "POST",
      body: notes ? { notes } : {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.adminAcknowledged = true;
  row.acknowledgedAt = new Date().toISOString();
  if (
    row.status === "TRIGGERED" ||
    row.status === "ADMIN_ALERTED" ||
    row.status === "CONTACTS_NOTIFIED" ||
    row.status === "OPEN"
  ) {
    row.status = "ACKNOWLEDGED";
  }
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

/** Alias used by thinner call sites. */
export const acknowledgeSos = acknowledgeSosIncident;

export async function addSosNote(incidentId: string, notes: string): Promise<{ ok: true }> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/notes`, {
      method: "POST",
      body: { notes },
    });
  }
  await delay();
  if (!demoIncidents.some((i) => i.id === incidentId)) {
    throw new ApiError("DEMO: incident not found", 404);
  }
  void notes;
  return { ok: true };
}

export async function escalateSosIncident(
  incidentId: string,
  input?: { notes?: string; externalReference?: string },
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/escalate`, {
      method: "POST",
      body: input ?? {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.status = "EMERGENCY_HANDOVER";
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

export const escalateSos = escalateSosIncident;

export async function resolveSosIncident(
  incidentId: string,
  input?: { reason?: string; close?: boolean },
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/resolve`, {
      method: "POST",
      body: input ?? {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.status = input?.close ? "CLOSED" : "RESOLVED";
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

export const resolveSos = resolveSosIncident;

export async function assignSosResponder(
  incidentId: string,
  pilotId: string,
  notes?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/assign-responder`, {
      method: "POST",
      body: { pilotId, notes },
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  const responder = demoResponders.find((r) => r.pilotId === pilotId);
  if (!row || !responder) throw new ApiError("DEMO: incident or responder not found", 404);
  row.assignedResponder = {
    pilotId,
    name: personName(responder.pilot),
    status: "ASSIGNED",
  };
  row.status = "RESPONDER_ACCEPTED";
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

export async function reassignSosResponder(
  incidentId: string,
  pilotId: string,
  notes?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/reassign-responder`, {
      method: "POST",
      body: { pilotId, notes },
    });
  }
  return assignSosResponder(incidentId, pilotId, notes);
}

export async function verifySosAssistance(incidentId: string): Promise<SosCompensation> {
  if (isLiveSosApi()) {
    return apiRequest<SosCompensation>(`/admin/sos/incidents/${incidentId}/verify-assistance`, {
      method: "POST",
      body: {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row?.assignedResponder) throw new ApiError("DEMO: no assignment to verify", 400);
  const existing = demoCompensation.find((c) => c.incidentId === incidentId);
  if (existing) return existing;
  const created: SosCompensation = {
    id: `demo-comp-${Date.now()}`,
    incidentId,
    responderPilotId: row.assignedResponder.pilotId,
    baseReward: 150,
    additionalReward: 0,
    totalReward: 150,
    currency: "INR",
    approvalStatus: "PENDING_APPROVAL",
    payoutStatus: "PENDING",
    approvedBy: null,
    rejectedReason: null,
    transactionReference: null,
    approvedAt: null,
    paidAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    incident: { incidentNumber: row.incidentNumber, status: row.status },
    pilot: {
      id: row.assignedResponder.pilotId,
      firstName: row.assignedResponder.name.split(" ")[0] ?? null,
      lastName: row.assignedResponder.name.split(" ").slice(1).join(" ") || null,
    },
  };
  demoCompensation = [created, ...demoCompensation];
  return created;
}

export async function expandSosSearch(incidentId: string): Promise<{ ok: true }> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/expand-search`, {
      method: "POST",
      body: {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.respondersContacted += 2;
  if (row.status === "NO_RESPONDER_AVAILABLE") row.status = "RESPONDER_SEARCHING";
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

export async function listSosResponders(): Promise<{
  responders: SosResponder[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const responders = await apiRequest<SosResponder[]>("/admin/sos/responders");
    return withMode({ responders });
  }
  await delay();
  return withMode({ responders: demoResponders.map((r) => ({ ...r })) });
}

export async function listSosCompensation(filters?: {
  approvalStatus?: SosCompensationApprovalStatus | string;
}): Promise<{
  items: SosCompensation[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.approvalStatus) qs.set("approvalStatus", String(filters.approvalStatus));
    const q = qs.toString();
    const items = await apiRequest<SosCompensation[]>(
      `/admin/sos/compensation${q ? `?${q}` : ""}`,
    );
    return withMode({ items });
  }
  await delay();
  let items = [...demoCompensation];
  if (filters?.approvalStatus) {
    items = items.filter((c) => c.approvalStatus === filters.approvalStatus);
  }
  return withMode({ items });
}

export async function approveSosCompensation(compensationId: string): Promise<SosCompensation> {
  if (isLiveSosApi()) {
    return apiRequest<SosCompensation>(`/admin/sos/compensation/${compensationId}/approve`, {
      method: "POST",
      body: {},
    });
  }
  await delay();
  const row = demoCompensation.find((c) => c.id === compensationId);
  if (!row) throw new ApiError("DEMO: compensation not found", 404);
  row.approvalStatus = "APPROVED";
  row.payoutStatus = "PAID";
  row.approvedAt = new Date().toISOString();
  row.paidAt = new Date().toISOString();
  demoCompensation = [...demoCompensation];
  return { ...row };
}

export async function rejectSosCompensation(
  compensationId: string,
  reason?: string,
): Promise<SosCompensation> {
  if (isLiveSosApi()) {
    return apiRequest<SosCompensation>(`/admin/sos/compensation/${compensationId}/reject`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }
  await delay();
  const row = demoCompensation.find((c) => c.id === compensationId);
  if (!row) throw new ApiError("DEMO: compensation not found", 404);
  row.approvalStatus = "REJECTED";
  row.rejectedReason = reason ?? null;
  demoCompensation = [...demoCompensation];
  return { ...row };
}

/** Non-SOS safety incident reports filed from Customer / Pilot apps. */
export type SafetyIncidentReportRow = {
  id: string;
  reportNumber?: string;
  referenceId?: string;
  category: string;
  description: string;
  tripId?: string | null;
  rideId?: string | null;
  status: string;
  preferredContactMethod?: string;
  createdAt: string;
  occurredAt?: string | null;
};

export async function listSafetyIncidentReports(filters?: {
  status?: string;
}): Promise<{ items: SafetyIncidentReportRow[]; mode: DataMode; isDemo: boolean }> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set("status", filters.status.toUpperCase());
    const q = qs.toString();
    const items = await apiRequest<SafetyIncidentReportRow[]>(
      `/admin/sos/reports${q ? `?${q}` : ""}`,
    );
    return withMode({ items: items ?? [] });
  }
  await delay();
  return withMode({
    items: [
      {
        id: "demo-report-1",
        reportNumber: "RPTDEMO0001",
        referenceId: "RPTDEMO0001",
        category: "threat",
        description: "DEMO DATA — sample threat report. Not a live intake.",
        status: "submitted",
        preferredContactMethod: "phone",
        createdAt: new Date().toISOString(),
      },
    ],
  });
}

export async function updateSafetyIncidentReportStatus(
  reportId: string,
  status: string,
  adminNotes?: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/status`, {
      method: "POST",
      body: { status: status.toUpperCase(), adminNotes },
    });
  }
  await delay();
  return {
    id: reportId,
    reportNumber: "RPTDEMO0001",
    category: "threat",
    description: "DEMO DATA",
    status: status.toLowerCase(),
    createdAt: new Date().toISOString(),
  };
}
