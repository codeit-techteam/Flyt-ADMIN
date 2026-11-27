/**
 * Pure Live Operations transformers / filters.
 * Keeps geographic correctness testable without React or network.
 */

import {
  ALL_CITIES_ID,
  FLYT_CITIES,
  findCityForLatLng,
  type FlytCityId,
  type OpsCitySelection,
} from "@/config/cities";
import { ALL_ZONES_ID } from "@/config/zones";
import type {
  LiveOperationsSnapshot,
  LivePilotPin,
  Ride,
  SosIncident,
  ZoneId,
} from "@/types";

export type LiveZoneRollup = {
  zoneId: string;
  code?: string;
  name?: string;
  city?: string;
  activeRides: number;
  openSos: number;
  searching: number;
  inProgress?: number;
};

/** Valid finite lat/lng pair suitable for map markers. */
export function isValidLatLng(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  if (lat == null || lng == null) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  // Reject (0,0) — almost never a real FLYT pickup in India ops.
  if (lat === 0 && lng === 0) return false;
  return true;
}

/** City slug for a ride from backend cityId, city name, or pickup GPS. Never defaults to Hyderabad. */
export function resolveRideOpsCityId(ride: Pick<Ride, "city" | "pickupLat" | "pickupLng"> & {
  cityId?: string | null;
}): FlytCityId | null {
  const id = (ride as { cityId?: string | null }).cityId?.toLowerCase();
  if (id === "hyderabad" || id === "kolkata") return id;
  const name = (ride.city ?? "").trim().toLowerCase();
  if (name === "hyderabad") return "hyderabad";
  if (name === "kolkata") return "kolkata";
  if (name === "unknown location" || !name) {
    /* fall through to GPS */
  } else if (name.includes("hyderabad")) {
    return "hyderabad";
  } else if (name.includes("kolkata")) {
    return "kolkata";
  }
  if (isValidLatLng(ride.pickupLat, ride.pickupLng)) {
    return findCityForLatLng(ride.pickupLat as number, ride.pickupLng as number)?.id ?? null;
  }
  return null;
}

/** Keep rides that belong to the selected ops city. "all" keeps everything. */
export function filterRidesByOpsCity(
  rides: Ride[],
  cityId: OpsCitySelection,
): Ride[] {
  if (cityId === ALL_CITIES_ID) return rides;
  return rides.filter((r) => resolveRideOpsCityId(r) === cityId);
}

export function filterPilotsByOpsCity(
  pilots: LivePilotPin[],
  cityId: OpsCitySelection,
): LivePilotPin[] {
  if (cityId === ALL_CITIES_ID) return pilots;
  const city = FLYT_CITIES[cityId];
  return pilots.filter((p) => {
    if (!isValidLatLng(p.latitude, p.longitude)) return false;
    const resolved = findCityForLatLng(p.latitude as number, p.longitude as number);
    return resolved?.id === city.id;
  });
}

export function filterSosByOpsCity(
  incidents: SosIncident[],
  cityId: OpsCitySelection,
): SosIncident[] {
  if (cityId === ALL_CITIES_ID) return incidents;
  const expected = FLYT_CITIES[cityId].name.toLowerCase();
  return incidents.filter((i) => {
    const name = (i.city ?? "").trim().toLowerCase();
    if (name && name !== "unknown location") {
      return name.includes(expected) || name === expected;
    }
    const any = i as SosIncident & {
      lastLatitude?: number | null;
      lastLongitude?: number | null;
      triggerLatitude?: number | null;
      triggerLongitude?: number | null;
    };
    const lat = any.lastLatitude ?? any.triggerLatitude;
    const lng = any.lastLongitude ?? any.triggerLongitude;
    if (!isValidLatLng(lat, lng)) return false;
    return findCityForLatLng(lat as number, lng as number)?.id === cityId;
  });
}

export function filterRidesByZone(rides: Ride[], zoneId: string): Ride[] {
  if (zoneId === ALL_ZONES_ID) return rides;
  return rides.filter((r) => {
    if (r.zoneId === zoneId) return true;
    // Backend UUID zone ids may not match kebab ZoneId — also match via string cast
    return String(r.zoneId) === zoneId;
  });
}

/**
 * Zone filter for SOS: keep incidents whose zoneId matches, or whose rideId
 * is in the filtered active rides (when zoneId on SOS is null).
 */
export function filterSosByZone(
  incidents: SosIncident[],
  zoneId: string,
  zoneRideIds: Set<string>,
): SosIncident[] {
  if (zoneId === ALL_ZONES_ID) return incidents;
  return incidents.filter((i) => {
    if (i.zoneId && String(i.zoneId) === zoneId) return true;
    if (i.rideId && zoneRideIds.has(i.rideId)) return true;
    return false;
  });
}

export function computeLiveCounts(
  rides: Ride[],
  openSos: SosIncident[],
  pilots?: LivePilotPin[],
): LiveOperationsSnapshot["counts"] {
  return {
    activeRides: rides.length,
    searching: rides.filter((r) => r.status === "searching" || r.status === "requested").length,
    inProgress: rides.filter((r) =>
      ["assigned", "arrived", "in_progress"].includes(r.status),
    ).length,
    openSos: openSos.length,
    criticalSos: openSos.filter((i) => i.severity === "critical").length,
    onlinePilots: pilots?.filter((p) => p.availability === "online").length,
    busyPilots: pilots?.filter((p) => p.availability === "busy").length,
    stalePilotLocations: pilots?.filter((p) => p.stale).length,
  };
}

/** Operator-facing short label — never derive from a UUID. */
export function zoneShortLabel(code?: string | null, name?: string | null): string {
  const fromParts = (raw: string) => {
    const parts = raw.split(/[\s_-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return parts
        .map((p) => p[0])
        .join("")
        .slice(0, 3)
        .toUpperCase();
    }
    return raw.slice(0, 3).toUpperCase();
  };
  if (code?.trim()) return fromParts(code.trim());
  if (name?.trim()) return fromParts(name.trim());
  return "ZN";
}

/** Operator-facing zone title — never use a raw UUID as the primary label. */
export function zoneDisplayName(
  row: { name?: string | null; code?: string | null; zoneId?: string | null },
): string {
  if (row.name?.trim()) return row.name.trim();
  if (row.code?.trim()) return row.code.trim().replace(/_/g, " ");
  return "Unnamed zone";
}

/** Normalize vehicle category codes for markers and list labels. */
export function normalizeVehicleCategory(
  code?: string | null,
): "bike" | "auto" | "car" | "other" {
  const c = (code ?? "").trim().toUpperCase();
  if (!c) return "other";
  if (c.includes("BIKE") || c.includes("CYCLE") || c.includes("SCOOT")) return "bike";
  if (c.includes("AUTO") || c.includes("RICKSHAW") || c.includes("3W")) return "auto";
  if (
    c.includes("CAB") ||
    c.includes("CAR") ||
    c.includes("SEDAN") ||
    c.includes("SUV") ||
    c.includes("MINI") ||
    c.includes("XL") ||
    c.includes("PREMIUM")
  ) {
    return "car";
  }
  return "other";
}

export function vehicleCategoryLabel(code?: string | null): string {
  switch (normalizeVehicleCategory(code)) {
    case "bike":
      return "Bike";
    case "auto":
      return "Auto";
    case "car":
      return "Car";
    default:
      return code?.trim() ? code.trim() : "Vehicle";
  }
}

/** Build byZone rollups from rides + SOS when backend omits byZone. */
export function buildByZoneFromRides(
  rides: Ride[],
  openSos: SosIncident[],
  backendRows?: LiveZoneRollup[],
): LiveOperationsSnapshot["byZone"] {
  if (backendRows && backendRows.length > 0) {
    // Preserve backend name/code/city — stripping them caused UUID-only zone cards.
    return backendRows.map((row) => ({
      zoneId: row.zoneId as ZoneId,
      code: row.code,
      name: row.name,
      city: row.city,
      activeRides: row.activeRides,
      openSos: row.openSos,
      searching: row.searching,
      inProgress: row.inProgress,
    }));
  }

  const map = new Map<
    string,
    {
      zoneId: string;
      code?: string;
      name?: string;
      city?: string;
      activeRides: number;
      openSos: number;
      searching: number;
    }
  >();

  for (const ride of rides) {
    const zid = ride.zoneId ? String(ride.zoneId) : "";
    if (!zid) continue;
    const rideZone = ride as Ride & { zoneName?: string | null; zoneCode?: string | null };
    const row = map.get(zid) ?? {
      zoneId: zid,
      code: rideZone.zoneCode ?? undefined,
      name: rideZone.zoneName ?? undefined,
      city: ride.city ?? undefined,
      activeRides: 0,
      openSos: 0,
      searching: 0,
    };
    row.activeRides += 1;
    if (ride.status === "searching" || ride.status === "requested") row.searching += 1;
    map.set(zid, row);
  }

  for (const sos of openSos) {
    const zid = sos.zoneId ? String(sos.zoneId) : "";
    if (!zid) continue;
    const row = map.get(zid) ?? {
      zoneId: zid,
      activeRides: 0,
      openSos: 0,
      searching: 0,
    };
    row.openSos += 1;
    map.set(zid, row);
  }

  return Array.from(map.values()).map((row) => ({
    zoneId: row.zoneId as ZoneId,
    code: row.code,
    name: row.name,
    city: row.city,
    activeRides: row.activeRides,
    openSos: row.openSos,
    searching: row.searching,
  }));
}

/** Map center: prefer live pin centroid, else selected city, else India midpoint. Never invent ride coords. */
export function mapCenterForLiveOps(
  cityId: OpsCitySelection,
  pins?: Array<{ lat: number; lng: number }>,
): { lat: number; lng: number; isFallback: boolean } {
  if (pins && pins.length > 0) {
    const lat = pins.reduce((s, p) => s + p.lat, 0) / pins.length;
    const lng = pins.reduce((s, p) => s + p.lng, 0) / pins.length;
    return { lat, lng, isFallback: false };
  }
  if (cityId !== ALL_CITIES_ID) {
    const city = FLYT_CITIES[cityId];
    return { lat: city.latitude, lng: city.longitude, isFallback: true };
  }
  // Neutral India midpoint between Hyderabad and Kolkata — not a city claim.
  return { lat: 20.0, lng: 83.4, isFallback: true };
}

/** Apply a validated pilot GPS socket payload onto an existing pin list. */
export function applyPilotLocationEvent(
  pilots: LivePilotPin[],
  payload: {
    pilotId?: string;
    availability?: string;
    status?: string;
    latitude?: number | null;
    longitude?: number | null;
    heading?: number | null;
    speedMps?: number | null;
    accuracyM?: number | null;
    recordedAt?: string | null;
    stale?: boolean;
    rideId?: string | null;
  },
): LivePilotPin[] {
  const pilotId = payload.pilotId;
  if (!pilotId) return pilots;

  const availabilityRaw = (payload.availability ?? payload.status ?? "").toUpperCase();
  const goingOffline = availabilityRaw === "OFFLINE";

  if (goingOffline) {
    return pilots.filter((p) => p.id !== pilotId);
  }

  const lat = payload.latitude;
  const lng = payload.longitude;
  const hasCoords = isValidLatLng(lat, lng);
  const city = hasCoords
    ? findCityForLatLng(lat as number, lng as number)
    : null;

  // Never invent "online" from a bare GPS tick — only explicit ONLINE/BUSY.
  const nextAvailability: LivePilotPin["availability"] | null =
    availabilityRaw === "BUSY"
      ? "busy"
      : availabilityRaw === "ONLINE"
        ? "online"
        : null;

  const existing = pilots.find((p) => p.id === pilotId);
  if (!existing) {
    if (!hasCoords || !nextAvailability) return pilots;
    return [
      ...pilots,
      {
        id: pilotId,
        name: "Pilot",
        availability: nextAvailability,
        latitude: lat as number,
        longitude: lng as number,
        heading: payload.heading ?? null,
        speedMps: payload.speedMps ?? null,
        accuracyM: payload.accuracyM ?? null,
        recordedAt: payload.recordedAt ?? new Date().toISOString(),
        stale: Boolean(payload.stale),
        activeRideId: payload.rideId ?? null,
        cityId: city?.id ?? null,
        city: city?.name ?? null,
      },
    ];
  }

  return pilots.map((p) => {
    if (p.id !== pilotId) return p;
    return {
      ...p,
      availability: nextAvailability ?? p.availability,
      latitude: hasCoords ? (lat as number) : p.latitude,
      longitude: hasCoords ? (lng as number) : p.longitude,
      heading: payload.heading ?? p.heading ?? null,
      speedMps: payload.speedMps ?? p.speedMps ?? null,
      accuracyM: payload.accuracyM ?? p.accuracyM ?? null,
      recordedAt: payload.recordedAt ?? p.recordedAt,
      // Omitted stale must not clear a previously-stale pin to "live".
      stale: payload.stale ?? p.stale,
      activeRideId: payload.rideId !== undefined ? payload.rideId : p.activeRideId,
      cityId: city?.id ?? p.cityId ?? null,
      city: city?.name ?? p.city ?? null,
    };
  });
}

export type PilotStatusFilter =
  | "all"
  | "online"
  | "available"
  | "busy"
  | "stale"
  | "offline";

export function filterPilotsByStatus(
  pilots: LivePilotPin[],
  filter: PilotStatusFilter,
): LivePilotPin[] {
  switch (filter) {
    case "online":
      return pilots.filter((p) => p.availability === "online" || p.availability === "busy");
    case "available":
      return pilots.filter((p) => p.availability === "online" && !p.stale);
    case "busy":
      return pilots.filter((p) => p.availability === "busy");
    case "stale":
      return pilots.filter((p) => p.stale);
    case "offline":
      return pilots.filter((p) => p.availability === "offline");
    default:
      return pilots;
  }
}

export type RideStatusFilter =
  | "all"
  | "searching"
  | "assigned"
  | "arrived"
  | "in_progress"
  | "scheduled";

export function filterRidesByStatus(rides: Ride[], filter: RideStatusFilter): Ride[] {
  if (filter === "all") return rides;
  if (filter === "searching") {
    return rides.filter((r) => r.status === "searching" || r.status === "requested");
  }
  if (filter === "assigned") {
    return rides.filter((r) => r.status === "assigned");
  }
  if (filter === "arrived") {
    return rides.filter((r) => r.status === "arrived");
  }
  if (filter === "in_progress") {
    return rides.filter((r) => r.status === "in_progress");
  }
  if (filter === "scheduled") {
    return rides.filter((r) => r.rideType === "scheduled");
  }
  return rides;
}
