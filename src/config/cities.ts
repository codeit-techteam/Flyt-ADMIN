/** Operating cities — mirrored from FLYT-Backend `modules/geo/cities.ts`. */

export type FlytCityId = "hyderabad" | "kolkata";

export const ALL_CITIES_ID = "all" as const;
export type OpsCitySelection = FlytCityId | typeof ALL_CITIES_ID;

export type FlytCity = {
  id: FlytCityId;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  /** Inclusive operating radius used for GPS → city matching. */
  radiusKm: number;
  bounds: {
    northEast: { latitude: number; longitude: number };
    southWest: { latitude: number; longitude: number };
  };
};

export const FLYT_CITIES: Record<FlytCityId, FlytCity> = {
  hyderabad: {
    id: "hyderabad",
    name: "Hyderabad",
    state: "Telangana",
    latitude: 17.385,
    longitude: 78.4867,
    radiusKm: 60,
    bounds: {
      northEast: { latitude: 17.55, longitude: 78.55 },
      southWest: { latitude: 17.3, longitude: 78.3 },
    },
  },
  kolkata: {
    id: "kolkata",
    name: "Kolkata",
    state: "West Bengal",
    latitude: 22.5726,
    longitude: 88.3639,
    radiusKm: 70,
    bounds: {
      northEast: { latitude: 23.05, longitude: 88.55 },
      southWest: { latitude: 22.25, longitude: 88.15 },
    },
  },
};

export const FLYT_CITY_IDS = Object.keys(FLYT_CITIES) as FlytCityId[];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Nearest configured city whose radius contains the point, or null. */
export function findCityForLatLng(lat: number, lng: number): FlytCity | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { city: FlytCity; km: number } | null = null;
  for (const city of Object.values(FLYT_CITIES)) {
    const km = haversineKm(lat, lng, city.latitude, city.longitude);
    if (km > city.radiusKm) continue;
    if (!best || km < best.km) best = { city, km };
  }
  return best?.city ?? null;
}

export function resolveCityLabel(cityId: OpsCitySelection | null | undefined): string {
  if (!cityId || cityId === ALL_CITIES_ID) return "All cities";
  const city = FLYT_CITIES[cityId as FlytCityId];
  if (!city) return "Unknown location";
  return `${city.name} · ${city.state}`;
}

/** Omit from admin API query strings when filtering all cities. */
export function opsCityQueryValue(cityId: OpsCitySelection): string | undefined {
  return cityId === ALL_CITIES_ID ? undefined : cityId;
}

export function mapCenterForOpsCity(cityId: OpsCitySelection): { lat: number; lng: number } {
  if (cityId === ALL_CITIES_ID) {
    // Neutral midpoint between Hyderabad and Kolkata — not a Hyderabad claim.
    return { lat: 20.0, lng: 83.4 };
  }
  const city = FLYT_CITIES[cityId];
  return { lat: city.latitude, lng: city.longitude };
}