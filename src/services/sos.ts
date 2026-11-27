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
  SosAnalytics,
  SosCompensation,
  SosCompensationApprovalStatus,
  SosDashboardKpis,
  SosIncidentDetail,
  SosIncidentListItem,
  SosLiveSeverity,
  SosLiveStatus,
  SosEligibleRespondersResult,
  SosResponder,
  SosResponderHistory,
  SosResponderMetrics,
  SosResponderOpsStatus,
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
  criticalIncidents: 2,
  customerOriginated: 2,
  pilotOriginated: 1,
  unassignedEmergencies: 1,
  respondersSearching: 1,
  respondersAccepted: 1,
  respondersEnRoute: 1,
  incidentsAwaitingArrival: 1,
  awaitingResponse: 1,
  requiringAdminIntervention: 1,
  completedIncidents: 1,
  resolvedToday: 1,
  pendingCompensationApprovals: 1,
  averageResponseTimeSeconds: 420,
  averageResolutionTimeSeconds: 2_400,
  averageResponseTimeLabel: "7m 0s",
  averageResolutionTimeLabel: "40m 0s",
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
    adminDisabled: false,
    pausedByPilot: false,
    totalResponses: 12,
    verifiedCompletions: 9,
    reliabilityScore: 86.5,
    createdAt: isoMinutesAgo(60 * 24 * 30),
    updatedAt: isoMinutesAgo(10),
    opsStatus: "AVAILABLE",
    assignable: true,
    unavailableReason: null,
    locationFresh: true,
    online: true,
    pilot: {
      id: "demo-responder-1",
      firstName: "Karthik",
      lastName: "Iyer",
      name: "Karthik Iyer",
      status: "ACTIVE",
      availability: "ONLINE",
      city: "Hyderabad",
      phoneMasked: "+91******2101",
      verificationStatus: "APPROVED",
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
    adminDisabled: false,
    pausedByPilot: false,
    totalResponses: 21,
    verifiedCompletions: 18,
    reliabilityScore: 92,
    createdAt: isoMinutesAgo(60 * 24 * 60),
    updatedAt: isoMinutesAgo(5),
    opsStatus: "BUSY",
    assignable: false,
    unavailableReason: "Pilot has a conflicting active ride",
    locationFresh: true,
    online: true,
    activeRide: { id: "demo-ride-busy", status: "IN_PROGRESS" },
    pilot: {
      id: "demo-responder-2",
      firstName: "Asha",
      lastName: "Begum",
      name: "Asha Begum",
      status: "ACTIVE",
      availability: "BUSY",
      city: "Hyderabad",
      phoneMasked: "+91******2102",
      verificationStatus: "APPROVED",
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
    adminDisabled: false,
    pausedByPilot: false,
    totalResponses: 3,
    verifiedCompletions: 2,
    reliabilityScore: 71,
    createdAt: isoMinutesAgo(60 * 24 * 10),
    updatedAt: isoMinutesAgo(20),
    opsStatus: "OFFLINE",
    assignable: false,
    unavailableReason: "Pilot is offline",
    locationFresh: false,
    online: false,
    pilot: {
      id: "demo-responder-3",
      firstName: "Ravi",
      lastName: "Kumar",
      name: "Ravi Kumar",
      status: "ACTIVE",
      availability: "OFFLINE",
      city: "Hyderabad",
      phoneMasked: "+91******2103",
      verificationStatus: "APPROVED",
      location: null,
    },
  },
  {
    id: "demo-resp-prof-4",
    pilotId: "demo-responder-4",
    optedIn: true,
    optedInAt: isoMinutesAgo(60 * 24 * 20),
    optedOutAt: null,
    adminDisabled: false,
    pausedByPilot: false,
    totalResponses: 5,
    verifiedCompletions: 4,
    reliabilityScore: 80,
    createdAt: isoMinutesAgo(60 * 24 * 25),
    updatedAt: isoMinutesAgo(2),
    opsStatus: "RESPONDING",
    assignable: false,
    unavailableReason: "Already assigned to an active SOS incident",
    locationFresh: true,
    online: true,
    sosResponse: {
      assignmentId: "demo-assign-resp",
      incidentId: "demo-sos-102",
      incidentNumber: "SOSDEMO102",
      status: "EN_ROUTE",
    },
    pilot: {
      id: "demo-responder-4",
      firstName: "Neha",
      lastName: "Patel",
      name: "Neha Patel",
      status: "ACTIVE",
      availability: "ONLINE",
      city: "Hyderabad",
      phoneMasked: "+91******2104",
      verificationStatus: "APPROVED",
      location: {
        latitude: 17.445,
        longitude: 78.39,
        updatedAt: isoMinutesAgo(1),
        label: "Madhapur",
      },
    },
  },
  {
    id: "demo-resp-prof-5",
    pilotId: "demo-responder-5",
    optedIn: true,
    optedInAt: isoMinutesAgo(60 * 24 * 3),
    optedOutAt: null,
    adminDisabled: false,
    pausedByPilot: false,
    totalResponses: 0,
    verifiedCompletions: 0,
    reliabilityScore: 50,
    createdAt: isoMinutesAgo(60 * 24 * 3),
    updatedAt: isoMinutesAgo(40),
    opsStatus: "LOCATION_STALE",
    assignable: false,
    unavailableReason: "GPS location is stale",
    locationFresh: false,
    online: true,
    pilot: {
      id: "demo-responder-5",
      firstName: "Vikram",
      lastName: "Das",
      name: "Vikram Das",
      status: "ACTIVE",
      availability: "ONLINE",
      city: "Hyderabad",
      phoneMasked: "+91******2105",
      verificationStatus: "APPROVED",
      location: {
        latitude: 17.41,
        longitude: 78.45,
        updatedAt: isoMinutesAgo(25),
        label: "Banjara Hills",
      },
    },
  },
];

const DEMO_RESPONDER_METRICS: SosResponderMetrics = {
  totalOptedIn: 5,
  availableNow: 1,
  responding: 1,
  busy: 1,
  offline: 1,
  staleLocation: 1,
  ineligible: 0,
  paused: 0,
  staleLocationThresholdSeconds: 90,
  generatedAt: new Date().toISOString(),
};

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

export type SosIncidentListFilters = {
  status?: SosLiveStatus | string;
  statuses?: SosLiveStatus[] | string;
  severity?: SosLiveSeverity | string;
  triggeredByRole?: SosTriggeredByRole | string;
  unassigned?: boolean;
  needsIntervention?: boolean;
  activeOnly?: boolean;
  q?: string;
  rideId?: string;
  incidentId?: string;
  city?: string;
  cityId?: string;
  assignedResponderPilotId?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: "createdAt_desc" | "createdAt_asc" | "severity_desc" | "age_desc";
  limit?: number;
  offset?: number;
};

export async function listSosIncidents(filters?: SosIncidentListFilters): Promise<{
  total: number;
  items: SosIncidentListItem[];
  limit?: number;
  offset?: number;
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.statuses) {
      qs.set(
        "statuses",
        Array.isArray(filters.statuses) ? filters.statuses.join(",") : filters.statuses,
      );
    }
    if (filters?.severity) qs.set("severity", filters.severity);
    if (filters?.triggeredByRole) qs.set("triggeredByRole", filters.triggeredByRole);
    if (filters?.unassigned) qs.set("unassigned", "true");
    if (filters?.needsIntervention) qs.set("needsIntervention", "true");
    if (filters?.activeOnly) qs.set("activeOnly", "true");
    if (filters?.q) qs.set("q", filters.q);
    if (filters?.rideId) qs.set("rideId", filters.rideId);
    if (filters?.incidentId) qs.set("incidentId", filters.incidentId);
    if (filters?.city) qs.set("city", filters.city);
    if (filters?.cityId) qs.set("cityId", filters.cityId);
    if (filters?.assignedResponderPilotId) {
      qs.set("assignedResponderPilotId", filters.assignedResponderPilotId);
    }
    if (filters?.dateFrom) qs.set("dateFrom", filters.dateFrom);
    if (filters?.dateTo) qs.set("dateTo", filters.dateTo);
    if (filters?.sort) qs.set("sort", filters.sort);
    if (filters?.limit) qs.set("limit", String(filters.limit));
    if (filters?.offset != null) qs.set("offset", String(filters.offset));
    const q = qs.toString();
    const data = await apiRequest<{
      total: number;
      items: SosIncidentListItem[];
      limit?: number;
      offset?: number;
    }>(`/admin/sos/incidents${q ? `?${q}` : ""}`);
    return withMode(data);
  }
  await delay();
  let items = [...demoIncidents];
  if (filters?.status) items = items.filter((i) => i.status === filters.status);
  if (filters?.severity) items = items.filter((i) => i.severity === filters.severity);
  if (filters?.triggeredByRole) {
    items = items.filter((i) => i.triggeredByRole === filters.triggeredByRole);
  }
  if (filters?.unassigned) {
    items = items.filter(
      (i) => !i.assignedResponder && !TERMINAL_SOS_STATUSES.includes(i.status),
    );
  }
  if (filters?.needsIntervention) {
    items = items.filter((i) =>
      ["NO_RESPONDER_AVAILABLE", "NO_LOCATION", "FALSE_ALARM_REVIEW", "EMERGENCY_HANDOVER"].includes(
        i.status,
      ),
    );
  }
  if (filters?.activeOnly) {
    items = items.filter((i) => !TERMINAL_SOS_STATUSES.includes(i.status));
  }
  if (filters?.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.incidentNumber.toLowerCase().includes(q) ||
        i.id.toLowerCase().includes(q) ||
        i.rideId?.toLowerCase().includes(q) ||
        i.customer?.name?.toLowerCase().includes(q) ||
        i.pilot?.name?.toLowerCase().includes(q) ||
        i.assignedResponder?.name?.toLowerCase().includes(q),
    );
  }
  const offset = filters?.offset ?? 0;
  const limit = filters?.limit ?? 25;
  const total = items.length;
  return withMode({ total, limit, offset, items: items.slice(offset, offset + limit) });
}

export async function getSosAnalytics(filters?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<SosAnalytics & { mode: DataMode; isDemo: boolean }> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.dateFrom) qs.set("dateFrom", filters.dateFrom);
    if (filters?.dateTo) qs.set("dateTo", filters.dateTo);
    const q = qs.toString();
    const data = await apiRequest<SosAnalytics>(`/admin/sos/analytics${q ? `?${q}` : ""}`);
    return withMode(data);
  }
  await delay();
  return withMode({
    range: {
      from: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      to: new Date().toISOString(),
    },
    totalIncidents: demoIncidents.length,
    customerOriginated: demoIncidents.filter((i) => i.triggeredByRole === "CUSTOMER").length,
    pilotOriginated: demoIncidents.filter((i) => i.triggeredByRole === "PILOT").length,
    bySeverity: { CRITICAL: 2, HIGH: 1, MEDIUM: 1, LOW: 0 },
    byStatus: { TRIGGERED: 1, RESPONDER_EN_ROUTE: 1, NO_RESPONDER_AVAILABLE: 1, RESOLVED: 1 },
    byCity: [{ city: "Hyderabad", count: demoIncidents.length }],
    byDay: [{ day: new Date().toISOString(), count: demoIncidents.length }],
    escalationRate: 0.25,
    interventionRate: 0.25,
    noResponderRate: 0.25,
    responderAcceptanceRate: 0.5,
    offerStats: { accepted: 2, rejected: 1, expired: 1, total: 4 },
    averageResponseTimeSeconds: 420,
    averageArrivalTimeSeconds: 900,
    averageResolutionTimeSeconds: 2400,
    averageResponseTimeLabel: "7m 0s",
    averageArrivalTimeLabel: "15m 0s",
    averageResolutionTimeLabel: "40m 0s",
  });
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

export async function reopenSosIncident(
  incidentId: string,
  reason?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/reopen`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.status = "ACKNOWLEDGED";
  row.adminAcknowledged = true;
  row.acknowledgedAt = new Date().toISOString();
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

export async function markSosFalseAlarm(
  incidentId: string,
  reason?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/false-alarm`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.status = "FALSE_ALARM";
  demoIncidents = [...demoIncidents];
  return { ok: true };
}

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

export type SosResponderListFilters = {
  status?: SosResponderOpsStatus | "ALL";
  city?: string;
  accountStatus?: string;
  q?: string;
  sort?:
    | "recently_active"
    | "gps_freshness"
    | "availability"
    | "response_count"
    | "response_rate";
  includeOptedOut?: boolean;
  limit?: number;
  offset?: number;
  relativeToLat?: number;
  relativeToLng?: number;
  paged?: boolean;
};

export async function listSosResponders(filters?: SosResponderListFilters): Promise<{
  responders: SosResponder[];
  total: number;
  limit?: number;
  offset?: number;
  staleLocationThresholdSeconds?: number;
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    const usePaged =
      filters?.paged ||
      filters?.status != null ||
      filters?.city != null ||
      filters?.q != null ||
      filters?.sort != null ||
      filters?.limit != null ||
      filters?.offset != null;
    if (usePaged) qs.set("paged", "true");
    if (filters?.status && filters.status !== "ALL") qs.set("status", filters.status);
    else if (usePaged) qs.set("status", "ALL");
    if (filters?.city) qs.set("city", filters.city);
    if (filters?.accountStatus) qs.set("accountStatus", filters.accountStatus);
    if (filters?.q) qs.set("q", filters.q);
    if (filters?.sort) qs.set("sort", filters.sort);
    if (filters?.includeOptedOut) qs.set("includeOptedOut", "true");
    if (filters?.limit) qs.set("limit", String(filters.limit));
    if (filters?.offset != null) qs.set("offset", String(filters.offset));
    if (filters?.relativeToLat != null) qs.set("relativeToLat", String(filters.relativeToLat));
    if (filters?.relativeToLng != null) qs.set("relativeToLng", String(filters.relativeToLng));
    const q = qs.toString();
    const data = await apiRequest<
      | SosResponder[]
      | {
          total: number;
          items: SosResponder[];
          limit?: number;
          offset?: number;
          staleLocationThresholdSeconds?: number;
        }
    >(`/admin/sos/responders${q ? `?${q}` : ""}`);
    if (Array.isArray(data)) {
      return withMode({ responders: data, total: data.length });
    }
    return withMode({
      responders: data.items,
      total: data.total,
      limit: data.limit,
      offset: data.offset,
      staleLocationThresholdSeconds: data.staleLocationThresholdSeconds,
    });
  }
  await delay();
  let items = demoResponders.map((r) => ({ ...r }));
  if (filters?.status && filters.status !== "ALL") {
    items = items.filter((r) => r.opsStatus === filters.status);
  }
  if (filters?.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    items = items.filter(
      (r) =>
        personName(r.pilot).toLowerCase().includes(q) ||
        r.pilotId.toLowerCase().includes(q) ||
        (r.pilot.phoneMasked ?? "").includes(q),
    );
  }
  if (filters?.city) {
    items = items.filter(
      (r) => (r.pilot.city ?? "").toLowerCase() === filters.city!.toLowerCase(),
    );
  }
  const offset = filters?.offset ?? 0;
  const limit = filters?.limit ?? 50;
  return withMode({
    responders: items.slice(offset, offset + limit),
    total: items.length,
    limit,
    offset,
    staleLocationThresholdSeconds: 90,
  });
}

export async function getSosResponderMetrics(): Promise<
  SosResponderMetrics & { mode: DataMode; isDemo: boolean }
> {
  if (isLiveSosApi()) {
    const data = await apiRequest<SosResponderMetrics>("/admin/sos/responders/metrics");
    return withMode(data);
  }
  await delay();
  return withMode({ ...DEMO_RESPONDER_METRICS, generatedAt: new Date().toISOString() });
}

export async function getSosResponder(pilotId: string): Promise<SosResponder | null> {
  if (isLiveSosApi()) {
    try {
      return await apiRequest<SosResponder>(`/admin/sos/responders/${pilotId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }
  await delay();
  return demoResponders.find((r) => r.pilotId === pilotId) ?? null;
}

export async function getSosResponderHistory(pilotId: string): Promise<SosResponderHistory> {
  if (isLiveSosApi()) {
    return apiRequest<SosResponderHistory>(`/admin/sos/responders/${pilotId}/history`);
  }
  await delay();
  const row = demoResponders.find((r) => r.pilotId === pilotId);
  if (!row || row.totalResponses === 0) {
    return { hasHistory: false, summary: null, offers: [], assignments: [] };
  }
  return {
    hasHistory: true,
    summary: {
      totalAssignments: row.totalResponses,
      accepted: row.verifiedCompletions,
      rejected: Math.max(0, row.totalResponses - row.verifiedCompletions - 1),
      timedOut: 1,
      completed: row.verifiedCompletions,
      cancelled: 0,
      acceptanceRate: row.verifiedCompletions / Math.max(1, row.totalResponses),
      completionRate: 1,
      timeoutRate: 1 / Math.max(1, row.totalResponses),
      cancellationRate: 0,
      averageAcceptanceTimeSeconds: 18,
      averageArrivalTimeSeconds: 420,
      averageDistanceMeters: 1100,
    },
    offers: [],
    assignments: [],
  };
}

export async function setSosResponderParticipation(
  pilotId: string,
  action: "enable" | "disable",
  reason?: string,
): Promise<SosResponder> {
  if (isLiveSosApi()) {
    return apiRequest<SosResponder>(`/admin/sos/responders/${pilotId}/participation`, {
      method: "PATCH",
      body: { action, reason },
    });
  }
  await delay();
  const row = demoResponders.find((r) => r.pilotId === pilotId);
  if (!row) throw new ApiError("DEMO: responder not found", 404);
  row.adminDisabled = action === "disable";
  row.adminDisableReason = action === "disable" ? reason ?? null : null;
  row.adminDisabledAt = action === "disable" ? new Date().toISOString() : null;
  row.opsStatus = action === "disable" ? "INELIGIBLE" : "AVAILABLE";
  row.assignable = action !== "disable";
  return { ...row };
}

export async function listEligibleSosResponders(
  incidentId: string,
  radiusMeters?: number,
): Promise<SosEligibleRespondersResult & { mode: DataMode; isDemo: boolean }> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (radiusMeters) qs.set("radiusMeters", String(radiusMeters));
    const q = qs.toString();
    const data = await apiRequest<SosEligibleRespondersResult>(
      `/admin/sos/incidents/${incidentId}/eligible-responders${q ? `?${q}` : ""}`,
    );
    return withMode(data);
  }
  await delay();
  const eligible = demoResponders.filter((r) => r.assignable);
  return withMode({
    incidentId,
    radiusMeters: radiusMeters ?? 5000,
    eligible,
    unavailableSummary: {
      optedIn: demoResponders.length,
      online: demoResponders.filter((r) => r.online).length,
      freshGps: demoResponders.filter((r) => r.locationFresh).length,
      busy: demoResponders.filter((r) => r.opsStatus === "BUSY").length,
      outsideRadius: 0,
      reason: eligible.length ? null : "No eligible responders currently available",
    },
  });
}

export async function cancelSosResponder(
  incidentId: string,
  reason?: string,
): Promise<unknown> {
  if (isLiveSosApi()) {
    return apiRequest(`/admin/sos/incidents/${incidentId}/cancel-responder`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }
  await delay();
  const row = demoIncidents.find((i) => i.id === incidentId);
  if (!row) throw new ApiError("DEMO: incident not found", 404);
  row.assignedResponder = null;
  row.status = "ACKNOWLEDGED";
  demoIncidents = [...demoIncidents];
  return { ok: true };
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
export type SafetyReportStatus =
  | "SUBMITTED"
  | "ACKNOWLEDGED"
  | "UNDER_REVIEW"
  | "UNDER_INVESTIGATION"
  | "NEEDS_INFO"
  | "ESCALATED"
  | "RESOLVED"
  | "CLOSED"
  | "REJECTED";

export type SafetyReportSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type SafetyIncidentReportRow = {
  id: string;
  reportNumber?: string;
  referenceId?: string;
  category: string;
  categoryRaw?: string;
  description: string;
  tripId?: string | null;
  rideId?: string | null;
  cityId?: string | null;
  cityName?: string | null;
  status: string;
  severity?: SafetyReportSeverity | string;
  reporterRole?: "CUSTOMER" | "PILOT" | string;
  reporterName?: string | null;
  subjectName?: string | null;
  customerId?: string | null;
  pilotId?: string | null;
  assignedToAdminId?: string | null;
  assignedToName?: string | null;
  preferredContactMethod?: string;
  evidenceUri?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  locationAttached?: boolean;
  adminNotes?: string | null;
  escalateReason?: string | null;
  resolutionCategory?: string | null;
  resolutionSummary?: string | null;
  actionTaken?: string | null;
  createdAt: string;
  updatedAt?: string;
  occurredAt?: string | null;
  acknowledgedAt?: string | null;
  investigationStartedAt?: string | null;
  escalatedAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
};

export type SafetyReportNote = {
  id: string;
  noteType: string;
  body: string;
  authorId: string;
  authorName?: string | null;
  createdAt: string;
};

export type SafetyReportTimelineEvent = {
  id: string;
  eventType: string;
  actorId?: string | null;
  actorRole?: string | null;
  actorName?: string | null;
  description?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
  createdAt: string;
};

export type SafetyReportRideContext = {
  id: string;
  rideNumber?: string;
  status: string;
  pickupAddress?: string | null;
  dropAddress?: string | null;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  requestedAt?: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
  customer?: { id: string; name?: string | null } | null;
  pilot?: { id: string; name?: string | null; city?: string | null } | null;
  vehicle?: {
    id: string;
    make?: string;
    model?: string;
    color?: string | null;
    plateNumber?: string;
  } | null;
  zone?: { id: string; name?: string; cityId?: string | null } | null;
} | null;

export type SafetyIncidentReportDetail = SafetyIncidentReportRow & {
  rideContext?: SafetyReportRideContext;
  notes?: SafetyReportNote[];
  timeline?: SafetyReportTimelineEvent[];
};

export type SafetyReportMetrics = {
  total: number;
  newUnreviewed: number;
  acknowledged?: number;
  underReview?: number;
  underInvestigation: number;
  awaitingInformation?: number;
  escalated: number;
  resolved: number;
  closed?: number;
  rejected?: number;
  criticalHigh: number;
  critical?: number;
  high?: number;
};

export type SafetyReportAssignee = {
  userId: string;
  name: string;
  role: string;
  department?: string | null;
  city?: string | null;
  status?: string;
  available?: boolean;
  activeInvestigations: number;
};

export type SafetyReportListFilters = {
  status?: string;
  severity?: string;
  category?: string;
  reporterRole?: string;
  assignedToAdminId?: string;
  cityId?: string;
  q?: string;
  rideRelated?: boolean;
  from?: string;
  to?: string;
  sort?: "newest" | "oldest" | "severity" | "updated" | "pending_longest";
  limit?: number;
  offset?: number;
};

export type SafetyReportAnalytics = {
  total: number;
  resolutionRate: number;
  escalationRate: number;
  byCategory: Array<{ category: string; count: number }>;
  bySeverity: Array<{ severity: string; count: number }>;
  byReporterRole: Array<{ reporterRole: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
};

const DEMO_REPORT: SafetyIncidentReportRow = {
  id: "demo-report-1",
  reportNumber: "RPTDEMO0001",
  referenceId: "RPTDEMO0001",
  category: "threat",
  description: "DEMO DATA — sample threat report. Not a live intake.",
  status: "SUBMITTED",
  severity: "CRITICAL",
  reporterRole: "CUSTOMER",
  reporterName: "Demo Customer",
  subjectName: "Demo Pilot",
  preferredContactMethod: "phone",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function buildReportQuery(filters?: SafetyReportListFilters): string {
  const qs = new URLSearchParams();
  if (!filters) return "";
  if (filters.status) qs.set("status", filters.status.toUpperCase());
  if (filters.severity) qs.set("severity", filters.severity.toUpperCase());
  if (filters.category) qs.set("category", filters.category.toUpperCase());
  if (filters.reporterRole) qs.set("reporterRole", filters.reporterRole.toUpperCase());
  if (filters.assignedToAdminId) qs.set("assignedToAdminId", filters.assignedToAdminId);
  if (filters.cityId) qs.set("cityId", filters.cityId);
  if (filters.q) qs.set("q", filters.q);
  if (filters.rideRelated === true) qs.set("rideRelated", "true");
  if (filters.rideRelated === false) qs.set("rideRelated", "false");
  if (filters.from) qs.set("from", filters.from);
  if (filters.to) qs.set("to", filters.to);
  if (filters.sort) qs.set("sort", filters.sort);
  if (filters.limit != null) qs.set("limit", String(filters.limit));
  if (filters.offset != null) qs.set("offset", String(filters.offset));
  const q = qs.toString();
  return q ? `?${q}` : "";
}

export async function listSafetyIncidentReports(
  filters?: SafetyReportListFilters,
): Promise<{
  items: SafetyIncidentReportRow[];
  total: number;
  limit?: number;
  offset?: number;
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveSosApi()) {
    const data = await apiRequest<
      | SafetyIncidentReportRow[]
      | { items: SafetyIncidentReportRow[]; total: number; limit?: number; offset?: number }
    >(`/admin/sos/reports${buildReportQuery(filters)}`);
    if (Array.isArray(data)) {
      return withMode({ items: data, total: data.length });
    }
    return withMode({
      items: data?.items ?? [],
      total: data?.total ?? 0,
      limit: data?.limit,
      offset: data?.offset,
    });
  }
  await delay();
  return withMode({ items: [{ ...DEMO_REPORT }], total: 1 });
}

export async function getSafetyIncidentReportMetrics(filters?: {
  from?: string;
  to?: string;
}): Promise<SafetyReportMetrics & { mode: DataMode; isDemo: boolean }> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.from) qs.set("from", filters.from);
    if (filters?.to) qs.set("to", filters.to);
    const q = qs.toString();
    const data = await apiRequest<SafetyReportMetrics>(
      `/admin/sos/reports/metrics${q ? `?${q}` : ""}`,
    );
    return withMode(data);
  }
  await delay();
  return withMode({
    total: 1,
    newUnreviewed: 1,
    underInvestigation: 0,
    escalated: 0,
    resolved: 0,
    criticalHigh: 1,
  });
}

export async function getSafetyIncidentReportAnalytics(filters?: {
  from?: string;
  to?: string;
}): Promise<SafetyReportAnalytics & { mode: DataMode; isDemo: boolean }> {
  if (isLiveSosApi()) {
    const qs = new URLSearchParams();
    if (filters?.from) qs.set("from", filters.from);
    if (filters?.to) qs.set("to", filters.to);
    const q = qs.toString();
    return withMode(
      await apiRequest<SafetyReportAnalytics>(`/admin/sos/reports/analytics${q ? `?${q}` : ""}`),
    );
  }
  await delay();
  return withMode({
    total: 1,
    resolutionRate: 0,
    escalationRate: 0,
    byCategory: [{ category: "threat", count: 1 }],
    bySeverity: [{ severity: "CRITICAL", count: 1 }],
    byReporterRole: [{ reporterRole: "CUSTOMER", count: 1 }],
    byStatus: [{ status: "SUBMITTED", count: 1 }],
  });
}

export async function getSafetyIncidentReport(
  reportId: string,
): Promise<SafetyIncidentReportDetail> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportDetail>(`/admin/sos/reports/${reportId}`);
  }
  await delay();
  return {
    ...DEMO_REPORT,
    id: reportId,
    notes: [],
    timeline: [
      {
        id: "demo-ev-1",
        eventType: "CREATED",
        description: "DEMO DATA — report submitted",
        createdAt: DEMO_REPORT.createdAt,
      },
    ],
    rideContext: null,
  };
}

export async function listSafetyReportAssignees(): Promise<SafetyReportAssignee[]> {
  if (isLiveSosApi()) {
    return (await apiRequest<SafetyReportAssignee[]>(`/admin/sos/reports/assignees`)) ?? [];
  }
  await delay();
  return [
    {
      userId: "demo-officer-1",
      name: "Demo Safety Officer",
      role: "Safety Officer",
      activeInvestigations: 0,
      available: true,
      status: "AVAILABLE",
    },
  ];
}

export async function updateSafetyIncidentReportStatus(
  reportId: string,
  status: string,
  adminNotes?: string,
  reason?: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/status`, {
      method: "POST",
      body: { status: status.toUpperCase(), adminNotes, reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, status: status.toUpperCase() };
}

export async function updateSafetyIncidentReportSeverity(
  reportId: string,
  severity: string,
  reason: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/severity`, {
      method: "PATCH",
      body: { severity: severity.toUpperCase(), reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, severity: severity.toUpperCase() };
}

export async function assignSafetyIncidentReport(
  reportId: string,
  assignedToAdminId: string | null,
  reason?: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/assignment`, {
      method: "PATCH",
      body: { assignedToAdminId, reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, assignedToAdminId };
}

export async function addSafetyIncidentReportNote(
  reportId: string,
  body: string,
  noteType?: "INTERNAL" | "INVESTIGATION" | "RESOLUTION",
): Promise<SafetyReportNote> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyReportNote>(`/admin/sos/reports/${reportId}/notes`, {
      method: "POST",
      body: { body, noteType },
    });
  }
  await delay();
  return {
    id: `demo-note-${Date.now()}`,
    noteType: noteType ?? "INTERNAL",
    body,
    authorId: "demo",
    authorName: "Demo Admin",
    createdAt: new Date().toISOString(),
  };
}

export async function escalateSafetyIncidentReport(
  reportId: string,
  reason: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/escalate`, {
      method: "POST",
      body: { reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, status: "ESCALATED" };
}

export async function resolveSafetyIncidentReport(
  reportId: string,
  input: { resolutionCategory: string; resolutionSummary: string; actionTaken?: string },
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/resolve`, {
      method: "POST",
      body: input,
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, status: "RESOLVED", ...input };
}

export async function closeSafetyIncidentReport(
  reportId: string,
  reason?: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/close`, {
      method: "POST",
      body: { reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, status: "CLOSED" };
}

export async function reopenSafetyIncidentReport(
  reportId: string,
  reason: string,
): Promise<SafetyIncidentReportRow> {
  if (isLiveSosApi()) {
    return apiRequest<SafetyIncidentReportRow>(`/admin/sos/reports/${reportId}/reopen`, {
      method: "POST",
      body: { reason },
    });
  }
  await delay();
  return { ...DEMO_REPORT, id: reportId, status: "UNDER_INVESTIGATION" };
}

export async function exportSafetyIncidentReportsCsv(
  filters?: SafetyReportListFilters,
): Promise<{ csv: string; filename: string }> {
  if (isLiveSosApi()) {
    const token = getStoredAccessToken();
    const base = env.apiBaseUrl.replace(/\/$/, "");
    const res = await fetch(`${base}/admin/sos/reports/export${buildReportQuery(filters)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const text = await res.text();
      throw new ApiError(text || "Export failed", res.status);
    }
    const csv = await res.text();
    return {
      csv,
      filename: `flyt-safety-incident-reports-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }
  await delay();
  return {
    csv: "reportNumber,category,severity,status\nRPTDEMO0001,threat,CRITICAL,SUBMITTED\n",
    filename: `flyt-safety-incident-reports-demo.csv`,
  };
}
