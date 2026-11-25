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
  SafetyAssistanceSession,
  SafetyAssistanceStats,
  SafetyAssistanceStatus,
  SafetyOperator,
  SafetyPilotLocationResult,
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
    displayName: "Ananya Rao",
    phone: "+919876501001",
    avatarUrl: null,
    operatorStatus: "AVAILABLE",
    isAvailable: true,
    activeSessionId: null,
  },
  {
    id: "demo-op-2",
    userId: "demo-user-op-2",
    displayName: "Karthik Iyer",
    phone: "+919876501002",
    avatarUrl: null,
    operatorStatus: "BUSY",
    isAvailable: true,
    activeSessionId: "demo-session-2",
  },
  {
    id: "demo-op-3",
    userId: "demo-user-op-3",
    displayName: "Meera Shah",
    phone: "+919876501003",
    avatarUrl: null,
    operatorStatus: "OFFLINE",
    isAvailable: false,
    activeSessionId: null,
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
    requestedAt: isoMinutesAgo(3),
    assignedAt: null,
    callInitiatedAt: null,
    callConnectedAt: null,
    callEndedAt: null,
    closedAt: null,
    closedReason: null,
    operator: null,
    call: null,
    ride: {
      rideNumber: "HYD-88421",
      status: "IN_PROGRESS",
      mode: "standard",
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
  voiceProvider: "development",
  voiceProductionReady: false,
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

export async function listActiveAssistanceSessions(): Promise<{
  sessions: SafetyAssistanceSession[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    // Single list call — filter active statuses client-side (avoids N parallel GETs).
    const sessions = await apiRequest<SafetyAssistanceSession[]>(
      "/admin/safety-assistance?limit=100",
    );
    return withMode({
      sessions: sessions.filter((s) => ACTIVE_STATUSES.includes(s.status)),
    });
  }
  await delay();
  return withMode({
    sessions: demoSessions.filter((s) => ACTIVE_STATUSES.includes(s.status)),
  });
}

export async function listAssistanceHistory(limit = 50): Promise<{
  sessions: SafetyAssistanceSession[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    const sessions = await apiRequest<SafetyAssistanceSession[]>(
      `/admin/safety-assistance?limit=${limit}`,
    );
    return withMode({
      sessions: sessions.filter((s) => HISTORY_STATUSES.includes(s.status)),
    });
  }
  await delay();
  return withMode({
    sessions: demoSessions.filter((s) => HISTORY_STATUSES.includes(s.status)),
  });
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
): Promise<{ ok: true }> {
  if (isLiveApiEnabled()) {
    await apiRequest(`/admin/safety-assistance/${sessionId}/notes`, {
      method: "POST",
      body: { note },
    });
    return { ok: true };
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  void note;
  return { ok: true };
}

export async function endAssistanceSession(
  sessionId: string,
  reason?: SafetyAssistanceClosedReason,
): Promise<SafetyAssistanceSession> {
  if (isLiveApiEnabled()) {
    return apiRequest<SafetyAssistanceSession>(`/admin/safety-assistance/${sessionId}/end`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }
  await delay();
  const session = demoSessions.find((s) => s.id === sessionId);
  if (!session) throw new ApiError("DEMO: session not found", 404);
  session.status = "COMPLETED";
  session.closedAt = new Date().toISOString();
  session.closedReason = reason ?? "OPERATOR_ENDED";
  session.callEndedAt = session.callEndedAt ?? new Date().toISOString();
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

export async function listSafetyOperators(): Promise<{
  operators: SafetyOperator[];
  mode: DataMode;
  isDemo: boolean;
}> {
  if (isLiveApiEnabled()) {
    const operators = await apiRequest<SafetyOperator[]>("/admin/safety-operators");
    return withMode({ operators });
  }
  await delay();
  return withMode({ operators: demoOperators.map((o) => ({ ...o })) });
}

export async function createSafetyOperator(input: {
  userId: string;
  displayName: string;
  phone: string;
  avatarUrl?: string;
  isAvailable?: boolean;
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
    displayName: input.displayName,
    phone: input.phone,
    avatarUrl: input.avatarUrl ?? null,
    operatorStatus: input.isAvailable ? "AVAILABLE" : "OFFLINE",
    isAvailable: input.isAvailable ?? false,
    activeSessionId: null,
  };
  demoOperators = [...demoOperators, op];
  return op;
}

export async function updateSafetyOperator(
  operatorId: string,
  patch: { isAvailable?: boolean; displayName?: string; phone?: string },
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
  if (patch.displayName !== undefined) op.displayName = patch.displayName;
  if (patch.phone !== undefined) op.phone = patch.phone;
  if (patch.isAvailable !== undefined) {
    op.isAvailable = patch.isAvailable;
    op.operatorStatus = patch.isAvailable ? "AVAILABLE" : "OFFLINE";
  }
  demoOperators = [...demoOperators];
  return { ...op };
}
