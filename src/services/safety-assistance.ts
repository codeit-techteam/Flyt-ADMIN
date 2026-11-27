/**
 * Safety Assistance admin API client.
 *
 * Live: GET/POST /admin/safety-assistance*, GET/POST/PATCH /admin/safety-operators*
 * Demo fallbacks below are clearly labelled DEMO DATA — never treat as live ops.
 */

import { env } from "@/config/env";
import { ApiError, apiRequest, getStoredAccessToken } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import type {
  DataMode,
  SafetyAssistanceClosedReason,
  SafetyAssistanceEvent,
  SafetyAssistanceHistoryListResult,
  SafetyAssistanceHistoryStats,
  SafetyAssistanceInvestigation,
  SafetyAssistanceNoteType,
  SafetyAssistancePriority,
  SafetyAssistanceSession,
  SafetyAssistanceStats,
  SafetyAssistanceStatus,
  SafetyOperator,
  SafetyOperatorAuditEvent,
  SafetyOperatorDetail,
  SafetyOperatorListResult,
  SafetyOperatorPerformance,
  SafetyOperatorShift,
  SafetyOperatorStatus,
  SafetyOperatorWorkforceStats,
  SafetyPilotLocationResult,
  VoiceProviderHealth,
} from "@/types";

const delay = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

/** Live calls need backend URL, demo off, and a stored admin JWT. */
function isLiveApiEnabled(): boolean {
  return env.hasBackend && !env.demoMode && Boolean(getStoredAccessToken());
}

function personName(
  person?: { firstName: string | null; lastName: string | null } | null,
): string {
  if (!person) return "—";
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim();
  return name || "—";
}

export function sessionCustomerName(session: SafetyAssistanceSession): string {
  return personName(session.customer);
}

export function sessionPilotName(session: SafetyAssistanceSession): string {
  return personName(session.pilot);
}

// ─── DEMO DATA fixtures (UI verification only) ───────────────────────────────

const DEMO_OPERATORS: SafetyOperator[] = [
  {
    id: "demo-op-1",
    userId: "demo-user-op-1",
    operatorCode: "OP-DEMO01",
    displayName: "Ananya Rao",
    phone: "+919876501001",
    email: "ananya.rao@flyt.demo",
    avatarUrl: null,
    city: "Bengaluru",
    department: "Safety Desk",
    roleTitle: "Safety Operator",
    shift: "MORNING",
    operatorStatus: "AVAILABLE",
    isAvailable: true,
    maxConcurrentSessions: 2,
    activeSessionCount: 0,
    remainingCapacity: 2,
    activeSessionId: null,
    lastActiveAt: new Date().toISOString(),
    sessionsToday: 6,
    avgResponseSeconds: 18,
    performanceScore: 92,
    canHandleAssistance: true,
  },
  {
    id: "demo-op-2",
    userId: "demo-user-op-2",
    operatorCode: "OP-DEMO02",
    displayName: "Karthik Iyer",
    phone: "+919876501002",
    email: "karthik.iyer@flyt.demo",
    avatarUrl: null,
    city: "Bengaluru",
    department: "Safety Desk",
    roleTitle: "Safety Operator",
    shift: "EVENING",
    operatorStatus: "BUSY",
    isAvailable: false,
    maxConcurrentSessions: 1,
    activeSessionCount: 1,
    remainingCapacity: 0,
    activeSessionId: "demo-session-2",
    lastActiveAt: new Date().toISOString(),
    sessionsToday: 4,
    avgResponseSeconds: 24,
    performanceScore: 85,
    canHandleAssistance: true,
  },
  {
    id: "demo-op-3",
    userId: "demo-user-op-3",
    operatorCode: "OP-DEMO03",
    displayName: "Meera Shah",
    phone: "+919876501003",
    email: "meera.shah@flyt.demo",
    avatarUrl: null,
    city: "Hyderabad",
    department: "Safety Desk",
    roleTitle: "Safety Operator",
    shift: "NIGHT",
    operatorStatus: "OFFLINE",
    isAvailable: false,
    maxConcurrentSessions: 1,
    activeSessionCount: 0,
    remainingCapacity: 1,
    activeSessionId: null,
    lastActiveAt: null,
    sessionsToday: 0,
    avgResponseSeconds: null,
    performanceScore: null,
    canHandleAssistance: true,
  },
  {
    id: "demo-op-4",
    userId: "demo-user-op-4",
    operatorCode: "OP-DEMO04",
    displayName: "Priya Nair",
    phone: "+919876501004",
    email: "priya.nair@flyt.demo",
    avatarUrl: null,
    city: "Chennai",
    department: "Training",
    roleTitle: "Trainee Operator",
    shift: "FLEXIBLE",
    operatorStatus: "TRAINING",
    isAvailable: false,
    maxConcurrentSessions: 1,
    activeSessionCount: 0,
    remainingCapacity: 1,
    activeSessionId: null,
    lastActiveAt: null,
    sessionsToday: 0,
    canHandleAssistance: false,
  },
];

function isoMinutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

const DEMO_SESSIONS: SafetyAssistanceSession[] = [
  {
    id: "demo-session-1",
    rideId: "demo-ride-101",
    customerId: "demo-cust-1",
    pilotId: "demo-pilot-1",
    assignedOperatorId: null,
    status: "QUEUED",
    priority: "HIGH",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: null,
    requestedAt: isoMinutesAgo(3),
    assignedAt: null,
    callInitiatedAt: null,
    callConnectedAt: null,
    callEndedAt: null,
    closedAt: null,
    closedReason: null,
    waitingSeconds: 180,
    slaOverdue: true,
    operator: null,
    call: null,
    ride: {
      rideNumber: "HYD-88421",
      status: "IN_PROGRESS",
      mode: "SHE",
      pickupAddress: "Banjara Hills Rd No. 12",
      dropAddress: "Hitech City, Madhapur",
      pickupLat: 17.4126,
      pickupLng: 78.4482,
      dropLat: 17.4483,
      dropLng: 78.3915,
    },
    customer: {
      id: "demo-cust-1",
      firstName: "Priya",
      lastName: "Nair",
      phone: "+919800011001",
      avatarUrl: null,
    },
    pilot: {
      id: "demo-pilot-1",
      firstName: "Ravi",
      lastName: "Kumar",
      phone: "+919800022001",
      vehicle: {
        make: "Honda",
        model: "Activa",
        color: "Grey",
        plateNumber: "TS09AB1234",
      },
    },
  },
  {
    id: "demo-session-2",
    rideId: "demo-ride-102",
    customerId: "demo-cust-2",
    pilotId: "demo-pilot-2",
    assignedOperatorId: "demo-op-2",
    status: "CONNECTED",
    priority: "HIGH",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: null,
    requestedAt: isoMinutesAgo(12),
    assignedAt: isoMinutesAgo(10),
    callInitiatedAt: isoMinutesAgo(9),
    callConnectedAt: isoMinutesAgo(8),
    callEndedAt: null,
    closedAt: null,
    closedReason: null,
    operator: {
      id: "demo-op-2",
      displayName: "Karthik Iyer",
      avatarUrl: null,
      operatorStatus: "BUSY",
    },
    call: {
      id: "demo-call-2",
      provider: "development",
      status: "CONNECTED",
      providerCallId: "demo-call-ext-2",
      startedAt: isoMinutesAgo(9),
      connectedAt: isoMinutesAgo(8),
      endedAt: null,
      durationSeconds: 480,
      failureReason: null,
      isProductionVoice: false,
    },
    ride: {
      rideNumber: "HYD-88455",
      status: "IN_PROGRESS",
      mode: "she",
      pickupAddress: "Gachibowli Financial District",
      dropAddress: "Jubilee Hills Check Post",
      pickupLat: 17.4401,
      pickupLng: 78.3489,
      dropLat: 17.4308,
      dropLng: 78.4071,
    },
    customer: {
      id: "demo-cust-2",
      firstName: "Sneha",
      lastName: "Reddy",
      phone: "+919800011002",
      avatarUrl: null,
    },
    pilot: {
      id: "demo-pilot-2",
      firstName: "Asha",
      lastName: "Begum",
      phone: "+919800022002",
      vehicle: {
        make: "Maruti",
        model: "Swift",
        color: "White",
        plateNumber: "TS07CD5678",
      },
    },
  },
  {
    id: "demo-session-3",
    rideId: "demo-ride-103",
    customerId: "demo-cust-3",
    pilotId: "demo-pilot-3",
    assignedOperatorId: "demo-op-1",
    status: "ESCALATED",
    priority: "CRITICAL",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: null,
    requestedAt: isoMinutesAgo(25),
    assignedAt: isoMinutesAgo(22),
    callInitiatedAt: isoMinutesAgo(21),
    callConnectedAt: isoMinutesAgo(20),
    callEndedAt: null,
    closedAt: null,
    closedReason: null,
    operator: {
      id: "demo-op-1",
      displayName: "Ananya Rao",
      avatarUrl: null,
      operatorStatus: "BUSY",
    },
    call: {
      id: "demo-call-3",
      provider: "development",
      status: "CONNECTED",
      providerCallId: "demo-call-ext-3",
      startedAt: isoMinutesAgo(21),
      connectedAt: isoMinutesAgo(20),
      endedAt: null,
      durationSeconds: 1200,
      failureReason: null,
      isProductionVoice: false,
    },
    ride: {
      rideNumber: "HYD-88501",
      status: "ARRIVED",
      mode: "silver",
      pickupAddress: "Secunderabad Station",
      dropAddress: "Begumpet Airport Road",
      pickupLat: 17.4399,
      pickupLng: 78.4983,
      dropLat: 17.4484,
      dropLng: 78.4714,
    },
    customer: {
      id: "demo-cust-3",
      firstName: "Arjun",
      lastName: "Mehta",
      phone: "+919800011003",
      avatarUrl: null,
    },
    pilot: {
      id: "demo-pilot-3",
      firstName: "Vikram",
      lastName: "Singh",
      phone: "+919800022003",
      vehicle: {
        make: "Toyota",
        model: "Innova",
        color: "Silver",
        plateNumber: "TS10EF9012",
      },
    },
  },
  {
    id: "demo-session-4",
    rideId: "demo-ride-104",
    customerId: "demo-cust-4",
    pilotId: "demo-pilot-4",
    assignedOperatorId: "demo-op-1",
    status: "COMPLETED",
    priority: "HIGH",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: "Customer confirmed safe after route clarification",
    requestedAt: isoMinutesAgo(90),
    assignedAt: isoMinutesAgo(88),
    callInitiatedAt: isoMinutesAgo(87),
    callConnectedAt: isoMinutesAgo(86),
    callEndedAt: isoMinutesAgo(70),
    closedAt: isoMinutesAgo(70),
    closedReason: "OPERATOR_ENDED",
    operator: {
      id: "demo-op-1",
      displayName: "Ananya Rao",
      avatarUrl: null,
      operatorStatus: "AVAILABLE",
    },
    call: {
      id: "demo-call-4",
      provider: "development",
      status: "ENDED",
      providerCallId: "demo-call-ext-4",
      startedAt: isoMinutesAgo(87),
      connectedAt: isoMinutesAgo(86),
      endedAt: isoMinutesAgo(70),
      durationSeconds: 960,
      failureReason: null,
      isProductionVoice: false,
    },
    ride: {
      rideNumber: "HYD-88310",
      status: "COMPLETED",
      mode: "standard",
      pickupAddress: "Kukatpally Housing Board",
      dropAddress: "Ameerpet Metro",
      pickupLat: 17.4948,
      pickupLng: 78.3996,
      dropLat: 17.4375,
      dropLng: 78.4483,
    },
    customer: {
      id: "demo-cust-4",
      firstName: "Neha",
      lastName: "Patel",
      phone: "+919800011004",
      avatarUrl: null,
    },
    pilot: {
      id: "demo-pilot-4",
      firstName: "Imran",
      lastName: "Ali",
      phone: "+919800022004",
      vehicle: {
        make: "Bajaj",
        model: "RE Auto",
        color: "Yellow",
        plateNumber: "TS08GH3456",
      },
    },
  },
  {
    id: "demo-session-5",
    rideId: "demo-ride-105",
    customerId: "demo-cust-5",
    pilotId: null,
    assignedOperatorId: null,
    status: "FAILED",
    priority: "HIGH",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: null,
    requestedAt: isoMinutesAgo(140),
    assignedAt: null,
    callInitiatedAt: null,
    callConnectedAt: null,
    callEndedAt: null,
    closedAt: isoMinutesAgo(135),
    closedReason: "NO_OPERATOR",
    operator: null,
    call: null,
    ride: {
      rideNumber: "HYD-88201",
      status: "CANCELLED",
      mode: "standard",
      pickupAddress: "LB Nagar Ring Road",
      dropAddress: "Dilsukhnagar",
      pickupLat: 17.3539,
      pickupLng: 78.5522,
      dropLat: 17.3687,
      dropLng: 78.5247,
    },
    customer: {
      id: "demo-cust-5",
      firstName: "Rohan",
      lastName: "Das",
      phone: "+919800011005",
      avatarUrl: null,
    },
    pilot: null,
  },
  {
    id: "demo-session-6",
    rideId: "demo-ride-106",
    customerId: "demo-cust-6",
    pilotId: "demo-pilot-6",
    assignedOperatorId: null,
    status: "CANCELLED",
    priority: "MEDIUM",
    requestReason: "SHE_MODE_HELP",
    resolutionNotes: null,
    requestedAt: isoMinutesAgo(200),
    assignedAt: null,
    callInitiatedAt: null,
    callConnectedAt: null,
    callEndedAt: null,
    closedAt: isoMinutesAgo(198),
    closedReason: "CUSTOMER_ENDED",
    operator: null,
    call: null,
    ride: {
      rideNumber: "HYD-88150",
      status: "CANCELLED",
      mode: "standard",
      pickupAddress: "Madhapur Image Gardens",
      dropAddress: "Raidurg Metro",
      pickupLat: 17.4485,
      pickupLng: 78.3908,
      dropLat: 17.4411,
      dropLng: 78.3785,
    },
    customer: {
      id: "demo-cust-6",
      firstName: "Kavya",
      lastName: "Iyer",
      phone: "+919800011006",
      avatarUrl: null,
    },
    pilot: {
      id: "demo-pilot-6",
      firstName: "Suresh",
      lastName: "Yadav",
      phone: "+919800022006",
      vehicle: {
        make: "TVS",
        model: "Jupiter",
        color: "Blue",
        plateNumber: "TS09JK7890",
      },
    },
  },
];

/** Mutable demo operator store so availability toggles persist in-session. */
let demoOperators = DEMO_OPERATORS.map((o) => ({ ...o }));
let demoSessions = DEMO_SESSIONS.map((s) => ({ ...s }));

const DEMO_STATS: SafetyAssistanceStats = {
  activeSessions: 3,
  waitingRequests: 1,
  operatorsAvailable: 1,
  operatorsBusy: 1,
  connectedCalls: 2,
  activeMonitoredRides: 3,
  escalatedIncidents: 1,
  criticalWaiting: 0,
  overdueWaiting: 1,
  avgWaitSeconds: 180,
  longestWaitSeconds: 180,
  voiceProvider: "development",
  voiceProductionReady: false,
  voiceEnvironment: "development",
  sla: { warnSeconds: 30, alertSeconds: 60, supervisorSeconds: 120 },
};

export const SAFETY_ASSISTANCE_PRIORITY_LABEL: Record<SafetyAssistancePriority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  NORMAL: "Normal",
};

const ACTIVE_STATUSES: SafetyAssistanceStatus[] = [
  "REQUESTED",
  "QUEUED",
  "ASSIGNED",
  "CALL_INITIATED",
  "CONNECTED",
  "MONITORING",
  "ESCALATED",
];

const HISTORY_STATUSES: SafetyAssistanceStatus[] = ["COMPLETED", "CANCELLED", "FAILED"];

export const SAFETY_ASSISTANCE_STATUS_LABEL: Record<SafetyAssistanceStatus, string> = {
  REQUESTED: "Requested",
  QUEUED: "Waiting",
  ASSIGNED: "Assigned",
  CALL_INITIATED: "Calling",
  CONNECTED: "Connected",
  MONITORING: "Monitoring",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
  ESCALATED: "Escalated",
};

export function withMode<T>(data: T): T & { mode: DataMode; isDemo: boolean } {
  const mode = getDataMode();
  return { ...data, mode, isDemo: !isLiveApiEnabled() };
}

export async function getSafetyAssistanceStats(): Promise<
  SafetyAssistanceStats & { mode: DataMode; isDemo: boolean }
> {
  if (isLiveApiEnabled()) {
    const stats = await apiRequest<SafetyAssistanceStats>("/admin/safety-assistance/stats");
    return withMode(stats);
  }
  await delay();
  const waiting = demoSessions.filter((s) => s.status === "REQUESTED" || s.status === "QUEUED")
    .length;
  const active = demoSessions.filter((s) => ACTIVE_STATUSES.includes(s.status)).length;
  const connected = demoSessions.filter(
    (s) => s.status === "CONNECTED" || s.status === "CALL_INITIATED",
  ).length;
  const escalated = demoSessions.filter((s) => s.status === "ESCALATED").length;
  return withMode({
    ...DEMO_STATS,
    activeSessions: active,
    waitingRequests: waiting,
    operatorsAvailable: demoOperators.filter(
      (o) => o.isAvailable && o.operatorStatus === "AVAILABLE",
    ).length,
    operatorsBusy: demoOperators.filter((o) => o.operatorStatus === "BUSY").length,
    connectedCalls: connected,
    activeMonitoredRides: active,
    escalatedIncidents: escalated,
  });
}

export async function listSafetyAssistanceSessions(filters?: {
  status?: SafetyAssistanceStatus;
  limit?: number;
}): Promise<{ sessions: SafetyAssistanceSession[]; mode: DataMode; isDemo: boolean }> {
  if (isLiveApiEnabled()) {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.limit) qs.set("limit", String(filters.limit));
    const q = qs.toString();
    const sessions = await apiRequest<SafetyAssistanceSession[]>(
      `/admin/safety-assistance${q ? `?${q}` : ""}`,
    );
    return withMode({ sessions });
  }
  await delay();
  let sessions = [...demoSessions];
  if (filters?.status) {
    sessions = sessions.filter((s) => s.status === filters.status);
  }
  if (filters?.limit) {
    sessions = sessions.slice(0, filters.limit);
  }
  return withMode({ sessions });
}

export async function listActiveAssistanceSessions(filters?: {
  status?: SafetyAssistanceStatus;
  priority?: SafetyAssistancePriority;
  q?: string;
}): Promise<{
  sessions: SafetyAssistanceSession[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    const qs = new URLSearchParams({ activeOnly: "true", limit: "100" });
    if (filters?.status) qs.set("status", filters.status);
    if (filters?.priority) qs.set("priority", filters.priority);
    if (filters?.q?.trim()) qs.set("q", filters.q.trim());
    const sessions = await apiRequest<SafetyAssistanceSession[]>(
      `/admin/safety-assistance?${qs.toString()}`,
    );
    return withMode({ sessions });
  }
  await delay();
  let sessions = demoSessions.filter((s) => ACTIVE_STATUSES.includes(s.status));
  if (filters?.status) sessions = sessions.filter((s) => s.status === filters.status);
  if (filters?.priority) sessions = sessions.filter((s) => s.priority === filters.priority);
  if (filters?.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    sessions = sessions.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.rideId.toLowerCase().includes(q) ||
        (s.ride?.rideNumber ?? "").toLowerCase().includes(q) ||
        sessionCustomerName(s).toLowerCase().includes(q) ||
        (s.customer?.phone ?? "").includes(q) ||
        (s.operator?.displayName ?? "").toLowerCase().includes(q),
    );
  }
  return withMode({ sessions });
}

export type AssistanceHistoryQuery = {
  status?: SafetyAssistanceStatus;
  priority?: SafetyAssistancePriority;
  operatorId?: string;
  customerId?: string;
  rideId?: string;
  city?: string;
  closedReason?: SafetyAssistanceClosedReason;
  escalated?: boolean;
  reassigned?: boolean;
  includeEscalated?: boolean;
  q?: string;
  dateField?: "requested" | "closed";
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
  sortBy?: "requestedAt" | "closedAt" | "assignedAt" | "status";
  sortDir?: "asc" | "desc";
};

function historyQueryString(filters: AssistanceHistoryQuery = {}): string {
  const qs = new URLSearchParams();
  if (filters.status) qs.set("status", filters.status);
  if (filters.priority) qs.set("priority", filters.priority);
  if (filters.operatorId) qs.set("operatorId", filters.operatorId);
  if (filters.customerId) qs.set("customerId", filters.customerId);
  if (filters.rideId) qs.set("rideId", filters.rideId);
  if (filters.city) qs.set("city", filters.city);
  if (filters.closedReason) qs.set("closedReason", filters.closedReason);
  if (filters.escalated) qs.set("escalated", "true");
  if (filters.reassigned) qs.set("reassigned", "true");
  if (filters.includeEscalated) qs.set("includeEscalated", "true");
  if (filters.q?.trim()) qs.set("q", filters.q.trim());
  if (filters.dateField) qs.set("dateField", filters.dateField);
  if (filters.from) qs.set("from", filters.from);
  if (filters.to) qs.set("to", filters.to);
  if (filters.limit != null) qs.set("limit", String(filters.limit));
  if (filters.offset != null) qs.set("offset", String(filters.offset));
  if (filters.sortBy) qs.set("sortBy", filters.sortBy);
  if (filters.sortDir) qs.set("sortDir", filters.sortDir);
  return qs.toString();
}

function filterDemoHistory(filters: AssistanceHistoryQuery = {}): SafetyAssistanceSession[] {
  let sessions = demoSessions.filter((s) => {
    if (filters.includeEscalated) {
      return HISTORY_STATUSES.includes(s.status) || s.status === "ESCALATED";
    }
    if (filters.status) return s.status === filters.status;
    return HISTORY_STATUSES.includes(s.status);
  });
  if (filters.escalated) {
    sessions = sessions.filter(
      (s) =>
        s.status === "ESCALATED" ||
        s.closedReason === "ESCALATED_TO_SOS" ||
        Boolean(s.linkedIncidentId),
    );
  }
  if (filters.reassigned) {
    // Demo has no reassignment events; keep empty unless explicitly escalated rows exist.
    sessions = sessions.filter(() => false);
  }
  if (filters.operatorId) {
    sessions = sessions.filter((s) => s.assignedOperatorId === filters.operatorId);
  }
  if (filters.city?.trim()) {
    const city = filters.city.trim().toLowerCase();
    sessions = sessions.filter((s) => (s.city ?? s.operator?.city ?? "").toLowerCase() === city);
  }
  if (filters.closedReason) {
    sessions = sessions.filter((s) => s.closedReason === filters.closedReason);
  }
  if (filters.from || filters.to) {
    const fromMs = filters.from ? new Date(`${filters.from}T00:00:00`).getTime() : 0;
    const toMs = filters.to ? new Date(`${filters.to}T23:59:59`).getTime() : Number.MAX_SAFE_INTEGER;
    const field = filters.dateField === "closed" ? "closedAt" : "requestedAt";
    sessions = sessions.filter((s) => {
      const raw = field === "closedAt" ? s.closedAt : s.requestedAt;
      if (!raw) return false;
      const t = new Date(raw).getTime();
      return t >= fromMs && t <= toMs;
    });
  }
  if (filters.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    sessions = sessions.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.rideId.toLowerCase().includes(q) ||
        (s.ride?.rideNumber ?? "").toLowerCase().includes(q) ||
        sessionCustomerName(s).toLowerCase().includes(q) ||
        (s.customer?.phone ?? "").includes(q) ||
        (s.operator?.displayName ?? "").toLowerCase().includes(q) ||
        (s.linkedIncidentId ?? "").toLowerCase().includes(q),
    );
  }
  return sessions.sort(
    (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime(),
  );
}

export async function listAssistanceHistory(
  filters: AssistanceHistoryQuery = {},
): Promise<SafetyAssistanceHistoryListResult & { mode: DataMode; isDemo: boolean }> {
  const limit = filters.limit ?? 25;
  const offset = filters.offset ?? 0;
  if (isLiveApiEnabled()) {
    const q = historyQueryString({ ...filters, limit, offset, includeEscalated: true });
    const result = await apiRequest<SafetyAssistanceHistoryListResult>(
      `/admin/safety-assistance/history?${q}`,
    );
    return withMode(result);
  }
  await delay();
  const all = filterDemoHistory({ ...filters, includeEscalated: true });
  return withMode({
    sessions: all.slice(offset, offset + limit),
    total: all.length,
    limit,
    offset,
  });
}

export async function getAssistanceHistoryStats(
  filters: AssistanceHistoryQuery = {},
): Promise<SafetyAssistanceHistoryStats & { mode: DataMode; isDemo: boolean }> {
  if (isLiveApiEnabled()) {
    const q = historyQueryString({ ...filters, includeEscalated: true });
    const stats = await apiRequest<SafetyAssistanceHistoryStats>(
      `/admin/safety-assistance/history/stats?${q}`,
    );
    return withMode(stats);
  }
  await delay();
  const all = filterDemoHistory({ ...filters, includeEscalated: true });
  const completed = all.filter((s) => s.status === "COMPLETED").length;
  const cancelled = all.filter((s) => s.status === "CANCELLED").length;
  const failed = all.filter((s) => s.status === "FAILED").length;
  const escalated = all.filter(
    (s) =>
      s.status === "ESCALATED" ||
      s.closedReason === "ESCALATED_TO_SOS" ||
      Boolean(s.linkedIncidentId),
  ).length;
  const responses = all
    .map((s) => s.responseSeconds)
    .filter((n): n is number => typeof n === "number");
  const handles = all
    .map((s) => s.handleSeconds)
    .filter((n): n is number => typeof n === "number");
  const today = new Date().toISOString().slice(0, 10);
  const sessionsToday = all.filter((s) => s.requestedAt.slice(0, 10) === today).length;
  return withMode({
    totalSessions: all.length,
    completedSessions: completed,
    cancelledSessions: cancelled,
    failedSessions: failed,
    escalatedSessions: escalated,
    reassignedSessions: 0,
    sessionsToday,
    avgResponseSeconds: responses.length
      ? Math.round(responses.reduce((a, b) => a + b, 0) / responses.length)
      : null,
    avgHandleSeconds: handles.length
      ? Math.round(handles.reduce((a, b) => a + b, 0) / handles.length)
      : null,
    from: filters.from ?? today,
    to: filters.to ?? today,
  });
}

export async function getAssistanceInvestigation(
  sessionId: string,
): Promise<SafetyAssistanceInvestigation> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceInvestigation>(
      `/admin/safety-assistance/${sessionId}/investigation`,
    );
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  const timeline = await getAssistanceTimeline(sessionId);
  return {
    session,
    timeline,
    notes: [],
    assignmentHistory: session.assignedOperatorId
      ? [
          {
            previousOperatorId: null,
            previousOperatorName: null,
            newOperatorId: session.assignedOperatorId,
            newOperatorName: session.operator?.displayName ?? null,
            reason: null,
            changedBy: null,
            timestamp: session.assignedAt ?? session.requestedAt,
            eventType: "ASSIGNED",
          },
        ]
      : [],
    calls: session.call ? [session.call] : [],
    sosIncident: session.linkedIncidentId
      ? {
          id: session.linkedIncidentId,
          status: "OPEN",
          incidentType: "ASSISTANCE_ESCALATION",
          createdAt: session.closedAt ?? session.requestedAt,
          resolvedAt: null,
          assignedResponderPilotId: null,
        }
      : null,
    isActive: ACTIVE_STATUSES.includes(session.status),
  };
}

export async function exportAssistanceHistoryCsv(
  filters: AssistanceHistoryQuery = {},
): Promise<{ csv: string; filename: string }> {
  if (isLiveApiEnabled()) {
    const q = historyQueryString({ ...filters, includeEscalated: true });
    const token = getStoredAccessToken();
    const base = env.apiBaseUrl.replace(/\/$/, "");
    const res = await fetch(`${base}/admin/safety-assistance/history/export?${q}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const text = await res.text();
      throw new ApiError(text || "Export failed", res.status);
    }
    const csv = await res.text();
    return {
      csv,
      filename: `flyt-assistance-history-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }
  await delay();
  const all = filterDemoHistory({ ...filters, includeEscalated: true });
  const header = [
    "session_id",
    "status",
    "customer",
    "ride_number",
    "operator",
    "requested_at",
    "closed_at",
  ].join(",");
  const rows = all.map((s) =>
    [
      s.id,
      s.status,
      sessionCustomerName(s),
      s.ride?.rideNumber ?? "",
      s.operator?.displayName ?? "",
      s.requestedAt,
      s.closedAt ?? "",
    ].join(","),
  );
  return {
    csv: [header, ...rows].join("\n"),
    filename: `flyt-assistance-history-demo-${new Date().toISOString().slice(0, 10)}.csv`,
  };
}

export async function getSafetyAssistanceSession(
  sessionId: string,
): Promise<SafetyAssistanceSession | null> {
  if (isLiveApiEnabled()) {
    try {
      return await apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }
  await delay();
  return demoSessions.find((s) => s.id === sessionId) ?? null;
}

export async function acceptAssistanceSession(
  sessionId: string,
): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}/assign`, {
      method: "POST",
      body: {},
    });
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  const op = demoOperators.find((o) => o.isAvailable && o.operatorStatus === "AVAILABLE");
  session.status = "ASSIGNED";
  session.assignedAt = new Date().toISOString();
  session.assignedOperatorId = op?.id ?? "demo-op-1";
  session.operator = op
    ? {
        id: op.id,
        displayName: op.displayName,
        avatarUrl: op.avatarUrl,
        operatorStatus: "BUSY",
      }
    : {
        id: "demo-op-1",
        displayName: "Ananya Rao",
        avatarUrl: null,
        operatorStatus: "BUSY",
      };
  if (op) {
    op.operatorStatus = "BUSY";
    op.activeSessionId = sessionId;
  }
  demoSessions = [...demoSessions];
  return { ...session };
}

export async function reassignAssistanceSession(
  sessionId: string,
  operatorId: string,
): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}/reassign`, {
      method: "POST",
      body: { operatorId },
    });
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  const op = demoOperators.find((o) => o.id === operatorId);
  if (!session || !op) throw new ApiError("DEMO: session or operator not found", 404);
  session.assignedOperatorId = op.id;
  session.assignedAt = new Date().toISOString();
  session.status = "ASSIGNED";
  session.operator = {
    id: op.id,
    displayName: op.displayName,
    avatarUrl: op.avatarUrl,
    operatorStatus: op.operatorStatus,
  };
  return { ...session };
}

export async function escalateAssistanceSession(
  sessionId: string,
  notes?: string,
): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}/escalate`, {
      method: "POST",
      body: { notes },
    });
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  session.status = "ESCALATED";
  void notes;
  return { ...session };
}

export async function addAssistanceNote(
  sessionId: string,
  note: string,
  noteType: SafetyAssistanceNoteType = "GENERAL",
): Promise<{ ok: true }> {
  if (isLiveApiEnabled()) {
    await apiRequest(`/admin/safety-assistance/${sessionId}/notes`, {
      method: "POST",
      body: { note, noteType },
    });
    return { ok: true };
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  void note;
  void noteType;
  return { ok: true };
}

export async function endAssistanceSession(
  sessionId: string,
  resolutionNotes: string,
  reason?: SafetyAssistanceClosedReason,
): Promise<SafetyAssistanceSession> {
  if (!resolutionNotes.trim()) {
    throw new ApiError("Resolution reason is required", 400);
  }
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}/end`, {
      method: "POST",
      body: {
        resolutionNotes: resolutionNotes.trim(),
        ...(reason ? { reason } : {}),
      },
    });
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  session.status = "COMPLETED";
  session.closedAt = new Date().toISOString();
  session.closedReason = reason ?? "OPERATOR_ENDED";
  session.resolutionNotes = resolutionNotes.trim();
  session.callEndedAt = session.callEndedAt ?? new Date().toISOString();
  return { ...session };
}

export async function getAssistanceTimeline(
  sessionId: string,
): Promise<SafetyAssistanceEvent[]> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceEvent[]>(
      `/admin/safety-assistance/${sessionId}/timeline`,
    );
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) return [];
  const events: SafetyAssistanceEvent[] = [
    {
      id: `${sessionId}-req`,
      sessionId,
      eventType: "REQUESTED",
      actorId: null,
      eventMetadata: { demo: true },
      createdAt: session.requestedAt,
    },
  ];
  if (session.assignedAt) {
    events.push({
      id: `${sessionId}-asg`,
      sessionId,
      eventType: "OPERATOR_ACCEPTED",
      actorId: null,
      eventMetadata: null,
      createdAt: session.assignedAt,
    });
  }
  if (session.callInitiatedAt) {
    events.push({
      id: `${sessionId}-call`,
      sessionId,
      eventType: "CALL_INITIATED",
      actorId: null,
      eventMetadata: null,
      createdAt: session.callInitiatedAt,
    });
  }
  if (session.callConnectedAt) {
    events.push({
      id: `${sessionId}-conn`,
      sessionId,
      eventType: "CALL_CONNECTED",
      actorId: null,
      eventMetadata: null,
      createdAt: session.callConnectedAt,
    });
  }
  if (session.status === "ESCALATED") {
    events.push({
      id: `${sessionId}-esc`,
      sessionId,
      eventType: "ESCALATED_TO_SOS",
      actorId: null,
      eventMetadata: null,
      createdAt: isoMinutesAgo(18),
    });
  }
  if (session.closedAt) {
    events.push({
      id: `${sessionId}-close`,
      sessionId,
      eventType: "SESSION_CLOSED",
      actorId: null,
      eventMetadata: { closedReason: session.closedReason },
      createdAt: session.closedAt,
    });
  }
  return events;
}

export async function getVoiceProviderHealth(): Promise<
  VoiceProviderHealth & { mode: DataMode; isDemo: boolean }
> {
  if (isLiveApiEnabled()) {
    const health = await apiRequest<VoiceProviderHealth>(
      "/admin/safety-assistance/provider-health",
    );
    return withMode(health);
  }
  await delay();
  return withMode({
    provider: "development",
    environment: "development",
    operational: false,
    productionReady: false,
    message: "Voice calling is not configured for production.",
    checkedAt: new Date().toISOString(),
    lastFailure: null,
  });
}

export async function updateAssistancePriority(
  sessionId: string,
  priority: SafetyAssistancePriority,
): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(
      `/admin/safety-assistance/${sessionId}/priority`,
      { method: "POST", body: { priority } },
    );
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  session.priority = priority;
  return { ...session };
}

export async function retryAssistanceCall(sessionId: string): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(
      `/admin/safety-assistance/${sessionId}/retry-call`,
      { method: "POST", body: {} },
    );
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  session.status = "CALL_INITIATED";
  session.callInitiatedAt = new Date().toISOString();
  session.call = {
    id: `demo-call-retry-${Date.now()}`,
    provider: "development",
    status: "RINGING",
    providerCallId: null,
    startedAt: new Date().toISOString(),
    connectedAt: null,
    endedAt: null,
    durationSeconds: null,
    failureReason: null,
    isProductionVoice: false,
  };
  return { ...session };
}

export async function getAssistancePilotLocation(
  sessionId: string,
): Promise<SafetyPilotLocationResult> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyPilotLocationResult>(
      `/admin/safety-assistance/${sessionId}/pilot-location`,
    );
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session?.pilotId) {
    return { pilotId: session?.pilotId ?? "unknown", location: null, stale: true };
  }
  // DEMO DATA — static last-known point from ride pickup; not a live GPS stream.
  const lat = session.ride?.pickupLat ?? 17.385;
  const lng = session.ride?.pickupLng ?? 78.4867;
  const timestamp = isoMinutesAgo(4);
  return {
    pilotId: session.pilotId,
    stale: true,
    lastUpdatedAt: timestamp,
    location: {
      latitude: lat,
      longitude: lng,
      accuracy: 25,
      heading: null,
      speed: null,
      timestamp,
    },
  };
}

export type ListSafetyOperatorsParams = {
  status?: SafetyOperatorStatus;
  isAvailable?: boolean;
  city?: string;
  shift?: SafetyOperatorShift;
  department?: string;
  hasActiveSession?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
  paged?: boolean;
};

export async function listSafetyOperators(
  params: ListSafetyOperatorsParams = {},
): Promise<{
  operators: SafetyOperator[];
  total?: number;
  limit?: number;
  offset?: number;
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.isAvailable !== undefined) qs.set("isAvailable", String(params.isAvailable));
    if (params.city) qs.set("city", params.city);
    if (params.shift) qs.set("shift", params.shift);
    if (params.department) qs.set("department", params.department);
    if (params.hasActiveSession !== undefined) {
      qs.set("hasActiveSession", String(params.hasActiveSession));
    }
    if (params.q) qs.set("q", params.q);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.offset) qs.set("offset", String(params.offset));
    if (params.paged || Object.keys(params).length > 0) qs.set("paged", "true");

    const path = `/admin/safety-operators${qs.toString() ? `?${qs}` : ""}`;
    const data = await apiRequest<SafetyOperator[] | SafetyOperatorListResult>(path);
    if (Array.isArray(data)) {
      return withMode({ operators: data, total: data.length });
    }
    return withMode({
      operators: data.operators,
      total: data.total,
      limit: data.limit,
      offset: data.offset,
    });
  }

  await delay();
  let rows = demoOperators.map((o) => ({ ...o }));
  if (params.status) rows = rows.filter((o) => o.operatorStatus === params.status);
  if (params.isAvailable !== undefined) {
    rows = rows.filter((o) => o.isAvailable === params.isAvailable);
  }
  if (params.city) {
    rows = rows.filter((o) => (o.city ?? "").toLowerCase() === params.city!.toLowerCase());
  }
  if (params.shift) rows = rows.filter((o) => o.shift === params.shift);
  if (params.hasActiveSession === true) rows = rows.filter((o) => Boolean(o.activeSessionId));
  if (params.hasActiveSession === false) rows = rows.filter((o) => !o.activeSessionId);
  if (params.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    rows = rows.filter(
      (o) =>
        o.displayName.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        (o.email ?? "").toLowerCase().includes(q) ||
        (o.operatorCode ?? "").toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q),
    );
  }
  const offset = params.offset ?? 0;
  const limit = params.limit ?? 50;
  return withMode({
    operators: rows.slice(offset, offset + limit),
    total: rows.length,
    limit,
    offset,
  });
}

export async function getSafetyOperatorWorkforceStats(): Promise<{
  stats: SafetyOperatorWorkforceStats;
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    const stats = await apiRequest<SafetyOperatorWorkforceStats>("/admin/safety-operators/stats");
    return withMode({ stats });
  }
  await delay();
  const stats: SafetyOperatorWorkforceStats = {
    totalOperators: demoOperators.length,
    activeOperators: demoOperators.filter((o) =>
      ["AVAILABLE", "BUSY", "ON_BREAK"].includes(o.operatorStatus),
    ).length,
    availableOperators: demoOperators.filter(
      (o) => o.operatorStatus === "AVAILABLE" && o.isAvailable,
    ).length,
    busyOperators: demoOperators.filter((o) => o.operatorStatus === "BUSY").length,
    offlineOperators: demoOperators.filter((o) => o.operatorStatus === "OFFLINE").length,
    onBreakOperators: demoOperators.filter((o) => o.operatorStatus === "ON_BREAK").length,
    trainingOperators: demoOperators.filter((o) => o.operatorStatus === "TRAINING").length,
    suspendedOperators: demoOperators.filter((o) => o.operatorStatus === "SUSPENDED").length,
    inactiveOperators: demoOperators.filter((o) => o.operatorStatus === "INACTIVE").length,
    activeAssistanceSessions: demoOperators.filter((o) => o.activeSessionId).length,
    completedSessionsToday: 8,
    missedAssistanceRequests: 1,
    avgResponseSeconds: 22,
    capacityUtilization: 25,
    byCity: [
      { city: "Bengaluru", count: 2 },
      { city: "Hyderabad", count: 1 },
      { city: "Chennai", count: 1 },
    ],
    byShift: [
      { shift: "MORNING", count: 1 },
      { shift: "EVENING", count: 1 },
      { shift: "NIGHT", count: 1 },
      { shift: "FLEXIBLE", count: 1 },
    ],
  };
  return withMode({ stats });
}

export async function getSafetyOperator(operatorId: string): Promise<SafetyOperatorDetail> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperatorDetail>(`/admin/safety-operators/${operatorId}`);
  }
  await delay();
  const op = demoOperators.find((o) => o.id === operatorId);
  if (!op) throw new ApiError("DEMO: operator not found", 404);
  return {
    ...op,
    emergencyContactName: "Demo Contact",
    emergencyContactPhone: "+919999000000",
    performance: {
      operatorId: op.id,
      from: new Date(Date.now() - 7 * 86400000).toISOString(),
      to: new Date().toISOString(),
      assigned: op.sessionsToday ?? 0,
      accepted: op.sessionsToday ?? 0,
      completed: Math.max(0, (op.sessionsToday ?? 0) - 1),
      escalated: 0,
      missed: 0,
      completionRate: 85,
      escalationRate: 0,
      missedRate: 0,
      avgResponseSeconds: op.avgResponseSeconds ?? null,
      avgHandleSeconds: 420,
      seriesByDay: [],
    },
    recentAudit: [],
  };
}

export async function getSafetyOperatorPerformance(
  operatorId: string,
  range: "today" | "7d" | "30d" = "7d",
): Promise<SafetyOperatorPerformance> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperatorPerformance>(
      `/admin/safety-operators/${operatorId}/performance?range=${range}`,
    );
  }
  const detail = await getSafetyOperator(operatorId);
  return detail.performance;
}

export async function getSafetyOperatorAudit(
  operatorId: string,
): Promise<SafetyOperatorAuditEvent[]> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperatorAuditEvent[]>(`/admin/safety-operators/${operatorId}/audit`);
  }
  return [];
}

export async function createSafetyOperator(input: {
  userId: string;
  displayName: string;
  phone: string;
  email?: string;
  city?: string;
  department?: string;
  shift?: SafetyOperatorShift;
  avatarUrl?: string;
  isAvailable?: boolean;
  maxConcurrentSessions?: number;
  canHandleAssistance?: boolean;
  canHandleSos?: boolean;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>("/admin/safety-operators", {
      method: "POST",
      body: input,
    });
  }
  await delay();
  const op: SafetyOperator = {
    id: `demo-op-${Date.now()}`,
    userId: input.userId,
    operatorCode: `OP-D${String(Date.now()).slice(-5)}`,
    displayName: input.displayName,
    phone: input.phone,
    email: input.email ?? null,
    city: input.city ?? null,
    department: input.department ?? "Safety Desk",
    shift: input.shift ?? "FLEXIBLE",
    avatarUrl: input.avatarUrl ?? null,
    operatorStatus: input.isAvailable ? "AVAILABLE" : "OFFLINE",
    isAvailable: input.isAvailable ?? false,
    maxConcurrentSessions: input.maxConcurrentSessions ?? 1,
    activeSessionCount: 0,
    remainingCapacity: input.maxConcurrentSessions ?? 1,
    activeSessionId: null,
    lastActiveAt: new Date().toISOString(),
    canHandleAssistance: input.canHandleAssistance ?? true,
    canHandleSos: input.canHandleSos ?? false,
    sessionsToday: 0,
  };
  demoOperators = [...demoOperators, op];
  return op;
}

export async function updateSafetyOperator(
  operatorId: string,
  patch: Partial<SafetyOperator> & {
    supervisorOverride?: boolean;
    reason?: string;
  },
): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>(`/admin/safety-operators/${operatorId}`, {
      method: "PATCH",
      body: patch,
    });
  }
  await delay();
  const op = demoOperators.find((o) => o.id === operatorId);
  if (!op) throw new ApiError("DEMO: operator not found", 404);
  Object.assign(op, patch);
  if (patch.isAvailable !== undefined && !patch.operatorStatus) {
    op.operatorStatus = patch.isAvailable ? "AVAILABLE" : "OFFLINE";
  }
  demoOperators = [...demoOperators];
  return { ...op };
}

export async function setSafetyOperatorStatus(
  operatorId: string,
  body: {
    operatorStatus: SafetyOperatorStatus;
    reason?: string;
    suspendedUntil?: string;
    supervisorOverride?: boolean;
  },
): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>(`/admin/safety-operators/${operatorId}/status`, {
      method: "POST",
      body,
    });
  }
  return updateSafetyOperator(operatorId, body);
}

export async function suspendSafetyOperator(
  operatorId: string,
  body: { reason: string; suspendedUntil?: string; supervisorOverride?: boolean },
): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>(`/admin/safety-operators/${operatorId}/suspend`, {
      method: "POST",
      body,
    });
  }
  return updateSafetyOperator(operatorId, {
    operatorStatus: "SUSPENDED",
    isAvailable: false,
    suspensionReason: body.reason,
  });
}

export async function reactivateSafetyOperator(
  operatorId: string,
  reason?: string,
): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>(`/admin/safety-operators/${operatorId}/reactivate`, {
      method: "POST",
      body: { reason },
    });
  }
  return updateSafetyOperator(operatorId, {
    operatorStatus: "OFFLINE",
    isAvailable: false,
    suspensionReason: null,
  });
}

export async function assignSafetyOperatorShift(
  operatorId: string,
  body: {
    shift: SafetyOperatorShift;
    shiftStartsAt?: string | null;
    shiftEndsAt?: string | null;
    reason?: string;
  },
): Promise<SafetyOperator> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyOperator>(`/admin/safety-operators/${operatorId}/shift`, {
      method: "POST",
      body,
    });
  }
  return updateSafetyOperator(operatorId, body);
}
