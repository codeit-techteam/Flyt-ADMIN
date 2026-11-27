"use client";

import { Map as GoogleMap, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useMemo, useRef } from "react";
import { isAdminMapsConfigured } from "@/config/maps";
import {
  isValidLatLng,
  normalizeVehicleCategory,
  vehicleCategoryLabel,
} from "@/lib/live-operations";
import type { LiveOperationsSnapshot, LivePilotPin, Ride, SosIncident } from "@/types";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: "ride" | "sos" | "pilot" | "pickup" | "drop" | "pilot-stale";
  heading?: number | null;
  selected?: boolean;
  vehicleCategory?: string | null;
  availability?: LivePilotPin["availability"] | null;
};

type RideRoute = {
  id: string;
  path: Array<{ lat: number; lng: number }>;
  color: string;
  selected: boolean;
};

/** India geographic midpoint — empty-state fallback only, never a live Pilot claim. */
const INDIA_FALLBACK_CENTER = { lat: 20.0, lng: 83.4 };

function pinsFromSnapshot(
  snapshot: LiveOperationsSnapshot,
  opts: {
    showStalePilots: boolean;
    selectedPilotId: string | null;
    selectedRideId: string | null;
  },
): MapPin[] {
  const pins: MapPin[] = [];
  const pilotById = new Map((snapshot.pilots ?? []).map((p) => [p.id, p]));

  for (const ride of snapshot.activeRides) {
    if (isValidLatLng(ride.pickupLat, ride.pickupLng)) {
      pins.push({
        id: `pickup-${ride.id}`,
        lat: ride.pickupLat as number,
        lng: ride.pickupLng as number,
        label: `Pickup · ${ride.customerName}`,
        kind: "pickup",
        selected: opts.selectedRideId === ride.id,
      });
    }

    if (isValidLatLng(ride.dropLat, ride.dropLng)) {
      pins.push({
        id: `drop-${ride.id}`,
        lat: ride.dropLat as number,
        lng: ride.dropLng as number,
        label: `Drop · ${ride.destination}`,
        kind: "drop",
        selected: opts.selectedRideId === ride.id,
      });
    }

    const pilotLoc = ride.pilotLocation;
    const assignedPilot = ride.pilotId ? pilotById.get(ride.pilotId) : undefined;
    if (
      pilotLoc &&
      isValidLatLng(pilotLoc.latitude, pilotLoc.longitude) &&
      (!pilotLoc.stale || opts.showStalePilots)
    ) {
      pins.push({
        id: `pilot-on-ride-${ride.pilotId ?? ride.id}`,
        lat: pilotLoc.latitude as number,
        lng: pilotLoc.longitude as number,
        label: `${vehicleCategoryLabel(assignedPilot?.vehicleCategory ?? ride.vehicleCategory)} · ${ride.pilotName ?? "Assigned"}`,
        kind: pilotLoc.stale ? "pilot-stale" : "pilot",
        heading: pilotLoc.heading ?? null,
        selected: opts.selectedRideId === ride.id || opts.selectedPilotId === ride.pilotId,
        vehicleCategory: assignedPilot?.vehicleCategory ?? ride.vehicleCategory,
        availability: "busy",
      });
    }
  }

  for (const pilot of snapshot.pilots ?? []) {
    if (!isValidLatLng(pilot.latitude, pilot.longitude)) continue;
    if (pins.some((p) => p.id === `pilot-on-ride-${pilot.id}`)) continue;
    if (pilot.stale && !opts.showStalePilots) continue;
    pins.push({
      id: `pilot-${pilot.id}`,
      lat: pilot.latitude as number,
      lng: pilot.longitude as number,
      label: `${pilot.name} · ${vehicleCategoryLabel(pilot.vehicleCategory)} · ${
        pilot.stale ? "GPS stale" : pilot.availability
      }`,
      kind: pilot.stale ? "pilot-stale" : "pilot",
      heading: pilot.heading ?? null,
      selected: opts.selectedPilotId === pilot.id,
      vehicleCategory: pilot.vehicleCategory,
      availability: pilot.availability,
    });
  }

  for (const sos of snapshot.openSos) {
    const coords = sosCoords(sos);
    if (!coords) continue;
    pins.push({
      id: `sos-${sos.id}`,
      lat: coords.lat,
      lng: coords.lng,
      label: `SOS · ${sos.id}`,
      kind: "sos",
    });
  }

  return pins;
}

function routesFromSnapshot(
  snapshot: LiveOperationsSnapshot,
  selectedRideId: string | null,
): RideRoute[] {
  const routes: RideRoute[] = [];
  for (const ride of snapshot.activeRides) {
    const path = rideRoutePath(ride);
    if (path.length < 2) continue;
    const selected = selectedRideId === ride.id;
    const inProgress = ride.status === "in_progress";
    routes.push({
      id: `route-${ride.id}`,
      path,
      color: selected ? "#7C3AED" : inProgress ? "#105C3A" : "#2563EB",
      selected,
    });
  }
  return routes;
}

/** Straight operational segments — no fabricated Google Routes on every GPS tick. */
function rideRoutePath(ride: Ride): Array<{ lat: number; lng: number }> {
  const path: Array<{ lat: number; lng: number }> = [];
  const pilotLoc = ride.pilotLocation;
  const canUsePilot =
    pilotLoc &&
    !pilotLoc.stale &&
    isValidLatLng(pilotLoc.latitude, pilotLoc.longitude);

  if (
    canUsePilot &&
    ["assigned", "arrived", "searching", "requested"].includes(ride.status) &&
    isValidLatLng(ride.pickupLat, ride.pickupLng)
  ) {
    path.push({
      lat: pilotLoc!.latitude as number,
      lng: pilotLoc!.longitude as number,
    });
    path.push({ lat: ride.pickupLat as number, lng: ride.pickupLng as number });
    return path;
  }

  if (ride.status === "in_progress") {
    if (canUsePilot) {
      path.push({
        lat: pilotLoc!.latitude as number,
        lng: pilotLoc!.longitude as number,
      });
    } else if (isValidLatLng(ride.pickupLat, ride.pickupLng)) {
      path.push({ lat: ride.pickupLat as number, lng: ride.pickupLng as number });
    }
    if (isValidLatLng(ride.dropLat, ride.dropLng)) {
      path.push({ lat: ride.dropLat as number, lng: ride.dropLng as number });
    }
  }

  return path;
}

function sosCoords(sos: SosIncident): { lat: number; lng: number } | null {
  const anySos = sos as SosIncident & {
    lastLatitude?: number | null;
    lastLongitude?: number | null;
    triggerLatitude?: number | null;
    triggerLongitude?: number | null;
    location?: { latitude?: number; longitude?: number } | null;
  };
  if (isValidLatLng(anySos.lastLatitude, anySos.lastLongitude)) {
    return { lat: Number(anySos.lastLatitude), lng: Number(anySos.lastLongitude) };
  }
  if (isValidLatLng(anySos.triggerLatitude, anySos.triggerLongitude)) {
    return { lat: Number(anySos.triggerLatitude), lng: Number(anySos.triggerLongitude) };
  }
  if (isValidLatLng(anySos.location?.latitude, anySos.location?.longitude)) {
    return { lat: Number(anySos.location!.latitude), lng: Number(anySos.location!.longitude) };
  }
  return null;
}

function FitBoundsController({
  pins,
  focusTarget,
  defaultCenter,
  fitToken,
}: {
  pins: MapPin[];
  focusTarget?: { lat: number; lng: number } | null;
  defaultCenter: { lat: number; lng: number };
  /** Changes only when Admin explicitly asks to re-fit (city change, Fit button, ride select). */
  fitToken: string;
}) {
  const map = useMap();
  const lastToken = useRef<string>("");

  useEffect(() => {
    if (!map || typeof google === "undefined") return;
    // Do not re-fit on every GPS tick — only when fitToken changes.
    if (lastToken.current === fitToken) return;
    lastToken.current = fitToken;

    if (focusTarget && isValidLatLng(focusTarget.lat, focusTarget.lng)) {
      map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
      map.setZoom(14);
      return;
    }

    if (pins.length === 0) {
      map.setCenter(defaultCenter);
      map.setZoom(5);
      return;
    }
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0]!.lat, lng: pins[0]!.lng });
      map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    pins.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 56);
  }, [map, pins, focusTarget, defaultCenter, fitToken]);

  return null;
}

function FollowSelectedController({
  enabled,
  target,
}: {
  enabled: boolean;
  target: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const last = useRef<string>("");

  useEffect(() => {
    if (!enabled || !map || !target) return;
    if (!isValidLatLng(target.lat, target.lng)) return;
    const key = `${target.lat.toFixed(5)},${target.lng.toFixed(5)}`;
    if (last.current === key) return;
    last.current = key;
    map.panTo({ lat: target.lat, lng: target.lng });
  }, [enabled, map, target]);

  return null;
}

function RidePolylines({ routes }: { routes: RideRoute[] }) {
  const map = useMap();
  const drawn = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || typeof google === "undefined") return;
    for (const line of drawn.current) line.setMap(null);
    drawn.current = routes.map(
      (route) =>
        new google.maps.Polyline({
          map,
          path: route.path,
          geodesic: true,
          strokeColor: route.color,
          strokeOpacity: route.selected ? 0.95 : 0.7,
          strokeWeight: route.selected ? 5 : 3.5,
          zIndex: route.selected ? 80 : 40,
        }),
    );
    return () => {
      for (const line of drawn.current) line.setMap(null);
      drawn.current = [];
    };
  }, [map, routes]);

  return null;
}

function markerColor(pin: MapPin): string {
  if (pin.selected) return "#7C3AED";
  switch (pin.kind) {
    case "sos":
      return "#DC2626";
    case "pilot-stale":
      return "#D97706";
    case "pilot":
      if (pin.availability === "busy") return "#0F766E";
      return "#105C3A";
    case "pickup":
      return "#2563EB";
    case "drop":
      return "#7C3AED";
    default:
      return "#0F766E";
  }
}

/** Vehicle-aware SVG paths — distinguishable without opening every Pilot card. */
const PATH_BIKE =
  "M -2.2,1.2 C -2.2,0.4 -1.5,-0.2 -0.7,-0.2 C 0,-0.2 0.5,0.2 0.7,0.7 L 1.2,0.7 L 1.6,-0.6 L 0.4,-0.6 L 0.1,-1.2 L 2.0,-1.2 L 2.4,0.7 L 2.6,0.7 C 3.3,0.7 3.8,1.3 3.8,2.0 C 3.8,2.7 3.3,3.2 2.6,3.2 C 1.9,3.2 1.4,2.7 1.4,2.0 L -0.4,2.0 C -0.4,2.7 -0.9,3.2 -1.6,3.2 C -2.3,3.2 -2.8,2.7 -2.8,2.0 C -2.8,1.6 -2.6,1.3 -2.2,1.2 Z";
const PATH_AUTO =
  "M -1.8,1.6 L -1.5,-0.4 L -0.6,-1.6 L 1.4,-1.6 L 2.2,-0.2 L 2.2,1.6 L 1.6,1.6 L 1.6,2.2 L 0.8,2.2 L 0.8,1.6 L -0.6,1.6 L -0.6,2.2 L -1.4,2.2 L -1.4,1.6 Z M -0.8,-0.8 L 1.0,-0.8 L 1.4,0.4 L -1.2,0.4 Z";
const PATH_CAR =
  "M -2.4,0.6 L -1.8,-0.8 C -1.6,-1.3 -1.1,-1.6 -0.5,-1.6 L 0.8,-1.6 C 1.4,-1.6 1.9,-1.3 2.1,-0.8 L 2.6,0.6 L 2.6,1.6 L 2.0,1.6 L 2.0,2.1 L 1.2,2.1 L 1.2,1.6 L -1.0,1.6 L -1.0,2.1 L -1.8,2.1 L -1.8,1.6 L -2.4,1.6 Z M -1.4,-0.5 L 1.4,-0.5 L 1.7,0.4 L -1.7,0.4 Z";
const PATH_ARROW = "M 0,-2 L 1.5,2 L 0,1.2 L -1.5,2 Z";
const PATH_CIRCLE =
  "M 0,-2.2 C -1.2,-2.2 -2.2,-1.2 -2.2,0 C -2.2,1.2 -1.2,2.2 0,2.2 C 1.2,2.2 2.2,1.2 2.2,0 C 2.2,-1.2 1.2,-2.2 0,-2.2 Z";

function iconPathForPin(pin: MapPin): string {
  if (pin.kind === "pilot" || pin.kind === "pilot-stale") {
    switch (normalizeVehicleCategory(pin.vehicleCategory)) {
      case "bike":
        return PATH_BIKE;
      case "auto":
        return PATH_AUTO;
      case "car":
        return PATH_CAR;
      default:
        return PATH_ARROW;
    }
  }
  return PATH_CIRCLE;
}

function MapCanvas({
  snapshot,
  showRides = true,
  showSos = true,
  showPilots = true,
  showStalePilots = false,
  followSelected = false,
  className,
  defaultCenter = INDIA_FALLBACK_CENTER,
  isFallbackCenter = false,
  focusTarget = null,
  selectedPilotId = null,
  selectedRideId = null,
  fitToken,
  onPilotSelect,
  onRideSelect,
}: {
  snapshot: LiveOperationsSnapshot;
  showRides?: boolean;
  showSos?: boolean;
  showPilots?: boolean;
  showStalePilots?: boolean;
  followSelected?: boolean;
  className?: string;
  defaultCenter?: { lat: number; lng: number };
  isFallbackCenter?: boolean;
  focusTarget?: { lat: number; lng: number } | null;
  selectedPilotId?: string | null;
  selectedRideId?: string | null;
  fitToken: string;
  onPilotSelect?: (pilot: LivePilotPin) => void;
  onRideSelect?: (rideId: string) => void;
}) {
  const pins = useMemo(
    () =>
      pinsFromSnapshot(snapshot, {
        showStalePilots,
        selectedPilotId,
        selectedRideId,
      }).filter((p) => {
        if ((p.kind === "ride" || p.kind === "pickup" || p.kind === "drop") && !showRides) {
          return false;
        }
        if (p.kind === "sos" && !showSos) return false;
        if ((p.kind === "pilot" || p.kind === "pilot-stale") && !showPilots) return false;
        return true;
      }),
    [snapshot, showRides, showSos, showPilots, showStalePilots, selectedPilotId, selectedRideId],
  );

  const routes = useMemo(
    () => (showRides ? routesFromSnapshot(snapshot, selectedRideId) : []),
    [snapshot, selectedRideId, showRides],
  );

  const livePinCount = pins.filter((p) => p.kind === "pilot" || p.kind === "pickup").length;

  const handleMarkerClick = (pin: MapPin) => {
    if (pin.id.startsWith("pilot-")) {
      const pilotId = pin.id.replace(/^pilot-(on-ride-)?/, "");
      const pilot = (snapshot.pilots ?? []).find((p) => p.id === pilotId);
      if (pilot) onPilotSelect?.(pilot);
      else if (pin.id.startsWith("pilot-on-ride-")) {
        const rideId = snapshot.activeRides.find(
          (r) => r.pilotId === pilotId || `pilot-on-ride-${r.pilotId}` === pin.id,
        )?.id;
        if (rideId) onRideSelect?.(rideId);
      }
      return;
    }
    if (pin.id.startsWith("pickup-") || pin.id.startsWith("drop-")) {
      const rideId = pin.id.replace(/^(pickup|drop)-/, "");
      onRideSelect?.(rideId);
    }
  };

  return (
    <div className="relative">
      <div
        className={className ?? "h-[480px] w-full overflow-hidden rounded-xl border border-border"}
      >
        <GoogleMap
          defaultCenter={defaultCenter}
          defaultZoom={livePinCount > 0 ? 12 : 5}
          gestureHandling="greedy"
          disableDefaultUI={false}
          mapTypeControl
          streetViewControl={false}
          fullscreenControl
          style={{ width: "100%", height: "100%" }}
        >
          <FitBoundsController
            pins={pins}
            focusTarget={focusTarget}
            defaultCenter={defaultCenter}
            fitToken={fitToken}
          />
          <FollowSelectedController enabled={followSelected} target={focusTarget} />
          <RidePolylines routes={routes} />
          {pins.map((pin) => {
            const color = markerColor(pin);
            const heading = pin.heading != null && Number.isFinite(pin.heading) ? pin.heading : 0;
            const isPilot = pin.kind === "pilot" || pin.kind === "pilot-stale";
            const vehicle = normalizeVehicleCategory(pin.vehicleCategory);
            const usesVehicleIcon = isPilot && vehicle !== "other";
            return (
              <Marker
                key={pin.id}
                position={{ lat: pin.lat, lng: pin.lng }}
                title={pin.label}
                onClick={() => handleMarkerClick(pin)}
                icon={{
                  path: iconPathForPin(pin),
                  scale: pin.selected
                    ? usesVehicleIcon
                      ? 5.5
                      : isPilot
                        ? 7
                        : 6
                    : usesVehicleIcon
                      ? 4.5
                      : isPilot
                        ? 5.5
                        : 5,
                  fillColor: color,
                  fillOpacity: 1,
                  strokeColor: "#FFFFFF",
                  strokeWeight: 1.5,
                  // Vehicle silhouettes read better upright; arrow keeps heading.
                  rotation: isPilot && !usesVehicleIcon ? heading : 0,
                }}
                zIndex={
                  pin.kind === "sos"
                    ? 400
                    : pin.selected
                      ? 350
                      : pin.kind === "pilot"
                        ? 300
                        : 200
                }
              />
            );
          })}
        </GoogleMap>
      </div>

      {pins.length === 0 ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg border border-border bg-surface/95 px-3 py-2 text-xs text-muted shadow-sm">
          {isFallbackCenter
            ? "No live Pilot GPS or active ride coordinates — map shows a geographic fallback, not fleet activity."
            : "No markers for the current filters."}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#105C3A]" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" /> On trip
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Stale GPS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Pickup
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#7C3AED]" /> Destination
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> SOS
        </span>
        <span className="text-muted/80">Markers: Bike · Auto · Car</span>
      </div>
    </div>
  );
}

export function OperationsMap(props: {
  snapshot: LiveOperationsSnapshot;
  showRides?: boolean;
  showSos?: boolean;
  showPilots?: boolean;
  showStalePilots?: boolean;
  followSelected?: boolean;
  className?: string;
  defaultCenter?: { lat: number; lng: number };
  isFallbackCenter?: boolean;
  focusTarget?: { lat: number; lng: number } | null;
  selectedPilotId?: string | null;
  selectedRideId?: string | null;
  fitToken: string;
  onPilotSelect?: (pilot: LivePilotPin) => void;
  onRideSelect?: (rideId: string) => void;
}) {
  if (!isAdminMapsConfigured()) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border bg-ground/40 px-4 text-center text-sm text-muted">
        Set <code className="mx-1">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to enable the live
        operations map.
      </div>
    );
  }

  return (
    <GoogleMapsProvider>
      <MapCanvas {...props} />
    </GoogleMapsProvider>
  );
}
