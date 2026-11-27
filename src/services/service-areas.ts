/**
 * Service Areas data layer.
 *
 * Demo: Hyderabad zone fixtures from `OPERATIONAL_ZONES`.
 * Live: `GET /admin/cities`, `GET /admin/analytics/zones`.
 */

import {
  ALL_CITIES_ID,
  FLYT_CITY_IDS,
  opsCityQueryValue,
  type FlytCityId,
  type OpsCitySelection,
} from "@/config/cities";
import {
  getConfiguredServiceAreas,
  getHyderabadServiceArea,
  getServiceAreaBySlug,
  type ServiceAreaSummary,
} from "@/config/service-area";
import { env } from "@/config/env";
import { isZoneId, OPERATIONAL_ZONES } from "@/config/zones";
import { periodDayCount, resolveDateRange } from "@/lib/date-range";
import { apiRequest } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import { DATE_PRESET_SCALE, zoneDemoSeeds } from "@/services/zone-demo-data";
import {
  downloadCsv,
  getZoneAnalytics,
  getZoneDetail,
  zoneReportToCsv,
} from "@/services/zone-analytics";
import type {
  DateRangePreset,
  OperationalZone,
  ReportingDateRange,
  ZoneId,
} from "@/types";

const delay = (ms = 160) => new Promise((resolve) => setTimeout(resolve, ms));

type AdminCityItem = {
  id: string;
  name: string;
  state: string;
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

function isLiveServiceAreas(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

export type ZoneListRow = {
  id: ZoneId | string;
  name: string;
  status: OperationalZone["status"];
  registeredCustomers: number;
  registeredPilots: number;
  onlinePilots: number;
  totalRides: number;
  completedRides: number;
  cancelledRides: number;
  grossBookingValueInr: number;
  isDemo: boolean;
};

function scaleCount(n: number, scale: number, cumulative: boolean): number {
  if (!cumulative) return Math.max(0, Math.round(n * Math.min(scale, 1.15)));
  return Math.max(0, Math.round(n * scale));
}

function serviceAreaFromAdminCity(city: AdminCityItem): ServiceAreaSummary {
  const staticArea = getServiceAreaBySlug(city.id);
  if (staticArea) {
    return { ...staticArea, city: city.name, state: city.state };
  }
  return {
    id: `SA-${city.id.toUpperCase()}`,
    city: city.name,
    state: city.state,
    country: "India",
    status: "active",
    launchCity: false,
    slug: city.id as FlytCityId,
    zones: [],
    rideCategories: getHyderabadServiceArea().rideCategories,
    modes: getHyderabadServiceArea().modes,
    mapEditingSupported: false,
    zoneActivationSupported: false,
  };
}

async function fetchAdminCities(): Promise<AdminCityItem[]> {
  const res = await apiRequest<{ items: AdminCityItem[] }>("/admin/cities");
  return res.items ?? [];
}

async function fetchLiveZoneRows(
  period: ReportingDateRange,
  cityId: FlytCityId,
): Promise<LiveZoneRow[]> {
  const params = new URLSearchParams({
    from: period.from,
    to: period.to,
    cityId,
  });
  const res = await apiRequest<{ items: LiveZoneRow[] }>(`/admin/analytics/zones?${params}`);
  return res.items ?? [];
}

function mapLiveZoneToListRow(row: LiveZoneRow): ZoneListRow {
  return {
    id: row.zoneId,
    name: row.name,
    status: "active",
    registeredCustomers: row.customers,
    registeredPilots: row.pilots,
    onlinePilots: row.onlinePilots,
    totalRides: row.ridesInRange,
    completedRides: 0,
    cancelledRides: 0,
    grossBookingValueInr: row.grossBookingValue,
    isDemo: false,
  };
}

function allCitiesOverviewArea(): ServiceAreaSummary {
  const template = getHyderabadServiceArea();
  return {
    ...template,
    id: "SA-ALL",
    city: "All cities",
    state: "—",
    launchCity: false,
    slug: "hyderabad",
    zones: [],
  };
}

function resolveOverviewArea(cityId: OpsCitySelection | undefined): ServiceAreaSummary {
  if (!cityId || cityId === ALL_CITIES_ID) {
    return allCitiesOverviewArea();
  }
  return getServiceAreaBySlug(cityId) ?? getHyderabadServiceArea();
}

export async function listServiceAreas() {
  if (isLiveServiceAreas()) {
    const cities = await fetchAdminCities();
    const areas =
      cities.length > 0
        ? cities.map(serviceAreaFromAdminCity)
        : getConfiguredServiceAreas();
    return {
      mode: getDataMode(),
      isDemo: false as const,
      areas,
    };
  }

  await delay(80);
  return {
    mode: getDataMode(),
    isDemo: true as const,
    areas: getConfiguredServiceAreas(),
  };
}

export async function getServiceAreaOverview(options?: { cityId?: OpsCitySelection }) {
  const cityId = options?.cityId ?? ALL_CITIES_ID;

  if (isLiveServiceAreas()) {
    const period = resolveDateRange("today", {});
    let area = resolveOverviewArea(cityId);

    if (cityId !== ALL_CITIES_ID) {
      const cities = await fetchAdminCities();
      const match = cities.find((c) => c.id === cityId);
      if (match) {
        area = serviceAreaFromAdminCity(match);
      }
      const zoneItems = await fetchLiveZoneRows(period, cityId);
      return {
        mode: getDataMode(),
        isDemo: false as const,
        area,
        zoneCount: zoneItems.length,
        activeZoneCount: zoneItems.length,
      };
    }

    const counts = await Promise.all(
      FLYT_CITY_IDS.map(async (id) => {
        try {
          const items = await fetchLiveZoneRows(period, id);
          return { total: items.length, active: items.length };
        } catch {
          return { total: 0, active: 0 };
        }
      }),
    );
    const zoneCount = counts.reduce((n, c) => n + c.total, 0);
    const activeZoneCount = counts.reduce((n, c) => n + c.active, 0);

    return {
      mode: getDataMode(),
      isDemo: false as const,
      area,
      zoneCount,
      activeZoneCount,
    };
  }

  await delay();
  const area = resolveOverviewArea(cityId);
  const zones =
    cityId === ALL_CITIES_ID
      ? getConfiguredServiceAreas().flatMap((a) => [...a.zones])
      : [...area.zones];

  return {
    mode: getDataMode(),
    isDemo: true as const,
    area,
    zoneCount: zones.length,
    activeZoneCount: zones.filter((z) => z.status === "active").length,
  };
}

export async function listZoneRows(query: {
  cityId: OpsCitySelection;
  preset?: DateRangePreset;
  from?: string;
  to?: string;
}): Promise<{
  mode: ReturnType<typeof getDataMode>;
  isDemo: boolean;
  period: ReportingDateRange;
  rows: ZoneListRow[];
}> {
  const period = resolveDateRange(query.preset ?? "today", {
    from: query.from,
    to: query.to,
  });

  if (isLiveServiceAreas()) {
    const cityParam = opsCityQueryValue(query.cityId);
    if (!cityParam) {
      return { mode: getDataMode(), isDemo: false, period, rows: [] };
    }
    const items = await fetchLiveZoneRows(period, cityParam as FlytCityId);
    return {
      mode: getDataMode(),
      isDemo: false,
      period,
      rows: items.map(mapLiveZoneToListRow),
    };
  }

  await delay();
  const scale = DATE_PRESET_SCALE[period.preset] ?? periodDayCount(period);
  const cumulative = period.preset !== "today" && period.preset !== "yesterday";

  const cityParam = opsCityQueryValue(query.cityId);
  if (!cityParam || cityParam !== "hyderabad") {
    return { mode: getDataMode(), isDemo: true, period, rows: [] };
  }

  const rows: ZoneListRow[] = OPERATIONAL_ZONES.map((zone) => {
    const seed = zoneDemoSeeds[zone.id];
    return {
      id: zone.id,
      name: zone.name,
      status: zone.status,
      registeredCustomers: seed.customers.totalRegistered,
      registeredPilots: seed.pilots.totalRegistered,
      onlinePilots: cumulative
        ? Math.round(seed.pilots.currentlyOnline * 0.85)
        : seed.pilots.currentlyOnline,
      totalRides: scaleCount(seed.rides.totalToday, scale, cumulative),
      completedRides: scaleCount(seed.rides.completed, scale, cumulative),
      cancelledRides: scaleCount(seed.rides.cancelled, scale, cumulative),
      grossBookingValueInr: scaleCount(seed.rides.grossBookingValueInr, scale, cumulative),
      isDemo: true,
    };
  });

  return { mode: getDataMode(), isDemo: true, period, rows };
}

export async function listHyderabadZoneRows(
  query: { preset?: DateRangePreset; from?: string; to?: string } = {},
  opsCityId: OpsCitySelection = "hyderabad",
) {
  const cityId = opsCityId === ALL_CITIES_ID ? "hyderabad" : opsCityId;
  return listZoneRows({ cityId, ...query });
}

export async function getHyderabadZoneDetail(
  zoneId: string,
  query: { preset?: DateRangePreset; from?: string; to?: string } = {},
) {
  if (!isZoneId(zoneId)) return null;
  return getZoneDetail(zoneId, query);
}

export { zoneReportToCsv, downloadCsv, getZoneAnalytics };