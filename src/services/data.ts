import {
  findCityForLatLng,
  opsCityQueryValue,
  type OpsCitySelection,
} from "@/config/cities";
import { env } from "@/config/env";
import { ALL_ZONES_ID, OPERATIONAL_ZONES, type ZoneSelectionId } from "@/config/zones";
import { resolveDateRange } from "@/lib/date-range";
import { resolveRideActivitySeries } from "@/lib/ride-activity";
import type {
  AdminNotification,
  AdminUser,
  AuditLog,
  CmsBanner,
  Customer,
  DashboardCharts,
  DashboardKpis,
  DataMode,
  DateRangePreset,
  LiveOperationsSnapshot,
  LivePilotPin,
  LocationAlertTrigger,
  OutboundNotification,
  Pilot,
  PromoCode,
  ReportingDateRange,
  Ride,
  RideTimelineEvent,
  SosIncident,
  SupportTicket,
  Transaction,
  Vehicle,
} from "@/types";
import { ApiError } from "@/lib/api-client";
import {
  mapBackendCustomer,
  mapBackendPayment,
  mapBackendPilot,
  mapBackendRide,
} from "./admin-live-mappers";
import { buildLocationAlertBundle } from "./location-notifications";
import {
  demoAdmins,
  demoAuditLogs,
  demoBanners,
  demoCustomers,
  demoIncidents,
  demoKpis,
  demoNotifications,
  demoPilots,
  demoPromos,
  demoRides,
  demoTickets,
  demoTransactions,
  demoVehicles,
  operationalEvents,
  rideActivitySeries,
} from "./mock-data";

function isLiveAdminDataEnabled(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

const LIVE_RIDE_STATUSES = new Set(["searching", "assigned", "arrived", "in_progress"]);

/** In-memory outbound queue for the notifications composer / auto alerts demo. */
const outboundNotifications: OutboundNotification[] = [];

const delay = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms));

export function getDataMode(): DataMode {
  if (env.hasBackend) return "live";
  return "demo";
}

type DashboardOperationalEvent = {
  id: string;
  title: string;
  at: string;
  tone: "info" | "warning" | "danger" | "success";
};

function mapDashboardEvents(
  events:
    | Array<{
        id: string;
        title: string;
        createdAt: string;
        severity?: string;
      }>
    | undefined,
): DashboardOperationalEvent[] {
  return (events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    at: e.createdAt,
    tone:
      e.severity === "critical"
        ? "danger"
        : e.severity === "warning"
          ? "warning"
          : "info",
  }));
}

export async function getDashboard(options?: {
  period?: ReportingDateRange;
  preset?: DateRangePreset;
  from?: string;
  to?: string;
  cityId?: OpsCitySelection;
}) {
  const period =
    options?.period ??
    resolveDateRange(options?.preset ?? "today", {
      from: options?.from,
      to: options?.to,
    });

  const mode = getDataMode();

  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({
      from: period.from,
      to: period.to,
    });
    const cityParam = opsCityQueryValue(options?.cityId ?? "all");
    if (cityParam) params.set("cityId", cityParam);
    const live = await apiRequest<{
      kpis?: Partial<DashboardKpis> & Record<string, number>;
      charts?: DashboardCharts;
      ridesToday?: number;
      activePilots?: number;
      openSos?: number;
      pendingPayments?: number;
      commissionToday?: number;
      events?: Array<{
        id: string;
        title: string;
        createdAt: string;
        severity?: string;
      }>;
      fleetAttention?: { pendingVehicles: number; unassignedVehicles: number };
    }>(`/admin/dashboard?${params}`);

    const k = live.kpis ?? {};
    const kpis: DashboardKpis = {
      ridesToday: Number(k.ridesToday ?? live.ridesToday ?? 0),
      activeRides: Number(k.activeRides ?? 0),
      searchingRides: Number(k.searchingRides ?? 0),
      scheduledRides: Number(k.scheduledRides ?? 0),
      completedRides: Number(k.completedRides ?? k.completedRidesToday ?? 0),
      cancelledRides: Number(k.cancelledRides ?? k.cancelledRidesToday ?? 0),
      completedRidesToday: Number(k.completedRidesToday ?? 0),
      cancelledRidesToday: Number(k.cancelledRidesToday ?? 0),
      onlinePilots: Number(k.onlinePilots ?? live.activePilots ?? 0),
      offlinePilots: Number(k.offlinePilots ?? 0),
      busyPilots: Number(k.busyPilots ?? 0),
      totalPilots: Number(k.totalPilots ?? 0),
      approvedPilots: Number(k.approvedPilots ?? 0),
      totalCustomers: Number(k.totalCustomers ?? 0),
      activeCustomers: Number(k.activeCustomers ?? 0),
      registeredCustomers: Number(k.registeredCustomers ?? k.totalCustomers ?? 0),
      grossBookingValueInr: Number(k.grossBookingValueInr ?? k.revenueToday ?? 0),
      flytCommission: Number(k.flytCommission ?? k.commissionToday ?? live.commissionToday ?? 0),
      pilotEarnings: Number(k.pilotEarnings ?? 0),
      pendingPayments: Number(k.pendingPayments ?? live.pendingPayments ?? 0),
      pilotPayoutsPendingInr: Number(k.pendingPayouts ?? k.pilotPayoutsPendingInr ?? 0),
      openSos: Number(k.openSos ?? k.activeSosIncidents ?? live.openSos ?? 0),
      pendingPilotVerifications: Number(k.pendingPilotVerifications ?? 0),
    };

    const charts = live.charts;
    // Bucket hourly demand into the dashboard's 2-hour chart windows.
    const activityBuckets = new Map<string, number>();
    for (const h of charts?.demandByHour ?? []) {
      const start = Math.floor(h.hour / 2) * 2;
      const key = String(start).padStart(2, "0");
      activityBuckets.set(key, (activityBuckets.get(key) ?? 0) + h.rides);
    }
    const activity = ["00", "02", "04", "06", "08", "10", "12", "14", "16", "18", "20", "22"].map(
      (hour) => ({ hour, rides: activityBuckets.get(hour) ?? 0 }),
    );

    const [recentRides, pendingApprovals, criticalAlerts, fleetLists] = await Promise.all([
      listRides({ cityId: options?.cityId }),
      listPilots({ verification: "pending" }),
      loadLiveCriticalSosAlerts(),
      listVehicles({}),
    ]);

    const pendingVehicles = fleetLists.filter((v) =>
      ["pending", "under_review", "needs_correction"].includes(v.verification),
    );
    const unassignedVehicles = fleetLists.filter((v) => !v.pilotId);

    return {
      mode: "live" as DataMode,
      isDemo: false,
      period,
      kpis,
      charts,
      activity,
      events: mapDashboardEvents(live.events),
      recentRides: recentRides.slice(0, 8),
      pendingApprovals: pendingApprovals.slice(0, 8),
      criticalAlerts,
      pendingVehicles,
      unassignedVehicles,
    };
  }

  await delay();
  const { activity, isDemo } = resolveRideActivitySeries({
    rides: demoRides,
    period,
    demoSeries: rideActivitySeries,
    forceDemo: mode === "demo",
  });

  return {
    mode,
    isDemo,
    period,
    kpis: demoKpis as DashboardKpis,
    charts: undefined as DashboardCharts | undefined,
    activity,
    events: operationalEvents,
    recentRides: demoRides.slice(0, 8),
    pendingApprovals: demoPilots.filter((p) =>
      ["pending", "under_review", "needs_correction"].includes(p.verification),
    ),
    criticalAlerts: demoIncidents.filter((i) => i.status !== "resolved"),
    pendingVehicles: demoVehicles.filter((v) =>
      ["pending", "under_review", "needs_correction"].includes(v.verification),
    ),
    unassignedVehicles: demoVehicles.filter((v) => !v.pilotId),
  };
}

async function loadLiveCriticalSosAlerts(): Promise<SosIncident[]> {
  const { listSosIncidents } = await import("@/services/sos");
  const { items } = await listSosIncidents({ limit: 20 });
  const open = items.filter(
    (i) => !["RESOLVED", "CLOSED", "CANCELLED", "FALSE_ALARM"].includes(i.status),
  );
  return open.slice(0, 8).map((item) => {
    const lat = item.lastLatitude;
    const lng = item.lastLongitude;
    const city =
      lat != null && lng != null
        ? (findCityForLatLng(lat, lng)?.name ?? "Unknown location")
        : "Unknown location";
    const severityRaw = item.severity.toLowerCase();
    const severity = (
      ["low", "medium", "high", "critical"].includes(severityRaw) ? severityRaw : "high"
    ) as SosIncident["severity"];
    return {
      id: item.id,
      rideId: item.rideId ?? "",
      reporter: item.triggeredByRole === "PILOT" ? "pilot" : "customer",
      reporterName: item.customer?.name ?? item.pilot?.name ?? item.incidentNumber,
      pilotName: item.pilot?.name ?? "—",
      severity,
      status: "open",
      city,
      zoneId: null,
      summary: `${item.incidentNumber} · ${item.status.replaceAll("_", " ")}`,
      openedAt: item.triggerTime,
      updatedAt: item.triggerTime,
    };
  });
}

export async function listRides(filters?: {
  q?: string;
  status?: string;
  category?: string;
  mode?: string;
  zoneId?: string;
  assignment?: string;
  payment?: string;
  rideType?: string;
  cityId?: OpsCitySelection;
}): Promise<Ride[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({ limit: "100", page: "1" });
    const cityParam = opsCityQueryValue(filters?.cityId ?? "all");
    if (cityParam) params.set("cityId", cityParam);
    if (filters?.status && filters.status !== "all") {
      params.set("status", filters.status.toUpperCase());
    }
    if (filters?.rideType && filters.rideType !== "all") {
      params.set("rideType", filters.rideType.toUpperCase());
    }
    if (filters?.mode && filters.mode !== "all") {
      params.set("mode", filters.mode.toUpperCase());
    }
    if (filters?.q) params.set("q", filters.q);
    const live = await apiRequest<{ items: unknown[] }>(`/admin/rides?${params}`);
    let rows = (live.items ?? []).map((row) => mapBackendRide(row as never));
    if (filters?.category && filters.category !== "all") {
      rows = rows.filter((r) => r.vehicleCategory === filters.category);
    }
    if (filters?.zoneId && filters.zoneId !== "all") {
      rows = rows.filter((r) => r.zoneId === filters.zoneId);
    }
    if (filters?.assignment === "assigned") {
      rows = rows.filter((r) => Boolean(r.pilotId));
    } else if (filters?.assignment === "unassigned") {
      rows = rows.filter((r) => !r.pilotId);
    }
    if (filters?.payment && filters.payment !== "all") {
      rows = rows.filter((r) => r.paymentStatus === filters.payment);
    }
    return rows;
  }

  await delay();
  let rows = [...demoRides];
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.pilotName?.toLowerCase().includes(q) ?? false),
    );
  }
  if (filters?.status && filters.status !== "all") {
    rows = rows.filter((r) => r.status === filters.status);
  }
  if (filters?.category && filters.category !== "all") {
    rows = rows.filter((r) => r.vehicleCategory === filters.category);
  }
  if (filters?.mode && filters.mode !== "all") {
    rows = rows.filter((r) => r.mode === filters.mode);
  }
  if (filters?.zoneId && filters.zoneId !== "all") {
    rows = rows.filter((r) => r.zoneId === filters.zoneId);
  }
  if (filters?.assignment === "assigned") {
    rows = rows.filter((r) => Boolean(r.pilotId));
  } else if (filters?.assignment === "unassigned") {
    rows = rows.filter((r) => !r.pilotId);
  }
  if (filters?.payment && filters.payment !== "all") {
    rows = rows.filter((r) => r.paymentStatus === filters.payment);
  }
  if (filters?.rideType && filters.rideType !== "all") {
    rows = rows.filter((r) => r.rideType === filters.rideType);
  }
  return rows;
}

export async function getScheduleSettings(): Promise<Record<string, unknown> | null> {
  if (!isLiveAdminDataEnabled()) return null;
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<Record<string, unknown>>("/admin/schedule-settings");
}

export async function updateScheduleSettings(
  patch: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (!isLiveAdminDataEnabled()) return null;
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<Record<string, unknown>>("/admin/schedule-settings", {
    method: "PATCH",
    body: patch,
  });
}

export async function getRide(id: string): Promise<Ride | null> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    try {
      const live = await apiRequest<unknown>(`/admin/rides/${id}`);
      return mapBackendRide(live as never);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  await delay();
  return demoRides.find((r) => r.id === id) ?? null;
}

export async function getRideTimeline(id: string): Promise<RideTimelineEvent[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const live = await apiRequest<{
      events?: Array<{
        id: string;
        type: string;
        createdAt: string;
        payload?: unknown;
      }>;
    }>(`/admin/rides/${id}`);
    return (live.events ?? []).map((e) => ({
      id: e.id,
      label: e.type.replaceAll("_", " "),
      at: e.createdAt,
      detail:
        e.payload && typeof e.payload === "object"
          ? JSON.stringify(e.payload).slice(0, 160)
          : undefined,
    }));
  }

  await delay();
  const ride = demoRides.find((r) => r.id === id);
  if (!ride) return [];
  const events: RideTimelineEvent[] = [
    { id: "1", label: "Ride requested", at: ride.requestedAt, detail: ride.pickup },
  ];
  if (ride.pilotName) {
    events.push({
      id: "2",
      label: "Pilot assigned",
      at: ride.requestedAt,
      detail: ride.pilotName,
    });
  }
  if (["arrived", "in_progress", "completed"].includes(ride.status)) {
    events.push({ id: "3", label: "Pilot arrived", at: ride.requestedAt });
  }
  if (["in_progress", "completed"].includes(ride.status)) {
    events.push({ id: "4", label: "Trip started", at: ride.requestedAt });
  }
  if (ride.status === "completed" && ride.completedAt) {
    events.push({
      id: "5",
      label: "Trip completed",
      at: ride.completedAt,
      detail: ride.destination,
    });
  }
  if (ride.status === "cancelled") {
    events.push({ id: "6", label: "Ride cancelled", at: ride.requestedAt });
  }
  return events;
}

export async function listCustomers(filters?: {
  q?: string;
  zoneId?: string;
}): Promise<Customer[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({ limit: "100", page: "1" });
    if (filters?.q) params.set("q", filters.q);
    const live = await apiRequest<{ items: unknown[] }>(`/admin/customers?${params}`);
    let rows = (live.items ?? []).map((row) => mapBackendCustomer(row as never));
    if (filters?.zoneId && filters.zoneId !== "all") {
      rows = rows.filter((c) => c.zoneId === filters.zoneId);
    }
    return rows;
  }

  await delay();
  let rows = [...demoCustomers];
  if (filters?.q) {
    const query = filters.q.toLowerCase();
    rows = rows.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.email.toLowerCase().includes(query) ||
        c.phone.includes(query) ||
        c.id.toLowerCase().includes(query),
    );
  }
  if (filters?.zoneId && filters.zoneId !== "all") {
    rows = rows.filter((c) => c.zoneId === filters.zoneId);
  }
  return rows;
}

export async function getCustomer(id: string): Promise<Customer | null> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    try {
      const live = await apiRequest<BackendCustomerDetail>(`/admin/customers/${id}`);
      return mapBackendCustomer(live as never);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  await delay();
  return demoCustomers.find((c) => c.id === id) ?? null;
}

type BackendCustomerDetail = {
  id: string;
  recentRides?: unknown[];
  scheduledRides?: unknown[];
  payments?: unknown[];
  sosIncidents?: unknown[];
  stats?: Customer["totalRides"] extends number ? Record<string, number> : never;
};

export async function getCustomerDetailBundle(id: string) {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const live = await apiRequest<{
      id: string;
      firstName?: string | null;
      lastName?: string | null;
      user?: { phone?: string | null; email?: string | null; status?: string | null };
      createdAt?: string;
      stats?: {
        totalRides?: number;
        completedRides?: number;
        cancelledRides?: number;
        lifetimeSpending?: number;
      };
      recentRides?: unknown[];
      scheduledRides?: unknown[];
      payments?: unknown[];
      sosIncidents?: unknown[];
      modeEligibilities?: unknown[];
      savedPlaces?: unknown[];
    }>(`/admin/customers/${id}`);

    return {
      customer: mapBackendCustomer(live as never),
      rides: (live.recentRides ?? []).map((r) => mapBackendRide(r as never)),
      scheduledRides: (live.scheduledRides ?? []).map((r) => mapBackendRide(r as never)),
      payments: (live.payments ?? []).map((p) => mapBackendPayment(p as never)),
      sosIncidents: live.sosIncidents ?? [],
      stats: live.stats,
      modeEligibilities: live.modeEligibilities ?? [],
      savedPlaces: live.savedPlaces ?? [],
    };
  }

  const customer = await getCustomer(id);
  const rides = (await listRides()).filter((r) => r.customerId === id);
  return {
    customer,
    rides,
    scheduledRides: rides.filter((r) => r.rideType === "scheduled"),
    payments: [] as Transaction[],
    sosIncidents: [] as unknown[],
    stats: undefined,
    modeEligibilities: [],
    savedPlaces: [],
  };
}

export async function setCustomerStatus(
  customerId: string,
  status: "ACTIVE" | "SUSPENDED",
  reason?: string,
) {
  if (!isLiveAdminDataEnabled()) {
    throw new ApiError("Customer status changes require live backend mode", 400, "DEMO_ONLY");
  }
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest(`/admin/customers/${customerId}/status`, {
    method: "PATCH",
    body: { status, reason },
  });
}

export async function listPilots(filters?: {
  q?: string;
  verification?: string;
}): Promise<Pilot[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({ limit: "100", page: "1" });
    if (filters?.q) params.set("q", filters.q);
    if (filters?.verification && filters.verification !== "all") {
      const verificationMap: Record<string, string> = {
        pending: "PENDING",
        under_review: "PENDING",
        approved: "APPROVED",
        rejected: "REJECTED",
        needs_correction: "PENDING",
      };
      params.set("verification", verificationMap[filters.verification] ?? filters.verification.toUpperCase());
    }
    const live = await apiRequest<{ items: unknown[] }>(`/admin/pilots?${params}`);
    return (live.items ?? []).map((row) => mapBackendPilot(row as never));
  }

  await delay();
  let rows = [...demoPilots];
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.phone.includes(q),
    );
  }
  if (filters?.verification && filters.verification !== "all") {
    rows = rows.filter((p) => p.verification === filters.verification);
  }
  return rows;
}

export async function getPilot(id: string): Promise<Pilot | null> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    try {
      const live = await apiRequest<unknown>(`/admin/pilots/${id}`);
      return mapBackendPilot(live as never);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  await delay();
  return demoPilots.find((p) => p.id === id) ?? null;
}

function mapLivePilotDocument(doc: {
  id?: string;
  type?: string;
  status?: string;
  fileName?: string | null;
  mimeType?: string | null;
  createdAt?: string;
  expiresAt?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  viewPath?: string | null;
  hasFile?: boolean;
  storedFileId?: string | null;
}): import("@/types").PilotDocumentRecord {
  const typeRaw = (doc.type ?? "OTHER").toUpperCase();
  const typeMap: Record<string, import("@/types").PilotDocumentTypeId> = {
    DRIVING_LICENSE: "driving_licence",
    AADHAAR: "identity_kyc",
    PAN: "identity_kyc",
    VEHICLE_RC: "registration_certificate",
    VEHICLE_INSURANCE: "vehicle_insurance",
    VEHICLE_PERMIT: "commercial_permit",
    PROFILE_PHOTO: "identity_kyc",
    OTHER: "identity_kyc",
  };
  const statusRaw = (doc.status ?? "PENDING").toUpperCase();
  let status: import("@/types").PilotDocumentStatus = "uploaded";
  if (statusRaw === "APPROVED") status = "verified";
  else if (statusRaw === "REJECTED") status = "rejected";
  else if (statusRaw === "EXPIRED") status = "expired";
  else if (statusRaw === "PENDING") status = "under_review";

  return {
    id: doc.id,
    type: typeMap[typeRaw] ?? "other",
    status,
    fileName: doc.fileName ?? undefined,
    mimeType: doc.mimeType ?? undefined,
    uploadedAt: doc.createdAt,
    expiryDate: doc.expiresAt ?? undefined,
    reviewedAt: doc.reviewedAt ?? undefined,
    rejectionReason: doc.rejectionReason ?? undefined,
    viewPath: doc.viewPath,
    hasFile: doc.hasFile,
    storedFileId: doc.storedFileId ?? null,
  };
}

/** Authorized, audited access to a pilot document — returns a short-lived SAS URL (Azure) or legacy path. */
export async function getPilotDocumentAccess(pilotId: string, documentId: string) {
  if (!isLiveAdminDataEnabled()) throw new ApiError("Document preview requires live backend mode", 400, "DEMO_ONLY");
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<{ url?: string; accessUrl?: string; viewPath?: string | null; mimeType?: string; fileName?: string; expiresInSeconds?: number }>(
    `/admin/pilots/${pilotId}/documents/${documentId}`,
  );
}

/** Short-lived read URL for any StoredFile (customer media / vehicle photos), after admin authorization. */
export async function getStoredFileAccess(fileId: string, purpose: "view" | "download" = "view") {
  if (!isLiveAdminDataEnabled()) throw new ApiError("File preview requires live backend mode", 400, "DEMO_ONLY");
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<{ url: string; expiresInSeconds: number; mimeType: string; fileName: string }>(
    `/storage/files/${fileId}/access?purpose=${purpose}`,
  );
}

export async function getCustomerMedia(customerId: string) {
  if (!isLiveAdminDataEnabled()) throw new ApiError("Customer media requires live backend mode", 400, "DEMO_ONLY");
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<{ customerId: string; files: import("@/types").StoredFileRecord[] }>(
    `/admin/customers/${customerId}/media`,
  );
}

export async function getPilotMedia(pilotId: string) {
  if (!isLiveAdminDataEnabled()) throw new ApiError("Pilot media requires live backend mode", 400, "DEMO_ONLY");
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest<{
    documents: Array<{ id: string; storedFileId?: string | null; type: string; status: string; fileName: string; mimeType: string; uploadedAt: string; rejectionReason?: string | null }>;
    vehiclePhotos: import("@/types").StoredFileRecord[];
  }>(`/admin/pilots/${pilotId}/documents`);
}

export async function getPilotDetailBundle(id: string) {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const live = await apiRequest<{
      id: string;
      recentRides?: unknown[];
      documents?: Array<{
        id?: string;
        type?: string;
        status?: string;
        fileName?: string | null;
        mimeType?: string | null;
        createdAt?: string;
        expiresAt?: string | null;
        reviewedAt?: string | null;
        rejectionReason?: string | null;
        viewPath?: string | null;
        hasFile?: boolean;
        storedFileId?: string | null;
      }>;
      vehicles?: unknown[];
      location?: unknown;
      stats?: Record<string, number>;
      verification?: { status?: string | null } | null;
      sheEligible?: boolean;
    }>(`/admin/pilots/${id}`);

    const pilot = mapBackendPilot(live as never);
    const liveDocs = (live.documents ?? []).map(mapLivePilotDocument);
    if (liveDocs.length > 0) {
      pilot.onboarding = {
        ...pilot.onboarding,
        documents: liveDocs,
      };
      pilot.documentsMissing = liveDocs
        .filter((d) => d.status === "missing" || d.status === "rejected" || d.status === "expired")
        .map((d) => d.type);
    }

    return {
      pilot,
      rides: (live.recentRides ?? []).map((r) => mapBackendRide(r as never)),
      documents: liveDocs,
      vehicles: live.vehicles ?? [],
      location: live.location,
      stats: live.stats,
      sheEligible: live.sheEligible ?? false,
      raw: live,
    };
  }

  const pilot = await getPilot(id);
  const rides = (await listRides()).filter((r) => r.pilotId === id);
  return {
    pilot,
    rides,
    documents: [],
    vehicles: [],
    location: null,
    stats: undefined,
    sheEligible: false,
    raw: null,
  };
}

export async function approvePilot(pilotId: string, notes?: string) {
  if (!isLiveAdminDataEnabled()) {
    throw new ApiError("Pilot approval requires live backend mode", 400, "DEMO_ONLY");
  }
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest(`/admin/pilots/${pilotId}/approve`, {
    method: "POST",
    body: { notes },
  });
}

export async function rejectPilot(pilotId: string, reason: string) {
  if (!isLiveAdminDataEnabled()) {
    throw new ApiError("Pilot rejection requires live backend mode", 400, "DEMO_ONLY");
  }
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest(`/admin/pilots/${pilotId}/reject`, {
    method: "POST",
    body: { reason },
  });
}

export async function setPilotStatus(
  pilotId: string,
  status: "ACTIVE" | "SUSPENDED" | "INACTIVE",
  reason?: string,
) {
  if (!isLiveAdminDataEnabled()) {
    throw new ApiError("Pilot status changes require live backend mode", 400, "DEMO_ONLY");
  }
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest(`/admin/pilots/${pilotId}/status`, {
    method: "PATCH",
    body: { status, reason },
  });
}

export async function listVehicles(filters?: {
  q?: string;
  verification?: string;
  category?: string;
  assignment?: string;
}): Promise<Vehicle[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const { mapBackendVehicle, vehicleStatusFromVerification } = await import(
      "@/services/admin-live-mappers"
    );
    const params = new URLSearchParams({ limit: "100", page: "1" });
    if (filters?.q?.trim()) params.set("q", filters.q.trim());
    if (filters?.category && filters.category !== "all") {
      params.set("category", filters.category);
    }
    if (filters?.verification && filters.verification !== "all") {
      params.set(
        "status",
        vehicleStatusFromVerification(filters.verification as never),
      );
    }
    const live = await apiRequest<{ items: unknown[] }>(`/admin/vehicles?${params}`);
    let rows = (live.items ?? []).map((row) => mapBackendVehicle(row as never));
    // Backend vehicles always have a pilotId; keep filter for demo parity.
    if (filters?.assignment === "assigned") {
      rows = rows.filter((v) => Boolean(v.pilotId));
    } else if (filters?.assignment === "unassigned") {
      rows = rows.filter((v) => !v.pilotId);
    }
    return rows;
  }
  await delay();
  let rows = [...demoVehicles];
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (v) =>
        v.id.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        v.make.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.city.toLowerCase().includes(q) ||
        (v.pilotName?.toLowerCase().includes(q) ?? false),
    );
  }
  if (filters?.verification && filters.verification !== "all") {
    rows = rows.filter((v) => v.verification === filters.verification);
  }
  if (filters?.category && filters.category !== "all") {
    rows = rows.filter((v) => v.category === filters.category);
  }
  if (filters?.assignment === "assigned") {
    rows = rows.filter((v) => Boolean(v.pilotId));
  } else if (filters?.assignment === "unassigned") {
    rows = rows.filter((v) => !v.pilotId);
  }
  return rows;
}

export type GlobalSearchHit = {
  id: string;
  type: "ride" | "customer" | "pilot" | "vehicle" | "sos";
  title: string;
  subtitle: string;
  href: string;
};

export async function globalSearch(query: string): Promise<GlobalSearchHit[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];

  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const live = await apiRequest<{
      customers?: Array<{
        id: string;
        firstName?: string | null;
        lastName?: string | null;
        user?: { phone?: string | null };
      }>;
      pilots?: Array<{
        id: string;
        firstName?: string | null;
        lastName?: string | null;
        user?: { phone?: string | null };
      }>;
      rides?: Array<{
        id: string;
        rideNumber?: string | null;
        status?: string;
        pickupAddress?: string | null;
        dropAddress?: string | null;
      }>;
      sos?: Array<{
        id: string;
        incidentNumber?: string | null;
        status?: string;
        severity?: string;
      }>;
    }>(`/admin/search?q=${encodeURIComponent(query.trim())}`);

    const hits: GlobalSearchHit[] = [];
    for (const c of live.customers ?? []) {
      const name = [c.firstName, c.lastName].filter(Boolean).join(" ") || "Customer";
      hits.push({
        id: c.id,
        type: "customer",
        title: name,
        subtitle: c.user?.phone ?? c.id,
        href: `/customers/${c.id}`,
      });
    }
    for (const p of live.pilots ?? []) {
      const name = [p.firstName, p.lastName].filter(Boolean).join(" ") || "Pilot";
      hits.push({
        id: p.id,
        type: "pilot",
        title: name,
        subtitle: p.user?.phone ?? p.id,
        href: `/pilots/${p.id}`,
      });
    }
    for (const r of live.rides ?? []) {
      hits.push({
        id: r.id,
        type: "ride",
        title: r.rideNumber ?? r.id,
        subtitle: `${r.status ?? ""} · ${r.pickupAddress ?? "Pickup"} → ${r.dropAddress ?? "Drop"}`,
        href: `/rides/${r.id}`,
      });
    }
    for (const s of live.sos ?? []) {
      hits.push({
        id: s.id,
        type: "sos",
        title: s.incidentNumber ?? s.id,
        subtitle: `${s.status ?? "OPEN"} · ${s.severity ?? ""}`,
        href: `/safety/${s.id}`,
      });
    }
    return hits.slice(0, 40);
  }

  await delay(100);

  const hits: GlobalSearchHit[] = [];

  for (const r of demoRides) {
    if (
      r.id.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      (r.pilotName?.toLowerCase().includes(q) ?? false) ||
      r.pickup.toLowerCase().includes(q) ||
      r.destination.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q)
    ) {
      hits.push({
        id: r.id,
        type: "ride",
        title: r.id,
        subtitle: `${r.customerName} · ${(r.pickup ?? "Pickup").split(",")[0]} → ${(r.destination ?? "Drop").split(",")[0]}`,
        href: `/rides/${r.id}`,
      });
    }
  }

  for (const c of demoCustomers) {
    if (
      c.id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.city.toLowerCase().includes(q)
    ) {
      hits.push({
        id: c.id,
        type: "customer",
        title: c.name,
        subtitle: `${c.id} · ${c.phone} · ${c.city}`,
        href: `/customers/${c.id}`,
      });
    }
  }

  for (const p of demoPilots) {
    if (
      p.id.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.phone.includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q)
    ) {
      hits.push({
        id: p.id,
        type: "pilot",
        title: p.name,
        subtitle: `${p.id} · ${p.city} · ${p.verification.replace(/_/g, " ")}`,
        href: `/pilots/${p.id}`,
      });
    }
  }

  for (const v of demoVehicles) {
    if (
      v.id.toLowerCase().includes(q) ||
      v.plate.toLowerCase().includes(q) ||
      v.make.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.city.toLowerCase().includes(q) ||
      (v.pilotName?.toLowerCase().includes(q) ?? false)
    ) {
      hits.push({
        id: v.id,
        type: "vehicle",
        title: `${v.make} ${v.model}`,
        subtitle: `${v.plate} · ${v.id} · ${v.city}`,
        href: `/vehicles/${v.id}`,
      });
    }
  }

  const order: Record<GlobalSearchHit["type"], number> = {
    ride: 0,
    customer: 1,
    pilot: 2,
    vehicle: 3,
    sos: 4,
  };
  return hits.sort((a, b) => order[a.type] - order[b.type]).slice(0, 12);
}

export async function getVehicle(id: string): Promise<Vehicle | null> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const { mapBackendVehicle } = await import("@/services/admin-live-mappers");
    const live = await apiRequest<unknown>(`/admin/vehicles/${id}`);
    return mapBackendVehicle(live as never);
  }
  await delay();
  return demoVehicles.find((v) => v.id === id) ?? null;
}

export async function setVehicleVerification(
  vehicleId: string,
  verification: import("@/types").VerificationStatus,
  reason?: string,
): Promise<Vehicle> {
  if (!isLiveAdminDataEnabled()) {
    throw new Error("Live backend required to update vehicle status");
  }
  const { apiRequest } = await import("@/lib/api-client");
  const { mapBackendVehicle, vehicleStatusFromVerification } = await import(
    "@/services/admin-live-mappers"
  );
  const live = await apiRequest<unknown>(`/admin/vehicles/${vehicleId}/status`, {
    method: "PATCH",
    body: {
      status: vehicleStatusFromVerification(verification),
      reason,
    },
  });
  return mapBackendVehicle(live as never);
}

export async function listTransactions(): Promise<Transaction[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const live = await apiRequest<{ items: unknown[] }>("/admin/payments?limit=100&page=1");
    return (live.items ?? []).map((row) => mapBackendPayment(row as never));
  }
  await delay();
  return demoTransactions;
}

export async function listIncidents(filters?: {
  zoneId?: string;
  status?: string;
}): Promise<SosIncident[]> {
  await delay();
  let rows = [...demoIncidents];
  if (filters?.zoneId && filters.zoneId !== ALL_ZONES_ID) {
    rows = rows.filter((i) => i.zoneId === filters.zoneId);
  }
  if (filters?.status && filters.status !== "all") {
    rows = rows.filter((i) => i.status === filters.status);
  }
  return rows;
}

export async function getIncident(id: string): Promise<SosIncident | null> {
  await delay();
  return demoIncidents.find((i) => i.id === id) ?? null;
}

/** Zone-filtered live rides + open SOS for city-scoped Live Operations. */
export async function getLiveOperations(
  zoneId: ZoneSelectionId = ALL_ZONES_ID,
  options?: { cityId?: OpsCitySelection },
): Promise<LiveOperationsSnapshot> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const {
      buildByZoneFromRides,
      computeLiveCounts,
      filterPilotsByOpsCity,
      filterRidesByOpsCity,
      filterRidesByZone,
      filterSosByOpsCity,
      filterSosByZone,
    } = await import("@/lib/live-operations");
    const opsCityId = options?.cityId ?? "all";
    const cityParam = opsCityQueryValue(opsCityId);
    const liveUrl = cityParam
      ? `/admin/live-operations?cityId=${encodeURIComponent(cityParam)}`
      : "/admin/live-operations";
    const live = await apiRequest<{
      generatedAt?: string;
      cityId?: string | null;
      counts: {
        activeRides: number;
        searching: number;
        inProgress: number;
        openSos: number;
        onlinePilots?: number;
        busyPilots?: number;
        stalePilotLocations?: number;
      };
      rides: unknown[];
      pilots: Array<{
        id: string;
        firstName?: string | null;
        lastName?: string | null;
        availability?: string;
        cityId?: string | null;
        city?: string | null;
        location?: {
          latitude?: number | null;
          longitude?: number | null;
          recordedAt?: string | null;
          stale?: boolean;
        } | null;
        vehicle?: {
          plateNumber?: string | null;
          category?: { code?: string | null } | null;
        } | null;
        activeRide?: { id?: string; status?: string } | null;
      }>;
      sos: Array<{
        id: string;
        incidentNumber?: string;
        status?: string;
        severity?: string;
        rideId?: string | null;
        createdAt?: string;
        cityId?: string | null;
        city?: string | null;
        state?: string | null;
        lastLatitude?: number | null;
        lastLongitude?: number | null;
        lastLocationAt?: string | null;
        triggerLatitude?: number | null;
        triggerLongitude?: number | null;
        locationStale?: boolean;
      }>;
      byZone?: Array<{
        zoneId: string;
        code?: string;
        name?: string;
        city?: string;
        activeRides: number;
        searching: number;
        inProgress?: number;
        openSos: number;
      }>;
    }>(liveUrl);

    // Backend is authoritative for cityId; still apply defensive FE filter so
    // a Kolkata ride can never render under a Hyderabad-selected view.
    const cityRides = filterRidesByOpsCity(
      (live.rides ?? []).map((r) => mapBackendRide(r as never)),
      opsCityId,
    );
    const activeRides = filterRidesByZone(cityRides, zoneId);

    let pilots: LivePilotPin[] = filterPilotsByOpsCity(
      (live.pilots ?? []).map((p) => {
        const loc = p.location as {
          latitude?: number | null;
          longitude?: number | null;
          heading?: number | null;
          speedMps?: number | null;
          accuracyM?: number | null;
          recordedAt?: string | null;
          stale?: boolean;
        } | null;
        const row = p as typeof p & {
          cityId?: string | null;
          city?: string | null;
        };
        return {
          id: p.id,
          name: [p.firstName, p.lastName].filter(Boolean).join(" ") || "Pilot",
          availability:
            (p.availability ?? "").toUpperCase() === "BUSY"
              ? "busy"
              : (p.availability ?? "").toUpperCase() === "ONLINE"
                ? "online"
                : "offline",
          latitude: loc?.latitude ?? null,
          longitude: loc?.longitude ?? null,
          heading: loc?.heading ?? null,
          speedMps: loc?.speedMps ?? null,
          accuracyM: loc?.accuracyM ?? null,
          recordedAt: loc?.recordedAt ?? null,
          stale: Boolean(loc?.stale),
          vehicleCategory: p.vehicle?.category?.code ?? null,
          plateNumber: p.vehicle?.plateNumber ?? null,
          activeRideId: p.activeRide?.id ?? null,
          cityId: row.cityId ?? null,
          city: row.city ?? null,
        };
      }),
      opsCityId,
    );

    const citySos = filterSosByOpsCity(
      (live.sos ?? []).map((s) => {
        const openedAt = s.createdAt ?? new Date().toISOString();
        const severityRaw = (s.severity ?? "HIGH").toLowerCase();
        const severity = (
          ["low", "medium", "high", "critical"].includes(severityRaw) ? severityRaw : "high"
        ) as SosIncident["severity"];
        const lat = s.lastLatitude ?? s.triggerLatitude;
        const lng = s.lastLongitude ?? s.triggerLongitude;
        const city =
          s.city?.trim() ||
          (lat != null && lng != null
            ? (findCityForLatLng(Number(lat), Number(lng))?.name ?? "Unknown location")
            : "Unknown location");
        return {
          id: s.id,
          rideId: s.rideId ?? "",
          reporter: "customer",
          reporterName: s.incidentNumber ?? s.id,
          pilotName: "—",
          severity,
          status: "open",
          city,
          zoneId: null,
          summary: `SOS ${s.incidentNumber ?? s.id} · ${s.status ?? "OPEN"}`,
          openedAt,
          updatedAt: openedAt,
          lastLatitude: s.lastLatitude,
          lastLongitude: s.lastLongitude,
          triggerLatitude: s.triggerLatitude,
          triggerLongitude: s.triggerLongitude,
        } as SosIncident & {
          lastLatitude?: number | null;
          lastLongitude?: number | null;
          triggerLatitude?: number | null;
          triggerLongitude?: number | null;
        };
      }),
      opsCityId,
    );

    const zoneRideIds = new Set(activeRides.map((r) => r.id));
    const openSos = filterSosByZone(citySos, zoneId, zoneRideIds);

    // Zone filter: keep available/idle fleet visible (operators need supply), and
    // keep on-trip pilots whose active ride is in the selected zone. Do not hide
    // the entire city fleet just because idle pilots have no ride.zoneId.
    if (zoneId !== ALL_ZONES_ID) {
      const ridePilotIds = new Set(
        activeRides.map((r) => r.pilotId).filter((id): id is string => Boolean(id)),
      );
      pilots = pilots.filter((p) => {
        if (p.availability === "online") return true;
        if (ridePilotIds.has(p.id)) return true;
        if (p.activeRideId != null && zoneRideIds.has(p.activeRideId)) return true;
        return false;
      });
    }

    const byZone = buildByZoneFromRides(cityRides, citySos, live.byZone);

    const counts = computeLiveCounts(activeRides, openSos, pilots);

    return {
      zoneId,
      opsCityId,
      activeRides,
      openSos,
      pilots,
      generatedAt: live.generatedAt,
      isLive: true,
      counts: {
        ...counts,
        // Prefer recomputed list-aligned counts; keep stale from pilots array
        stalePilotLocations:
          counts.stalePilotLocations ?? live.counts.stalePilotLocations,
      },
      byZone,
    };
  }

  await delay();
  const allActive = demoRides.filter((r) => LIVE_RIDE_STATUSES.has(r.status));
  const allOpenSos = demoIncidents.filter((i) => i.status !== "resolved");

  const activeRides =
    zoneId === ALL_ZONES_ID
      ? allActive.filter((r) => r.zoneId != null)
      : allActive.filter((r) => r.zoneId === zoneId);
  const openSos =
    zoneId === ALL_ZONES_ID
      ? allOpenSos
      : allOpenSos.filter((i) => i.zoneId === zoneId);

  const byZone = OPERATIONAL_ZONES.map((zone) => {
    const zoneRides = allActive.filter((r) => r.zoneId === zone.id);
    return {
      zoneId: zone.id,
      activeRides: zoneRides.length,
      openSos: allOpenSos.filter((i) => i.zoneId === zone.id).length,
      searching: zoneRides.filter((r) => r.status === "searching").length,
    };
  }).filter((row) => row.activeRides > 0 || row.openSos > 0);

  return {
    zoneId,
    activeRides,
    openSos,
    isLive: false,
    counts: {
      activeRides: activeRides.length,
      searching: activeRides.filter((r) => r.status === "searching").length,
      inProgress: activeRides.filter((r) =>
        ["arrived", "in_progress", "assigned"].includes(r.status),
      ).length,
      openSos: openSos.length,
      criticalSos: openSos.filter((i) => i.severity === "critical").length,
    },
    byZone,
  };
}

export async function listTickets(filters?: {
  q?: string;
  status?: string;
  priority?: string;
  category?: string;
  agent?: string;
}): Promise<SupportTicket[]> {
  if (isLiveAdminDataEnabled()) {
    const { listLiveTickets } = await import("@/services/support");
    const { items } = await listLiveTickets({
      q: filters?.q,
      status: filters?.status,
    });
    let rows = items;
    if (filters?.priority && filters.priority !== "all") {
      rows = rows.filter((t) => t.priority === filters.priority);
    }
    if (filters?.category && filters.category !== "all") {
      rows = rows.filter((t) => t.category === filters.category);
    }
    if (filters?.agent && filters.agent !== "all") {
      rows = rows.filter((t) => t.agentName === filters.agent);
    }
    return rows;
  }
  await delay();
  let rows = [...demoTickets];
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q) ||
        t.requesterId.toLowerCase().includes(q) ||
        (t.rideId?.toLowerCase().includes(q) ?? false) ||
        (t.agentName?.toLowerCase().includes(q) ?? false),
    );
  }
  if (filters?.status && filters.status !== "all") {
    rows = rows.filter((t) => t.status === filters.status);
  }
  if (filters?.priority && filters.priority !== "all") {
    rows = rows.filter((t) => t.priority === filters.priority);
  }
  if (filters?.category && filters.category !== "all") {
    rows = rows.filter((t) => t.category === filters.category);
  }
  if (filters?.agent && filters.agent !== "all") {
    if (filters.agent === "unassigned") {
      rows = rows.filter((t) => !t.agentName);
    } else {
      rows = rows.filter((t) => t.agentName === filters.agent);
    }
  }
  return rows.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function getTicket(id: string): Promise<SupportTicket | null> {
  if (isLiveAdminDataEnabled()) {
    const { getLiveTicket } = await import("@/services/support");
    return getLiveTicket(id);
  }
  await delay();
  return demoTickets.find((t) => t.id === id) ?? null;
}

export async function updateTicketStatus(
  id: string,
  status: import("@/types").TicketStatus,
  opts?: { assignToSelf?: boolean },
) {
  if (!isLiveAdminDataEnabled()) {
    throw new Error("Live backend required to update tickets");
  }
  const { updateLiveTicket } = await import("@/services/support");
  return updateLiveTicket(id, { status, assignToSelf: opts?.assignToSelf });
}

export async function getTicketStats() {
  if (isLiveAdminDataEnabled()) {
    const { listLiveTickets } = await import("@/services/support");
    const { items, counts } = await listLiveTickets();
    const openCount = (counts.open ?? 0) + (counts.investigating ?? 0);
    return {
      openCount,
      avgResolutionMinutes: null as number | null,
      csat: null as number | null,
      resolvedCount: counts.resolved ?? 0,
      byCategory: {
        all: counts.all ?? items.length,
        rider_experience: 0,
        pilot_ops: 0,
        payments: 0,
        safety: 0,
        app_bug: 0,
        other: counts.all ?? items.length,
      },
    };
  }
  await delay(80);
  const open = demoTickets.filter((t) => t.status !== "resolved");
  const resolved = demoTickets.filter((t) => t.status === "resolved");
  return {
    openCount: open.length,
    avgResolutionMinutes: 74 as number | null,
    csat: 4.62 as number | null,
    resolvedCount: resolved.length,
    byCategory: {
      all: demoTickets.length,
      rider_experience: demoTickets.filter((t) => t.category === "rider_experience").length,
      pilot_ops: demoTickets.filter((t) => t.category === "pilot_ops").length,
      payments: demoTickets.filter((t) => t.category === "payments").length,
      safety: demoTickets.filter((t) => t.category === "safety").length,
      app_bug: demoTickets.filter((t) => t.category === "app_bug").length,
      other: demoTickets.filter((t) => t.category === "other").length,
    },
  };
}

export async function listBanners(): Promise<CmsBanner[]> {
  await delay();
  return demoBanners;
}

export async function listPromos(): Promise<PromoCode[]> {
  if (isLiveAdminDataEnabled()) {
    const { listLivePromotions } = await import("@/services/support");
    return listLivePromotions();
  }
  await delay();
  return demoPromos;
}

export async function listAdmins(): Promise<AdminUser[]> {
  if (isLiveAdminDataEnabled()) {
    const { listAdminTeam } = await import("@/services/admin-team");
    const result = await listAdminTeam({ page: 1, limit: 100 });
    return result.items;
  }
  await delay();
  return demoAdmins;
}

export async function listAuditLogs(filters?: {
  entityType?: string;
  action?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<AuditLog[]> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({
      limit: String(filters?.limit ?? 100),
      page: String(filters?.page ?? 1),
    });
    if (filters?.entityType) params.set("entityType", filters.entityType);
    if (filters?.action) params.set("action", filters.action);
    if (filters?.q) params.set("q", filters.q);
    const live = await apiRequest<{
      items: Array<{
        id: string;
        action: string;
        entityType: string;
        entityId?: string | null;
        createdAt: string;
        outcome?: string;
        ipAddress?: string | null;
        metadata?: Record<string, unknown>;
        actor?: {
          id?: string;
          email?: string | null;
          name?: string | null;
          admin?: { firstName?: string | null; lastName?: string | null } | null;
        } | null;
      }>;
    }>(`/admin/audit-logs?${params}`);

    return (live.items ?? []).map((row) => {
      const adminName =
        row.actor?.name ||
        [row.actor?.admin?.firstName, row.actor?.admin?.lastName].filter(Boolean).join(" ");
      return {
        id: row.id,
        actorName: adminName || row.actor?.email || "Admin",
        actorId: row.actor?.id ?? null,
        actorEmail: row.actor?.email ?? null,
        action: row.action,
        entity: row.entityType,
        entityId: row.entityId ?? "",
        outcome: row.outcome ?? null,
        ipAddress: row.ipAddress ?? null,
        metadata: row.metadata ?? null,
        createdAt: row.createdAt,
      };
    });
  }

  await delay();
  return demoAuditLogs;
}

export async function listScheduledRides(filters?: {
  attention?: string;
  q?: string;
  from?: string;
  to?: string;
}): Promise<{
  rides: Ride[];
  attentionCounts: {
    all: number;
    upcoming: number;
    today: number;
    unassigned: number;
    late: number;
    dispatching: number;
    failed: number;
    cancelled: number;
  };
  total: number;
}> {
  if (isLiveAdminDataEnabled()) {
    const { apiRequest } = await import("@/lib/api-client");
    const params = new URLSearchParams({ limit: "100", page: "1" });
    if (filters?.attention) params.set("attention", filters.attention);
    if (filters?.q) params.set("q", filters.q);
    if (filters?.from) params.set("from", filters.from);
    if (filters?.to) params.set("to", filters.to);
    const live = await apiRequest<{
      items: unknown[];
      total: number;
      attentionCounts: {
        all?: number;
        upcoming: number;
        today: number;
        unassigned: number;
        late: number;
        dispatching: number;
        failed: number;
        cancelled?: number;
      };
    }>(`/admin/scheduled-rides?${params}`);

    const counts = live.attentionCounts ?? {
      upcoming: 0,
      today: 0,
      unassigned: 0,
      late: 0,
      dispatching: 0,
      failed: 0,
    };

    return {
      rides: (live.items ?? []).map((row) => mapBackendRide(row as never)),
      attentionCounts: {
        all: counts.all ?? live.total ?? 0,
        upcoming: counts.upcoming ?? 0,
        today: counts.today ?? 0,
        unassigned: counts.unassigned ?? 0,
        late: counts.late ?? 0,
        dispatching: counts.dispatching ?? 0,
        failed: counts.failed ?? 0,
        cancelled: counts.cancelled ?? 0,
      },
      total: live.total,
    };
  }

  await delay();
  const rides = demoRides.filter((r) => r.rideType === "scheduled");
  return {
    rides,
    attentionCounts: {
      all: rides.length,
      upcoming: rides.length,
      today: rides.length,
      unassigned: rides.filter((r) => !r.pilotId).length,
      late: 0,
      dispatching: 0,
      failed: 0,
      cancelled: 0,
    },
    total: rides.length,
  };
}

export async function reviewPilotDocument(
  pilotId: string,
  documentId: string,
  decision: "APPROVED" | "REJECTED",
  reason?: string,
) {
  if (!isLiveAdminDataEnabled()) {
    throw new ApiError("Document review requires live backend mode", 400, "DEMO_ONLY");
  }
  const { apiRequest } = await import("@/lib/api-client");
  return apiRequest(`/admin/pilots/${pilotId}/documents/${documentId}/review`, {
    method: "POST",
    body: { decision, reason },
  });
}

export async function listNotifications(): Promise<AdminNotification[]> {
  await delay(120);
  return [...demoNotifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/** Demo open-SOS count. Live badges use `getOpenSosCount` from `@/services/sos`. */
export async function getOpenSosCount(): Promise<number> {
  await delay(80);
  return demoIncidents.filter((i) => i.status === "open" || i.status === "acknowledged").length;
}

export async function getUnreadNotificationCount(): Promise<number> {
  await delay(80);
  return demoNotifications.filter((n) => !n.read).length;
}

export async function markNotificationRead(id: string): Promise<void> {
  await delay(80);
  const item = demoNotifications.find((n) => n.id === id);
  if (item) item.read = true;
}

export async function markAllNotificationsRead(): Promise<void> {
  await delay(100);
  demoNotifications.forEach((n) => {
    n.read = true;
  });
}

export async function listOutboundNotifications(): Promise<OutboundNotification[]> {
  await delay(80);
  return [...outboundNotifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function queueManualNotification(input: {
  audience: "customers" | "pilots" | "all";
  title: string;
  body: string;
}): Promise<OutboundNotification> {
  await delay(400);
  const item: OutboundNotification = {
    id: `OB-MAN-${Date.now().toString(36)}`,
    trigger: "manual",
    audience: input.audience === "customers" ? "customer" : input.audience === "pilots" ? "pilot" : "all",
    title: input.title.trim(),
    body: input.body.trim(),
    createdAt: new Date().toISOString(),
  };
  outboundNotifications.unshift(item);

  demoNotifications.unshift({
    id: `NT-MAN-${Date.now().toString(36)}`,
    title: `Queued · ${item.title}`,
    body: `Manual ${item.audience} blast queued locally. ${item.body}`,
    category: "system",
    href: "/notifications",
    createdAt: item.createdAt,
    read: false,
  });

  return item;
}

/**
 * Fires an automatic location-based alert: admin inbox row + outbound copy for pilot/customer.
 * Frontend-only until a notification backend is connected.
 */
export async function triggerLocationAlert(
  trigger: LocationAlertTrigger,
): Promise<{ admin: AdminNotification; outbound: OutboundNotification[] }> {
  await delay(350);
  const bundle = buildLocationAlertBundle(trigger);
  demoNotifications.unshift(bundle.admin);
  outboundNotifications.unshift(...bundle.outbound);
  return bundle;
}

/** Zone analytics — see `zone-analytics.ts` for DEMO DATA fixtures and API contract. */
export {
  downloadCsv,
  getZoneAnalytics,
  getZoneAnalyticsBundle,
  getZoneDetail,
  listOperationalZones,
  zoneReportToCsv,
} from "./zone-analytics";
