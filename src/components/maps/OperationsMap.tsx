"use client";

import { Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useMemo } from "react";
import {
  HYDERABAD_MAP_CENTER,
  ZONE_CENTROIDS,
  isAdminMapsConfigured,
} from "@/config/maps";
import type { LiveOperationsSnapshot, SosIncident } from "@/types";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: "ride" | "sos" | "pilot" | "pickup" | "drop";
};

function pinsFromSnapshot(snapshot: LiveOperationsSnapshot): MapPin[] {
  const pins: MapPin[] = [];

  for (const ride of snapshot.activeRides) {
    if (ride.pickupLat != null && ride.pickupLng != null) {
      pins.push({
        id: `pickup-${ride.id}`,
        lat: ride.pickupLat,
        lng: ride.pickupLng,
        label: `Pickup · ${ride.customerName}`,
        kind: "pickup",
      });
    } else if (ride.zoneId && ZONE_CENTROIDS[ride.zoneId] && !snapshot.isLive) {
      // Demo-only fallback: zone centroid. Never invent motion for live mode.
      const zone = ZONE_CENTROIDS[ride.zoneId]!;
      pins.push({
        id: `ride-${ride.id}`,
        lat: zone.lat,
        lng: zone.lng,
        label: `${ride.customerName} · ${ride.status}`,
        kind: "ride",
      });
    }

    if (ride.dropLat != null && ride.dropLng != null) {
      pins.push({
        id: `drop-${ride.id}`,
        lat: ride.dropLat,
        lng: ride.dropLng,
        label: `Drop · ${ride.destination}`,
        kind: "drop",
      });
    }

    const pilotLoc = ride.pilotLocation;
    if (
      pilotLoc &&
      !pilotLoc.stale &&
      pilotLoc.latitude != null &&
      pilotLoc.longitude != null
    ) {
      pins.push({
        id: `pilot-on-ride-${ride.pilotId ?? ride.id}`,
        lat: pilotLoc.latitude,
        lng: pilotLoc.longitude,
        label: `Pilot · ${ride.pilotName ?? "Assigned"}`,
        kind: "pilot",
      });
    }
  }

  for (const pilot of snapshot.pilots ?? []) {
    if (pilot.stale || pilot.latitude == null || pilot.longitude == null) continue;
    // Skip duplicates already drawn from ride assignment
    if (pins.some((p) => p.id === `pilot-on-ride-${pilot.id}`)) continue;
    pins.push({
      id: `pilot-${pilot.id}`,
      lat: pilot.latitude,
      lng: pilot.longitude,
      label: `${pilot.name} · ${pilot.availability}`,
      kind: "pilot",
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

function sosCoords(sos: SosIncident): { lat: number; lng: number } | null {
  const anySos = sos as SosIncident & {
    lastLatitude?: number | null;
    lastLongitude?: number | null;
    triggerLatitude?: number | null;
    triggerLongitude?: number | null;
    location?: { latitude?: number; longitude?: number } | null;
    zoneId?: string | null;
  };
  if (anySos.lastLatitude != null && anySos.lastLongitude != null) {
    return { lat: Number(anySos.lastLatitude), lng: Number(anySos.lastLongitude) };
  }
  if (anySos.triggerLatitude != null && anySos.triggerLongitude != null) {
    return { lat: Number(anySos.triggerLatitude), lng: Number(anySos.triggerLongitude) };
  }
  if (anySos.location?.latitude != null && anySos.location?.longitude != null) {
    return { lat: Number(anySos.location.latitude), lng: Number(anySos.location.longitude) };
  }
  return null;
}

function FitBounds({ pins }: { pins: MapPin[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || pins.length === 0 || typeof google === "undefined") return;
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0]!.lat, lng: pins[0]!.lng });
      map.setZoom(13);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    pins.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 48);
  }, [map, pins]);
  return null;
}

function markerColor(kind: MapPin["kind"]): string {
  switch (kind) {
    case "sos":
      return "#DC2626";
    case "pilot":
      return "#105C3A";
    case "pickup":
      return "#2563EB";
    case "drop":
      return "#7C3AED";
    default:
      return "#0F766E";
  }
}

function MapCanvas({
  snapshot,
  showRides = true,
  showSos = true,
  showPilots = true,
  className,
}: {
  snapshot: LiveOperationsSnapshot;
  showRides?: boolean;
  showSos?: boolean;
  showPilots?: boolean;
  className?: string;
}) {
  const pins = useMemo(
    () =>
      pinsFromSnapshot(snapshot).filter((p) => {
        if ((p.kind === "ride" || p.kind === "pickup" || p.kind === "drop") && !showRides) {
          return false;
        }
        if (p.kind === "sos" && !showSos) return false;
        if (p.kind === "pilot" && !showPilots) return false;
        return true;
      }),
    [snapshot, showRides, showSos, showPilots],
  );

  return (
    <div className={className ?? "h-[420px] w-full overflow-hidden rounded-xl border border-border"}>
      <Map
        defaultCenter={HYDERABAD_MAP_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: "100%", height: "100%" }}
      >
        <FitBounds pins={pins} />
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            position={{ lat: pin.lat, lng: pin.lng }}
            title={`${pin.label} (${markerColor(pin.kind)})`}
          />
        ))}
      </Map>
    </div>
  );
}

export function OperationsMap(props: {
  snapshot: LiveOperationsSnapshot;
  showRides?: boolean;
  showSos?: boolean;
  showPilots?: boolean;
  className?: string;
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
