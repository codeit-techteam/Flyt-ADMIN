import { describe, expect, it } from "vitest";
import {
  applyPilotLocationEvent,
  buildByZoneFromRides,
  filterPilotsByOpsCity,
  filterRidesByOpsCity,
  filterSosByOpsCity,
  isValidLatLng,
  mapCenterForLiveOps,
  normalizeVehicleCategory,
  resolveRideOpsCityId,
  zoneDisplayName,
  zoneShortLabel,
} from "./live-operations";
import type { LivePilotPin, Ride, SosIncident } from "@/types";

function ride(partial: Partial<Ride> & Pick<Ride, "id" | "pickupLat" | "pickupLng" | "city">): Ride {
  return {
    customerName: "Test",
    customerId: "c1",
    pilotName: null,
    pilotId: null,
    pickup: "Pickup",
    destination: "Drop",
    dropLat: null,
    dropLng: null,
    status: "searching",
    vehicleCategory: "auto",
    mode: "standard",
    rideType: "immediate",
    scheduledPickupAt: null,
    zoneId: null,
    fareInr: 100,
    paymentStatus: "pending",
    requestedAt: new Date().toISOString(),
    completedAt: null,
    ...partial,
  };
}

describe("live-operations geographic filters", () => {
  it("rejects invalid coordinates", () => {
    expect(isValidLatLng(null, null)).toBe(false);
    expect(isValidLatLng(0, 0)).toBe(false);
    expect(isValidLatLng(91, 88)).toBe(false);
    expect(isValidLatLng(22.57, 88.36)).toBe(true);
  });

  it("resolves Kolkata vs Hyderabad from pickup GPS", () => {
    expect(
      resolveRideOpsCityId(
        ride({
          id: "k1",
          city: "Unknown location",
          pickupLat: 22.5726,
          pickupLng: 88.3639,
        }),
      ),
    ).toBe("kolkata");
    expect(
      resolveRideOpsCityId(
        ride({
          id: "h1",
          city: "Unknown location",
          pickupLat: 17.4435,
          pickupLng: 78.3772,
        }),
      ),
    ).toBe("hyderabad");
  });

  it("does not place a Kolkata ride in the Hyderabad ops view", () => {
    const kolkata = ride({
      id: "k1",
      city: "Kolkata",
      pickupLat: 22.5726,
      pickupLng: 88.3639,
    });
    const hyderabad = ride({
      id: "h1",
      city: "Hyderabad",
      pickupLat: 17.4435,
      pickupLng: 78.3772,
    });
    const hydView = filterRidesByOpsCity([kolkata, hyderabad], "hyderabad");
    const kolView = filterRidesByOpsCity([kolkata, hyderabad], "kolkata");
    expect(hydView.map((r) => r.id)).toEqual(["h1"]);
    expect(kolView.map((r) => r.id)).toEqual(["k1"]);
  });

  it("keeps both cities when ops city is all", () => {
    const rides = [
      ride({ id: "k1", city: "Kolkata", pickupLat: 22.57, pickupLng: 88.36 }),
      ride({ id: "h1", city: "Hyderabad", pickupLat: 17.44, pickupLng: 78.37 }),
    ];
    expect(filterRidesByOpsCity(rides, "all")).toHaveLength(2);
  });

  it("filters SOS by city GPS without Hyderabad fallback", () => {
    const incidents = [
      {
        id: "s-kol",
        rideId: "",
        reporter: "customer",
        reporterName: "S1",
        pilotName: "—",
        severity: "high",
        status: "open",
        city: "Unknown location",
        zoneId: null,
        summary: "SOS",
        openedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLatitude: 22.5726,
        lastLongitude: 88.3639,
      },
      {
        id: "s-hyd",
        rideId: "",
        reporter: "customer",
        reporterName: "S2",
        pilotName: "—",
        severity: "high",
        status: "open",
        city: "Unknown location",
        zoneId: null,
        summary: "SOS",
        openedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLatitude: 17.4435,
        lastLongitude: 78.3772,
      },
    ] as Array<
      SosIncident & { lastLatitude?: number | null; lastLongitude?: number | null }
    >;

    expect(filterSosByOpsCity(incidents, "kolkata").map((i) => i.id)).toEqual(["s-kol"]);
    expect(filterSosByOpsCity(incidents, "hyderabad").map((i) => i.id)).toEqual(["s-hyd"]);
  });

  it("does not use Hyderabad as the all-cities map center", () => {
    const center = mapCenterForLiveOps("all");
    expect(center.lat).not.toBe(17.385);
    expect(center.lng).not.toBe(78.4867);
    expect(center.isFallback).toBe(true);
  });

  it("centers Kolkata ops on Kolkata when empty", () => {
    const center = mapCenterForLiveOps("kolkata");
    expect(center.lat).toBeCloseTo(22.5726, 2);
    expect(center.lng).toBeCloseTo(88.3639, 2);
    expect(center.isFallback).toBe(true);
  });

  it("prefers live pin centroid over city default", () => {
    const center = mapCenterForLiveOps("hyderabad", [
      { lat: 22.5726, lng: 88.3639 },
      { lat: 22.58, lng: 88.37 },
    ]);
    expect(center.isFallback).toBe(false);
    expect(center.lat).toBeGreaterThan(22);
    expect(center.lng).toBeGreaterThan(88);
  });

  it("applies Kolkata GPS socket updates without Hyderabad drift", () => {
    const pilots: LivePilotPin[] = [
      {
        id: "p1",
        name: "Pilot A",
        availability: "online",
        latitude: 22.57,
        longitude: 88.36,
        recordedAt: new Date().toISOString(),
        stale: false,
      },
    ];
    const next = applyPilotLocationEvent(pilots, {
      pilotId: "p1",
      latitude: 22.58,
      longitude: 88.37,
      heading: 90,
      recordedAt: new Date().toISOString(),
      stale: false,
    });
    expect(next[0]?.latitude).toBeCloseTo(22.58, 2);
    expect(next[0]?.longitude).toBeCloseTo(88.37, 2);
    expect(next[0]?.cityId).toBe("kolkata");
  });

  it("removes pilots on offline socket events", () => {
    const pilots: LivePilotPin[] = [
      {
        id: "p1",
        name: "Pilot A",
        availability: "online",
        latitude: 22.57,
        longitude: 88.36,
        recordedAt: new Date().toISOString(),
        stale: false,
      },
    ];
    expect(applyPilotLocationEvent(pilots, { pilotId: "p1", status: "OFFLINE" })).toEqual([]);
  });

  it("does not invent online from GPS ticks without availability", () => {
    const empty = applyPilotLocationEvent([], {
      pilotId: "ghost",
      latitude: 17.44,
      longitude: 78.38,
      recordedAt: new Date().toISOString(),
    });
    expect(empty).toEqual([]);

    const existing: LivePilotPin[] = [
      {
        id: "p1",
        name: "Pilot A",
        availability: "busy",
        latitude: 17.44,
        longitude: 78.38,
        recordedAt: new Date().toISOString(),
        stale: false,
      },
    ];
    const next = applyPilotLocationEvent(existing, {
      pilotId: "p1",
      latitude: 17.45,
      longitude: 78.39,
      recordedAt: new Date().toISOString(),
    });
    expect(next[0]?.availability).toBe("busy");
    expect(next[0]?.latitude).toBeCloseTo(17.45, 2);
  });

  it("filters pilots by GPS city — Kolkata pilot never appears in Hyderabad view", () => {
    const pilots: LivePilotPin[] = [
      {
        id: "pk",
        name: "Kolkata Pilot",
        availability: "online",
        latitude: 22.5726,
        longitude: 88.3639,
        recordedAt: new Date().toISOString(),
        stale: false,
      },
      {
        id: "ph",
        name: "Hyd Pilot",
        availability: "online",
        latitude: 17.4435,
        longitude: 78.3772,
        recordedAt: new Date().toISOString(),
        stale: false,
      },
    ];
    expect(filterPilotsByOpsCity(pilots, "hyderabad").map((p) => p.id)).toEqual(["ph"]);
    expect(filterPilotsByOpsCity(pilots, "kolkata").map((p) => p.id)).toEqual(["pk"]);
  });

  it("preserves backend zone name/code instead of stripping to UUID-only rows", () => {
    const rows = buildByZoneFromRides([], [], [
      {
        zoneId: "6d5519af-76b3-4063-b3f4-87c83c152314",
        code: "KOL_METRO",
        name: "Kolkata Metro",
        city: "Kolkata",
        activeRides: 2,
        openSos: 0,
        searching: 1,
      },
    ]);
    expect(rows[0]?.name).toBe("Kolkata Metro");
    expect(rows[0]?.code).toBe("KOL_METRO");
    expect(rows[0]?.city).toBe("Kolkata");
    expect(zoneDisplayName(rows[0]!)).toBe("Kolkata Metro");
    expect(zoneShortLabel(rows[0]?.code, rows[0]?.name)).toBe("KM");
  });

  it("does not treat omitted socket stale as live when pilot was already stale", () => {
    const pilots: LivePilotPin[] = [
      {
        id: "p1",
        name: "Pilot A",
        availability: "online",
        latitude: 22.57,
        longitude: 88.36,
        recordedAt: new Date().toISOString(),
        stale: true,
      },
    ];
    const next = applyPilotLocationEvent(pilots, {
      pilotId: "p1",
      latitude: 22.58,
      longitude: 88.37,
      recordedAt: new Date().toISOString(),
    });
    expect(next[0]?.stale).toBe(true);
  });

  it("maps CAB/BIKE/AUTO codes to vehicle marker families", () => {
    expect(normalizeVehicleCategory("CAB")).toBe("car");
    expect(normalizeVehicleCategory("BIKE")).toBe("bike");
    expect(normalizeVehicleCategory("AUTO")).toBe("auto");
  });
});
