"use client";

import { Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";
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
  kind: "ride" | "sos" | "pilot";
};

function pinsFromSnapshot(snapshot: LiveOperationsSnapshot): MapPin[] {
  const pins: MapPin[] = [];

  for (const ride of snapshot.activeRides) {
    const zone = ride.zoneId ? ZONE_CENTROIDS[ride.zoneId] : null;
    if (!zone) continue;
    pins.push({
      id: `ride-${ride.id}`,
      lat: zone.lat + jitter(ride.id, 0),
      lng: zone.lng + jitter(ride.id, 1),
      label: `${ride.customerName} · ${ride.status}`,
      kind: "ride",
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
  if (anySos.zoneId && ZONE_CENTROIDS[anySos.zoneId]) {
    return ZONE_CENTROIDS[anySos.zoneId]!;
  }
  return null;
}

function jitter(seed: string, lane: number): number {
  let h = lane + 1;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 997;
  return ((h % 20) - 10) * 0.0008;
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

function MapCanvas({
  snapshot,
  showRides = true,
  showSos = true,
  className,
}: {
  snapshot: LiveOperationsSnapshot;
  showRides?: boolean;
  showSos?: boolean;
  className?: string;
}) {
  const pins = pinsFromSnapshot(snapshot).filter((p) => {
    if (p.kind === "ride" && !showRides) return false;
    if (p.kind === "sos" && !showSos) return false;
    return true;
  });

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
            title={pin.label}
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
