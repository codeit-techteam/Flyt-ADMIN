import { FLYT_CITIES, FLYT_CITY_IDS, type FlytCityId } from "@/config/cities";
import { getEnabledRideCategories, type RideCategoryConfig } from "@/config/ride-categories";
import { RIDE_MODES, type RideModeConfig } from "@/config/ride-modes";
import { OPERATIONAL_ZONES } from "@/config/zones";
import type { OperationalZone } from "@/types";

const SERVICE_AREA_IDS: Record<FlytCityId, string> = {
  hyderabad: "SA-HYD",
  kolkata: "SA-KOL",
};

export type ServiceAreaSummary = {
  id: string;
  city: string;
  state: string;
  country: string;
  status: "active";
  launchCity: boolean;
  slug: FlytCityId;
  /** Demo UI reference for Hyderabad; live metrics use `/admin/analytics/zones`. */
  zones: readonly OperationalZone[];
  rideCategories: RideCategoryConfig[];
  modes: RideModeConfig[];
  mapEditingSupported: false;
  zoneActivationSupported: false;
};

function buildServiceArea(cityId: FlytCityId): ServiceAreaSummary {
  const city = FLYT_CITIES[cityId];
  return {
    id: SERVICE_AREA_IDS[cityId],
    city: city.name,
    state: city.state,
    country: "India",
    status: "active",
    launchCity: cityId === "hyderabad",
    slug: cityId,
    zones: cityId === "hyderabad" ? OPERATIONAL_ZONES : [],
    rideCategories: getEnabledRideCategories(),
    modes: RIDE_MODES,
    mapEditingSupported: false,
    zoneActivationSupported: false,
  };
}

/** Hyderabad launch area — includes demo operational zone fixtures. */
export const HYDERABAD_SERVICE_AREA = buildServiceArea("hyderabad");

export function getConfiguredServiceAreas(): ServiceAreaSummary[] {
  return FLYT_CITY_IDS.map(buildServiceArea);
}

export function getServiceAreaBySlug(slug: string): ServiceAreaSummary | null {
  if (slug in FLYT_CITIES) {
    return buildServiceArea(slug as FlytCityId);
  }
  return null;
}

export function getHyderabadServiceArea(): ServiceAreaSummary {
  return HYDERABAD_SERVICE_AREA;
}