/**
 * Zone analytics service layer.
 *
 * Live mode (default): GET /admin/analytics/bundle with city/zone/date filters.
 * Demo mode (`NEXT_PUBLIC_DEMO_MODE=true`): Hyderabad seed fixtures for UI-only work.
 */

import { ALL_CITIES_ID, FLYT_CITY_IDS, opsCityQueryValue, type OpsCitySelection } from "@/config/cities";
import { env } from "@/config/env";
import { ALL_ZONES_ID, getZoneById, getZoneLabel, isZoneId, OPERATIONAL_ZONES } from "@/config/zones";
import { apiRequest } from "@/lib/api-client";
import { periodDayCount, resolveDateRange } from "@/lib/date-range";
import { ratePct } from "@/lib/metrics";
import { getDataMode } from "@/services/data";
import {
  buildHourlySeries,
  buildOnboardingTrend,
  DATE_PRESET_SCALE,
  zoneDemoEvents,
  zoneDemoSeeds,
  type ZoneDemoSeed,
} from "@/services/zone-demo-data";
import type {
  DateRangePreset,
  DemandLevel,
  ReportingDateRange,
  VehicleCategory,
  VehicleCategoryShare,
  ZoneAnalytics,
  ZoneAnalyticsBundle,
  ZoneComparisonRow,
  ZoneCustomerOnboarding,
  ZoneId,
  ZonePilotOnboarding,
  ZoneReportRow,
  ZoneRideStats,
  ZoneDemandSupply,
} from "@/types";

const delay = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

export type ZoneAnalyticsQuery = {
  zoneId?: ZoneId | "all" | string;
  opsCityId?: OpsCitySelection;
  preset?: DateRangePreset;
  from?: string;
  to?: string;
};

type LiveCitySnapshot = {
  rides: number;
  ridesToday: number;
  completed: number;
  cancelled: number;
  grossBookingValue: number;
  onlinePilots: number;
  activeRides: number;
  completionRate: number;
};

type LiveZoneRow = {
  zoneId: string;
  code: string;
  name: string;
  city: string;
  ridesToday: number;
  ridesInRange: number;
  grossBookingValue: number;
  onlinePilots: number;
  pendingVerifications: number;
  customers: number;
  pilots: number;
};

function isLiveZoneAnalytics(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

function demandFromRideCounts(activeRides: number, onlinePilots: number): DemandLevel {
  if (onlinePilots <= 0) return activeRides > 0 ? "high" : "low";
  const ratio = activeRides / onlinePilots;
  if (ratio >= 0.45) return "high";
  if (ratio >= 0.25) return "moderate";
  return "low";
}

async function fetchLiveCitySnapshot(
  period: ReportingDateRange,
  opsCityId: OpsCitySelection,
): Promise<LiveCitySnapshot> {
  const params = new URLSearchParams({ from: period.from, to: period.to });
  const cityParam = opsCityQueryValue(opsCityId);
  if (cityParam) params.set("cityId", cityParam);
  return apiRequest<LiveCitySnapshot>(`/admin/analytics/city-snapshot?${params}`);
}

async function fetchLiveZoneRows(
  period: ReportingDateRange,
  cityId: OpsCitySelection,
): Promise<LiveZoneRow[]> {
  const cityParam = opsCityQueryValue(cityId);
  if (!cityParam) return [];
  const params = new URLSearchParams({ from: period.from, to: period.to, cityId: cityParam });
  const res = await apiRequest<{ items: LiveZoneRow[] }>(`/admin/analytics/zones?${params}`);
  return res.items ?? [];
}

function analyticsFromLiveSnapshot(
  selection: ZoneId | "all",
  period: ReportingDateRange,
  snapshot: LiveCitySnapshot,
  zoneRow?: LiveZoneRow,
): ZoneAnalytics {
  const zone = selection === ALL_ZONES_ID ? null : getZoneById(selection);
  const finalOutcomes = snapshot.completed + snapshot.cancelled;
  const rides = zoneRow
    ? {
        totalRides: zoneRow.ridesInRange,
        completed: 0,
        active: zoneRow.ridesToday,
        cancelled: 0,
        acceptanceRatePct: null,
        avgPickupMinutes: null,
        grossBookingValueInr: zoneRow.grossBookingValue,
        cancellationRatePct: null,
        completionRatePct: null,
        avgTripDistanceKm: null,
        avgTripDurationMinutes: null,
      }
    : {
        totalRides: snapshot.rides,
        completed: snapshot.completed,
        active: snapshot.activeRides,
        cancelled: snapshot.cancelled,
        acceptanceRatePct: null,
        avgPickupMinutes: null,
        grossBookingValueInr: snapshot.grossBookingValue,
        cancellationRatePct: ratePct(snapshot.cancelled, finalOutcomes),
        completionRatePct: ratePct(snapshot.completed, finalOutcomes),
        avgTripDistanceKm: null,
        avgTripDurationMinutes: null,
      };

  const onlinePilots = zoneRow?.onlinePilots ?? snapshot.onlinePilots;
  return {
    zoneId: selection,
    zoneName: zone?.name ?? getZoneLabel(selection),
    status: zone?.status ?? "active",
    isDemo: false,
    period,
    customers: {
      totalRegistered: zoneRow?.customers ?? 0,
      onboardedInPeriod: 0,
      pending: 0,
      incomplete: 0,
      completionRatePct: null,
    },
    pilots: {
      totalRegistered: zoneRow?.pilots ?? 0,
      onboardedInPeriod: 0,
      pendingVerification: zoneRow?.pendingVerifications ?? 0,
      approvedReady: zoneRow?.pilots ?? 0,
      currentlyOnline: onlinePilots,
      onActiveTrip: 0,
      completionRatePct: null,
    },
    rides,
    demandSupply: {
      demandLevel: demandFromRideCounts(snapshot.activeRides, onlinePilots),
      availableEligiblePilots: onlinePilots,
      activeRideRequests: snapshot.activeRides,
      demandSupplyRatio:
        onlinePilots > 0 ? Math.round((snapshot.activeRides / onlinePilots) * 100) / 100 : null,
      peakRideHours: [],
      mostRequestedVehicleCategory: null,
    },
    activity: [],
    onboardingTrend: [],
    vehicleDistribution: [],
    recentEvents: [],
  };
}

function reportFromLiveRows(rows: LiveZoneRow[]): ZoneReportRow[] {
  return rows.map((row) => {
    const slug = row.code?.toLowerCase().replace(/_/g, "-") || row.zoneId;
    const id = (isZoneId(slug) ? slug : row.zoneId) as ZoneId;
    return {
    id,
    zone: row.name?.trim() || row.code?.trim() || "Zone",
    registeredCustomers: row.customers,
    customersOnboardedInPeriod: 0,
    registeredPilots: row.pilots,
    pilotsOnboardedInPeriod: 0,
    pilotsPendingVerification: row.pendingVerifications,
    onlinePilots: row.onlinePilots,
    totalRides: row.ridesInRange,
    completedRides: 0,
    cancelledRides: 0,
    grossBookingValueInr: row.grossBookingValue,
    demandLevel: demandFromRideCounts(row.ridesToday, row.onlinePilots),
  };
  });
}

function comparisonFromLiveRows(rows: LiveZoneRow[]): ZoneComparisonRow[] {
  return rows.map((row) => ({
    zoneId: (row.code?.toLowerCase().replace(/_/g, "-") || row.zoneId) as ZoneId,
    zoneName: row.name,
    customersRegistered: row.customers,
    customersOnboardedInPeriod: 0,
    customersPending: 0,
    pilotsRegistered: row.pilots,
    pilotsOnboardedInPeriod: 0,
    pilotsPendingVerification: row.pendingVerifications,
    pilotsApproved: row.pilots,
    demandLevel: demandFromRideCounts(row.ridesToday, row.onlinePilots),
  }));
}

function mapVehicleCategory(raw: string | null | undefined): VehicleCategory {
  const c = (raw ?? "").toLowerCase();
  if (c.includes("bike")) return "bike";
  if (c.includes("auto")) return "auto";
  if (c.includes("suv")) return "suv";
  if (c.includes("sedan")) return "sedan";
  if (c.includes("mini") || c.includes("cab")) return "mini";
  return "auto";
}

function mapDemandLevel(raw: unknown): DemandLevel {
  if (raw === "high" || raw === "moderate" || raw === "low") return raw;
  return "low";
}

async function getLiveZoneAnalyticsBundle(query: ZoneAnalyticsQuery): Promise<ZoneAnalyticsBundle> {
  const selection = query.zoneId ?? ALL_ZONES_ID;
  const opsCityId = query.opsCityId ?? ALL_CITIES_ID;
  const period = resolveDateRange(query.preset ?? "today", {
    from: query.from,
    to: query.to,
  });

  const params = new URLSearchParams({
    from: period.from,
    to: period.to,
  });
  const cityParam = opsCityQueryValue(opsCityId);
  if (cityParam) params.set("cityId", cityParam);
  if (selection !== ALL_ZONES_ID) params.set("zoneId", String(selection));

  type BundlePayload = {
    isDemo?: boolean;
    selection?: string;
    period?: { from: string; to: string };
    zones?: Array<{
      id: string;
      code?: string;
      name: string;
      city: string;
      status?: string;
    }>;
    analytics: {
      zoneId?: string;
      zoneName?: string;
      status?: string;
      isDemo?: boolean;
      customers: ZoneAnalytics["customers"];
      pilots: ZoneAnalytics["pilots"];
      rides: ZoneAnalytics["rides"];
      demandSupply: {
        demandLevel?: DemandLevel | string;
        availableEligiblePilots: number;
        activeRideRequests: number;
        demandSupplyRatio: number | null;
        peakRideHours?: string[];
        mostRequestedVehicleCategory?: string | null;
      };
      activity?: Array<{ hour: string; rides: number }>;
      onboardingTrend?: Array<{ date: string; customers: number; pilots: number }>;
      vehicleDistribution?: Array<{ category: string; rides: number; sharePct: number }>;
      recentEvents?: Array<{
        id: string;
        zoneId?: string;
        at: string;
        title: string;
        category?: string;
        tone?: string;
      }>;
    };
    comparison?: ZoneComparisonRow[];
    report?: ZoneReportRow[];
  };

  try {
    const live = await apiRequest<BundlePayload>(`/admin/analytics/bundle?${params}`);
    const ds = live.analytics.demandSupply;
    const vehicleDistribution: VehicleCategoryShare[] = (live.analytics.vehicleDistribution ?? []).map(
      (v) => ({
        category: mapVehicleCategory(v.category),
        rides: Number(v.rides ?? 0),
        sharePct: Number(v.sharePct ?? 0),
      }),
    );
    const recentEvents = (live.analytics.recentEvents ?? []).map((e) => ({
      id: e.id,
      zoneId: (e.zoneId ?? ALL_ZONES_ID) as ZoneId,
      at: e.at,
      title: e.title,
      category: (["onboarding", "ops", "rides", "verification"].includes(e.category ?? "")
        ? e.category
        : "ops") as ZoneAnalytics["recentEvents"][number]["category"],
      tone: (["info", "success", "warning", "danger"].includes(e.tone ?? "")
        ? e.tone
        : "info") as ZoneAnalytics["recentEvents"][number]["tone"],
    }));

    const analytics: ZoneAnalytics = {
      zoneId: live.analytics.zoneId ?? selection,
      zoneName: live.analytics.zoneName ?? getZoneLabel(selection as ZoneId | "all"),
      status: (live.analytics.status as ZoneAnalytics["status"]) ?? "active",
      isDemo: false,
      period,
      customers: live.analytics.customers,
      pilots: live.analytics.pilots,
      rides: live.analytics.rides,
      demandSupply: {
        demandLevel: mapDemandLevel(ds.demandLevel),
        availableEligiblePilots: Number(ds.availableEligiblePilots ?? 0),
        activeRideRequests: Number(ds.activeRideRequests ?? 0),
        demandSupplyRatio: ds.demandSupplyRatio ?? null,
        peakRideHours: ds.peakRideHours ?? [],
        mostRequestedVehicleCategory: ds.mostRequestedVehicleCategory
          ? mapVehicleCategory(ds.mostRequestedVehicleCategory)
          : null,
      },
      activity: (live.analytics.activity ?? []).map((a) => ({
        hour: a.hour,
        rides: Number(a.rides ?? 0),
      })),
      onboardingTrend: (live.analytics.onboardingTrend ?? []).map((t) => ({
        date: t.date,
        customers: Number(t.customers ?? 0),
        pilots: Number(t.pilots ?? 0),
      })),
      vehicleDistribution,
      recentEvents,
    };

    const zones: ZoneAnalyticsBundle["zones"] = (live.zones ?? []).map((z) => ({
      id: z.id as ZoneId,
      name: z.name,
      city: z.city,
      state: "",
      status: "active" as const,
      shortLabel: (z.code ?? z.name)
        .split(/[\s_-]+/)
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    }));

    return {
      mode: "live",
      isDemo: false,
      selection: live.selection ?? selection,
      period,
      analytics,
      comparison: (live.comparison ?? []).map((c) => ({
        ...c,
        demandLevel: mapDemandLevel(c.demandLevel),
      })),
      report: (live.report ?? []).map((r) => ({
        ...r,
        demandLevel: mapDemandLevel(r.demandLevel),
      })),
      zones,
    };
  } catch (bundleErr) {
    // Fallback: compose from city-snapshot + zones if bundle endpoint unavailable.
    try {
      const snapshot = await fetchLiveCitySnapshot(period, opsCityId);
      let zoneRows: LiveZoneRow[] = [];
      if (opsCityId !== ALL_CITIES_ID) {
        zoneRows = await fetchLiveZoneRows(period, opsCityId);
      } else {
        const merged = await Promise.all(
          FLYT_CITY_IDS.map((id) =>
            fetchLiveZoneRows(period, id).catch(() => [] as LiveZoneRow[]),
          ),
        );
        zoneRows = merged.flat();
      }
      const zoneRow =
        selection !== ALL_ZONES_ID
          ? zoneRows.find(
              (z) =>
                z.zoneId === selection ||
                z.code?.toLowerCase().replace(/_/g, "-") === selection ||
                z.name.toLowerCase() ===
                  getZoneById(selection as ZoneId)?.name.toLowerCase(),
            )
          : undefined;
      return {
        mode: "live",
        isDemo: false,
        selection,
        period,
        analytics: analyticsFromLiveSnapshot(
          selection as ZoneId | "all",
          period,
          snapshot,
          zoneRow,
        ),
        comparison: comparisonFromLiveRows(zoneRows),
        report: reportFromLiveRows(zoneRows),
        zones: zoneRows.map((z) => ({
          id: z.zoneId as ZoneId,
          name: z.name,
          city: z.city,
          state: "",
          status: "active" as const,
          shortLabel: (z.code || z.name).slice(0, 2).toUpperCase(),
        })),
      };
    } catch {
      throw bundleErr instanceof Error
        ? bundleErr
        : new Error("Failed to load live analytics bundle");
    }
  }
}

function scaleCount(n: number, scale: number, cumulative: boolean): number {
  if (!cumulative) return Math.max(0, Math.round(n * Math.min(scale, 1.15)));
  return Math.max(0, Math.round(n * scale));
}

function demandFromRatio(ratio: number | null): DemandLevel {
  if (ratio === null) return "low";
  if (ratio >= 0.45) return "high";
  if (ratio >= 0.25) return "moderate";
  return "low";
}

function buildCustomerMetrics(seed: ZoneDemoSeed, scale: number, cumulative: boolean): ZoneCustomerOnboarding {
  const totalRegistered = seed.customers.totalRegistered;
  const onboardedInPeriod = scaleCount(seed.customers.onboardedToday, scale, cumulative);
  const pending = seed.customers.pending;
  const incomplete = seed.customers.incomplete;
  const completedApprox = Math.max(0, totalRegistered - pending - incomplete);
  return {
    totalRegistered,
    onboardedInPeriod,
    pending,
    incomplete,
    completionRatePct: ratePct(completedApprox, totalRegistered),
  };
}

function buildPilotMetrics(seed: ZoneDemoSeed, scale: number, cumulative: boolean): ZonePilotOnboarding {
  const totalRegistered = seed.pilots.totalRegistered;
  return {
    totalRegistered,
    onboardedInPeriod: scaleCount(seed.pilots.onboardedToday, scale, cumulative),
    pendingVerification: seed.pilots.pendingVerification,
    approvedReady: seed.pilots.approvedReady,
    currentlyOnline: cumulative ? Math.round(seed.pilots.currentlyOnline * 0.85) : seed.pilots.currentlyOnline,
    onActiveTrip: cumulative ? Math.round(seed.pilots.onActiveTrip * 0.85) : seed.pilots.onActiveTrip,
    completionRatePct: ratePct(seed.pilots.approvedReady, totalRegistered),
  };
}

function buildRideMetrics(seed: ZoneDemoSeed, scale: number, cumulative: boolean): ZoneRideStats {
  const totalRides = scaleCount(seed.rides.totalToday, scale, cumulative);
  const completed = scaleCount(seed.rides.completed, scale, cumulative);
  const cancelled = scaleCount(seed.rides.cancelled, scale, cumulative);
  const active = cumulative ? 0 : seed.rides.active;
  const finalOutcomes = completed + cancelled;
  return {
    totalRides,
    completed,
    active,
    cancelled,
    acceptanceRatePct: ratePct(seed.rides.acceptedOffers, seed.rides.totalOffers),
    avgPickupMinutes: seed.rides.avgPickupMinutes,
    grossBookingValueInr: scaleCount(seed.rides.grossBookingValueInr, scale, cumulative),
    cancellationRatePct: ratePct(cancelled, finalOutcomes),
    completionRatePct: ratePct(completed, finalOutcomes),
    avgTripDistanceKm: seed.rides.avgTripDistanceKm,
    avgTripDurationMinutes: seed.rides.avgTripDurationMinutes,
  };
}

function buildDemand(seed: ZoneDemoSeed, pilots: ZonePilotOnboarding): ZoneDemandSupply {
  const available = pilots.currentlyOnline;
  const requests = seed.demand.activeRideRequests;
  const ratio = available > 0 ? requests / available : null;
  return {
    demandLevel: cumulativeSafeDemand(seed, ratio),
    availableEligiblePilots: available,
    activeRideRequests: requests,
    demandSupplyRatio: ratio === null ? null : Math.round(ratio * 100) / 100,
    peakRideHours: seed.demand.peakRideHours,
    mostRequestedVehicleCategory: seed.demand.mostRequestedVehicleCategory,
  };
}

function cumulativeSafeDemand(seed: ZoneDemoSeed, ratio: number | null): DemandLevel {
  return seed.demand.demandLevel ?? demandFromRatio(ratio);
}

function buildVehicleDistribution(seed: ZoneDemoSeed, totalRides: number): VehicleCategoryShare[] {
  const entries = Object.entries(seed.vehicleShares) as [VehicleCategory, number][];
  const sum = entries.reduce((a, [, v]) => a + v, 0) || 1;
  return entries.map(([category, weight]) => ({
    category,
    rides: Math.round((weight / sum) * totalRides),
    sharePct: Math.round((weight / sum) * 1000) / 10,
  }));
}

function periodScale(period: ReportingDateRange): { scale: number; cumulative: boolean } {
  const presetScale = DATE_PRESET_SCALE[period.preset] ?? periodDayCount(period);
  const cumulative = period.preset !== "today" && period.preset !== "yesterday";
  return { scale: presetScale, cumulative };
}

function analyticsForSeed(
  seed: ZoneDemoSeed,
  period: ReportingDateRange,
): ZoneAnalytics {
  const zone = getZoneById(seed.zoneId)!;
  const { scale, cumulative } = periodScale(period);
  const customers = buildCustomerMetrics(seed, scale, cumulative);
  const pilots = buildPilotMetrics(seed, scale, cumulative);
  const rides = buildRideMetrics(seed, scale, cumulative);
  const demandSupply = buildDemand(seed, pilots);
  const daySpan = periodDayCount(period);

  return {
    zoneId: seed.zoneId,
    zoneName: zone.name,
    status: zone.status,
    isDemo: true,
    period,
    customers,
    pilots,
    rides,
    demandSupply,
    activity: buildHourlySeries(seed.hourlyWeights, cumulative ? Math.round(rides.totalRides / daySpan) : rides.totalRides),
    onboardingTrend: buildOnboardingTrend(seed.zoneId, Math.min(daySpan, 30)),
    vehicleDistribution: buildVehicleDistribution(seed, rides.totalRides),
    recentEvents: zoneDemoEvents.filter((e) => e.zoneId === seed.zoneId),
  };
}

function aggregateZones(period: ReportingDateRange): ZoneAnalytics {
  const parts = OPERATIONAL_ZONES.map((z) => analyticsForSeed(zoneDemoSeeds[z.id], period));
  const sum = <T extends number>(pick: (a: ZoneAnalytics) => T) =>
    parts.reduce((acc, p) => acc + pick(p), 0);

  const completed = sum((p) => p.rides.completed);
  const cancelled = sum((p) => p.rides.cancelled);
  const finalOutcomes = completed + cancelled;
  const totalCustomers = sum((p) => p.customers.totalRegistered);
  const pending = sum((p) => p.customers.pending);
  const incomplete = sum((p) => p.customers.incomplete);
  const completedCustomers = Math.max(0, totalCustomers - pending - incomplete);
  const totalPilots = sum((p) => p.pilots.totalRegistered);
  const approved = sum((p) => p.pilots.approvedReady);
  const available = sum((p) => p.demandSupply.availableEligiblePilots);
  const requests = sum((p) => p.demandSupply.activeRideRequests);
  const ratio = available > 0 ? requests / available : null;

  const acceptedOffers = OPERATIONAL_ZONES.reduce(
    (a, z) => a + zoneDemoSeeds[z.id].rides.acceptedOffers,
    0,
  );
  const totalOffers = OPERATIONAL_ZONES.reduce(
    (a, z) => a + zoneDemoSeeds[z.id].rides.totalOffers,
    0,
  );

  const hourlyWeights = parts[0].activity.map((_, i) =>
    parts.reduce((a, p) => a + p.activity[i].rides, 0),
  );
  const totalRides = sum((p) => p.rides.totalRides);
  const daySpan = periodDayCount(period);

  const vehicleMap = new Map<VehicleCategory, number>();
  for (const p of parts) {
    for (const v of p.vehicleDistribution) {
      vehicleMap.set(v.category, (vehicleMap.get(v.category) ?? 0) + v.rides);
    }
  }
  const vehicleDistribution: VehicleCategoryShare[] = [...vehicleMap.entries()].map(
    ([category, rides]) => ({
      category,
      rides,
      sharePct: totalRides > 0 ? Math.round((rides / totalRides) * 1000) / 10 : 0,
    }),
  );

  const peakCandidates = parts.flatMap((p) => p.demandSupply.peakRideHours);
  const peakCounts = peakCandidates.reduce<Record<string, number>>((acc, h) => {
    acc[h] = (acc[h] ?? 0) + 1;
    return acc;
  }, {});
  const peakRideHours = Object.entries(peakCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([h]) => h);

  const topCategory =
    [...vehicleDistribution].sort((a, b) => b.rides - a.rides)[0]?.category ?? null;

  const trendDays = Math.min(daySpan, 30);
  const onboardingTrend = Array.from({ length: trendDays }, (_, idx) => {
    const date = parts[0].onboardingTrend[idx]?.date ?? "";
    return {
      date,
      customers: parts.reduce((a, p) => a + (p.onboardingTrend[idx]?.customers ?? 0), 0),
      pilots: parts.reduce((a, p) => a + (p.onboardingTrend[idx]?.pilots ?? 0), 0),
    };
  });

  return {
    zoneId: ALL_ZONES_ID,
    zoneName: getZoneLabel(ALL_ZONES_ID),
    status: "active",
    isDemo: true,
    period,
    customers: {
      totalRegistered: totalCustomers,
      onboardedInPeriod: sum((p) => p.customers.onboardedInPeriod),
      pending,
      incomplete,
      completionRatePct: ratePct(completedCustomers, totalCustomers),
    },
    pilots: {
      totalRegistered: totalPilots,
      onboardedInPeriod: sum((p) => p.pilots.onboardedInPeriod),
      pendingVerification: sum((p) => p.pilots.pendingVerification),
      approvedReady: approved,
      currentlyOnline: sum((p) => p.pilots.currentlyOnline),
      onActiveTrip: sum((p) => p.pilots.onActiveTrip),
      completionRatePct: ratePct(approved, totalPilots),
    },
    rides: {
      totalRides,
      completed,
      active: sum((p) => p.rides.active),
      cancelled,
      acceptanceRatePct: ratePct(acceptedOffers, totalOffers),
      avgPickupMinutes:
        Math.round(
          (parts.reduce((a, p) => a + (p.rides.avgPickupMinutes ?? 0), 0) / parts.length) * 10,
        ) / 10,
      grossBookingValueInr: sum((p) => p.rides.grossBookingValueInr),
      cancellationRatePct: ratePct(cancelled, finalOutcomes),
      completionRatePct: ratePct(completed, finalOutcomes),
      avgTripDistanceKm:
        Math.round(
          (parts.reduce((a, p) => a + (p.rides.avgTripDistanceKm ?? 0), 0) / parts.length) * 10,
        ) / 10,
      avgTripDurationMinutes: Math.round(
        parts.reduce((a, p) => a + (p.rides.avgTripDurationMinutes ?? 0), 0) / parts.length,
      ),
    },
    demandSupply: {
      demandLevel: demandFromRatio(ratio),
      availableEligiblePilots: available,
      activeRideRequests: requests,
      demandSupplyRatio: ratio === null ? null : Math.round(ratio * 100) / 100,
      peakRideHours,
      mostRequestedVehicleCategory: topCategory,
    },
    activity: buildHourlySeries(
      hourlyWeights,
      daySpan > 1 ? Math.round(totalRides / daySpan) : totalRides,
    ),
    onboardingTrend,
    vehicleDistribution,
    recentEvents: [...zoneDemoEvents].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    ),
  };
}

function comparisonRows(period: ReportingDateRange): ZoneComparisonRow[] {
  return OPERATIONAL_ZONES.map((z) => {
    const a = analyticsForSeed(zoneDemoSeeds[z.id], period);
    return {
      zoneId: z.id,
      zoneName: z.name,
      customersRegistered: a.customers.totalRegistered,
      customersOnboardedInPeriod: a.customers.onboardedInPeriod,
      customersPending: a.customers.pending,
      pilotsRegistered: a.pilots.totalRegistered,
      pilotsOnboardedInPeriod: a.pilots.onboardedInPeriod,
      pilotsPendingVerification: a.pilots.pendingVerification,
      pilotsApproved: a.pilots.approvedReady,
      demandLevel: a.demandSupply.demandLevel,
    };
  });
}

function reportRows(period: ReportingDateRange): ZoneReportRow[] {
  return OPERATIONAL_ZONES.map((z) => {
    const a = analyticsForSeed(zoneDemoSeeds[z.id], period);
    return {
      id: z.id,
      zone: z.name,
      registeredCustomers: a.customers.totalRegistered,
      customersOnboardedInPeriod: a.customers.onboardedInPeriod,
      registeredPilots: a.pilots.totalRegistered,
      pilotsOnboardedInPeriod: a.pilots.onboardedInPeriod,
      pilotsPendingVerification: a.pilots.pendingVerification,
      onlinePilots: a.pilots.currentlyOnline,
      totalRides: a.rides.totalRides,
      completedRides: a.rides.completed,
      cancelledRides: a.rides.cancelled,
      grossBookingValueInr: a.rides.grossBookingValueInr,
      demandLevel: a.demandSupply.demandLevel,
    };
  });
}

export async function listOperationalZones() {
  await delay(80);
  return OPERATIONAL_ZONES;
}

export async function getZoneAnalytics(
  zoneId: ZoneId | "all",
  period: ReportingDateRange,
  opsCityId: OpsCitySelection = ALL_CITIES_ID,
): Promise<ZoneAnalytics> {
  if (isLiveZoneAnalytics()) {
    const bundle = await getLiveZoneAnalyticsBundle({
      zoneId,
      opsCityId,
      from: period.from,
      to: period.to,
      preset: period.preset,
    });
    return bundle.analytics;
  }
  await delay();
  if (zoneId === ALL_ZONES_ID) return aggregateZones(period);
  const seed = zoneDemoSeeds[zoneId];
  if (!seed) throw new Error(`Unknown zone: ${zoneId}`);
  return analyticsForSeed(seed, period);
}

export async function getZoneAnalyticsBundle(
  query: ZoneAnalyticsQuery = {},
): Promise<ZoneAnalyticsBundle> {
  if (isLiveZoneAnalytics()) {
    return getLiveZoneAnalyticsBundle(query);
  }
  await delay();
  const selection = query.zoneId ?? ALL_ZONES_ID;
  const period = resolveDateRange(query.preset ?? "today", {
    from: query.from,
    to: query.to,
  });

  const analytics =
    selection === ALL_ZONES_ID
      ? aggregateZones(period)
      : isZoneId(selection)
        ? analyticsForSeed(zoneDemoSeeds[selection], period)
        : aggregateZones(period);

  return {
    mode: getDataMode(),
    isDemo: true,
    selection,
    period,
    analytics,
    comparison: comparisonRows(period),
    report: reportRows(period),
    zones: OPERATIONAL_ZONES,
  };
}

export async function getZoneDetail(
  zoneId: ZoneId | string,
  query: ZoneAnalyticsQuery = {},
) {
  if (isLiveZoneAnalytics()) {
    const bundle = await getLiveZoneAnalyticsBundle({
      ...query,
      zoneId,
    });
    const zoneMeta =
      bundle.zones.find((z) => String(z.id) === String(zoneId)) ??
      ({
        id: zoneId as ZoneId,
        name: bundle.analytics.zoneName,
        city: "",
        state: "",
        status: "active" as const,
        shortLabel: bundle.analytics.zoneName.slice(0, 2).toUpperCase(),
      });
    return {
      mode: "live" as const,
      isDemo: false as const,
      zone: zoneMeta,
      period: bundle.period,
      analytics: bundle.analytics,
      report: bundle.report.filter((r) => String(r.id) === String(zoneId)),
    };
  }

  await delay();
  if (!isZoneId(zoneId)) return null;
  const zone = getZoneById(zoneId);
  if (!zone) return null;
  const period = resolveDateRange(query.preset ?? "today", {
    from: query.from,
    to: query.to,
  });
  const analytics = analyticsForSeed(zoneDemoSeeds[zoneId], period);
  return {
    mode: getDataMode(),
    isDemo: true as const,
    zone,
    period,
    analytics,
    report: reportRows(period).filter((r) => r.id === zoneId),
  };
}

function csvEscape(v: string | number | null | undefined) {
  const s = v == null ? "" : String(v);
  return s.includes(",") || s.includes('"') || s.includes("\n")
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

export function zoneReportToCsv(rows: ZoneReportRow[]): string {
  const headers = [
    "Zone",
    "Registered customers",
    "Customers onboarded in period",
    "Registered Pilots",
    "Pilots onboarded in period",
    "Pilots pending verification",
    "Online Pilots",
    "Total rides",
    "Completed rides",
    "Cancelled rides",
    "Gross booking value (INR)",
    "Demand level",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        r.zone,
        r.registeredCustomers,
        r.customersOnboardedInPeriod,
        r.registeredPilots,
        r.pilotsOnboardedInPeriod,
        r.pilotsPendingVerification,
        r.onlinePilots,
        r.totalRides,
        r.completedRides,
        r.cancelledRides,
        r.grossBookingValueInr,
        r.demandLevel,
      ]
        .map(csvEscape)
        .join(","),
    ),
  ];
  return lines.join("\n");
}

/** Overall analytics summary CSV for the active filter slice. */
export function analyticsSummaryToCsv(bundle: ZoneAnalyticsBundle): string {
  const a = bundle.analytics;
  const rows: Array<[string, string | number | null]> = [
    ["Selection", a.zoneName],
    ["Period from", bundle.period.from],
    ["Period to", bundle.period.to],
    ["Demo", bundle.isDemo ? "yes" : "no"],
    ["Customers registered", a.customers.totalRegistered],
    ["Customers onboarded in period", a.customers.onboardedInPeriod],
    ["Customers pending", a.customers.pending],
    ["Customer completion %", a.customers.completionRatePct],
    ["Pilots registered", a.pilots.totalRegistered],
    ["Pilots onboarded in period", a.pilots.onboardedInPeriod],
    ["Pilots pending verification", a.pilots.pendingVerification],
    ["Pilots approved", a.pilots.approvedReady],
    ["Pilots online", a.pilots.currentlyOnline],
    ["Pilots on active trip", a.pilots.onActiveTrip],
    ["Rides total", a.rides.totalRides],
    ["Rides completed", a.rides.completed],
    ["Rides active", a.rides.active],
    ["Rides cancelled", a.rides.cancelled],
    ["Acceptance %", a.rides.acceptanceRatePct],
    ["Completion %", a.rides.completionRatePct],
    ["Cancellation %", a.rides.cancellationRatePct],
    ["GBV INR", a.rides.grossBookingValueInr],
    ["Avg pickup minutes", a.rides.avgPickupMinutes],
    ["Avg trip km", a.rides.avgTripDistanceKm],
    ["Avg trip minutes", a.rides.avgTripDurationMinutes],
    ["Demand level", a.demandSupply.demandLevel],
    ["Available pilots", a.demandSupply.availableEligiblePilots],
    ["Active ride requests", a.demandSupply.activeRideRequests],
    ["Demand/supply ratio", a.demandSupply.demandSupplyRatio],
  ];
  return ["Metric,Value", ...rows.map(([k, v]) => `${csvEscape(k)},${csvEscape(v)}`)].join(
    "\n",
  );
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
