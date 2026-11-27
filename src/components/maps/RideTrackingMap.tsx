"use client";

import { Map as GoogleMap, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useMemo, useRef } from "react";
import { isAdminMapsConfigured } from "@/config/maps";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInr, formatRelative } from "@/lib/format";
import { isValidLatLng } from "@/lib/live-operations";
import { rideStatusLabel } from "@/lib/status";
import type { Ride } from "@/types";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

type TrackPin = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: "pickup" | "drop" | "pilot" | "pilot-stale" | "customer";
};

function FitBounds({ pins }: { pins: TrackPin[] }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (!map || typeof google === "undefined" || pins.length === 0) return;
    if (fitted.current && pins.length > 1) {
      // Keep live pilot in view without aggressive re-fit every tick.
      return;
    }
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0]!.lat, lng: pins[0]!.lng });
      map.setZoom(14);
      fitted.current = true;
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    pins.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 64);
    fitted.current = true;
  }, [map, pins]);

  return null;
}

function FollowPilot({
  enabled,
  target,
}: {
  enabled: boolean;
  target: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (!enabled || !map || !target) return;
    map.panTo(target);
  }, [enabled, map, target]);
  return null;
}

function TrailPolyline({
  path,
  color,
}: {
  path: Array<{ lat: number; lng: number }>;
  color: string;
}) {
  const map = useMap();
  const lineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || typeof google === "undefined") return;
    if (lineRef.current) {
      lineRef.current.setMap(null);
      lineRef.current = null;
    }
    if (path.length < 2) return;
    lineRef.current = new google.maps.Polyline({
      map,
      path,
      geodesic: true,
      strokeColor: color,
      strokeOpacity: 0.85,
      strokeWeight: 4,
      zIndex: 50,
    });
    return () => {
      lineRef.current?.setMap(null);
      lineRef.current = null;
    };
  }, [map, path, color]);

  return null;
}

function RouteSegment({
  from,
  to,
  color,
}: {
  from: { lat: number; lng: number } | null;
  to: { lat: number; lng: number } | null;
  color: string;
}) {
  if (!from || !to) return null;
  return <TrailPolyline path={[from, to]} color={color} />;
}

function pinColor(kind: TrackPin["kind"]): string {
  switch (kind) {
    case "pickup":
    case "customer":
      return "#2563EB";
    case "drop":
      return "#7C3AED";
    case "pilot-stale":
      return "#D97706";
    case "pilot":
    default:
      return "#105C3A";
  }
}

function MapCanvas({
  ride,
  followPilot,
  height,
}: {
  ride: Ride;
  followPilot: boolean;
  height: number;
}) {
  const pins = useMemo(() => {
    const next: TrackPin[] = [];
    if (isValidLatLng(ride.pickupLat, ride.pickupLng)) {
      next.push({
        id: "pickup",
        lat: ride.pickupLat as number,
        lng: ride.pickupLng as number,
        label: `Customer pickup · ${ride.customerName}`,
        kind: "customer",
      });
    }
    if (isValidLatLng(ride.dropLat, ride.dropLng)) {
      next.push({
        id: "drop",
        lat: ride.dropLat as number,
        lng: ride.dropLng as number,
        label: `Drop · ${ride.destination}`,
        kind: "drop",
      });
    }
    const loc = ride.pilotLocation;
    if (loc && isValidLatLng(loc.latitude, loc.longitude)) {
      next.push({
        id: "pilot",
        lat: loc.latitude as number,
        lng: loc.longitude as number,
        label: `${ride.pilotName ?? "Pilot"}${loc.stale ? " · GPS stale" : " · live"}`,
        kind: loc.stale ? "pilot-stale" : "pilot",
      });
    }
    return next;
  }, [ride]);

  const trail = useMemo(() => {
    const points = (ride.tracking ?? [])
      .filter((p) => isValidLatLng(p.latitude, p.longitude))
      .map((p) => ({ lat: p.latitude, lng: p.longitude }));
    return points;
  }, [ride.tracking]);

  const pilotTarget = useMemo(() => {
    const loc = ride.pilotLocation;
    if (!loc || loc.stale || !isValidLatLng(loc.latitude, loc.longitude)) return null;
    return { lat: loc.latitude as number, lng: loc.longitude as number };
  }, [ride.pilotLocation]);

  const pickup =
    isValidLatLng(ride.pickupLat, ride.pickupLng) && ride.pickupLat != null && ride.pickupLng != null
      ? { lat: ride.pickupLat, lng: ride.pickupLng }
      : null;
  const drop =
    isValidLatLng(ride.dropLat, ride.dropLng) && ride.dropLat != null && ride.dropLng != null
      ? { lat: ride.dropLat, lng: ride.dropLng }
      : null;

  const center = pins[0]
    ? { lat: pins[0].lat, lng: pins[0].lng }
    : { lat: 20.0, lng: 83.4 };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border" style={{ height }}>
      <GoogleMap
        defaultCenter={center}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl
        style={{ width: "100%", height: "100%" }}
      >
        <FitBounds pins={pins} />
        <FollowPilot enabled={followPilot} target={pilotTarget} />
        {trail.length > 1 ? <TrailPolyline path={trail} color="#7C3AED" /> : null}
        {!trail.length ? (
          <>
            <RouteSegment from={pilotTarget} to={pickup} color="#0F766E" />
            <RouteSegment from={pickup} to={drop} color="#7C3AED" />
          </>
        ) : null}
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            position={{ lat: pin.lat, lng: pin.lng }}
            title={pin.label}
            label={{
              text:
                pin.kind === "pilot" || pin.kind === "pilot-stale"
                  ? "P"
                  : pin.kind === "drop"
                    ? "D"
                    : "C",
              color: pinColor(pin.kind),
              fontWeight: "700",
              fontSize: "12px",
            }}
          />
        ))}
      </GoogleMap>

      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap gap-2">
        <InfoChip
          title={rideStatusLabel[ride.status]}
          subtitle={ride.backendStatus ?? ride.rideType}
          tone="brand"
        />
        <InfoChip title={formatInr(ride.fareInr)} subtitle="Fare" tone="neutral" />
        {ride.pilotLocation?.stale ? (
          <InfoChip title="GPS stale" subtitle="Pilot location outdated" tone="warn" />
        ) : ride.pilotLocation && isValidLatLng(ride.pilotLocation.latitude, ride.pilotLocation.longitude) ? (
          <InfoChip title="Pilot live" subtitle={ride.pilotName ?? "Assigned"} tone="ok" />
        ) : (
          <InfoChip title="No Pilot GPS" subtitle="Waiting for location" tone="warn" />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10">
        <div className="pointer-events-auto max-w-xl rounded-2xl border border-white/40 bg-white/95 p-3 shadow-[var(--shadow-card)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold text-flyt-purple">
                {ride.rideNumber ?? ride.id}
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                {ride.customerName}
                {ride.pilotName ? ` → ${ride.pilotName}` : ""}
              </p>
              <p className="mt-1 line-clamp-1 text-xs text-muted">
                {ride.pickup} → {ride.destination}
              </p>
            </div>
            <div className="text-right text-[11px] text-muted">
              {ride.scheduledPickupAt ? (
                <p>Pickup {formatDateTime(ride.scheduledPickupAt)}</p>
              ) : (
                <p>Requested {formatRelative(ride.requestedAt)}</p>
              )}
              {ride.pilotLocation?.recordedAt ? (
                <p className="mt-0.5">GPS {formatRelative(ride.pilotLocation.recordedAt)}</p>
              ) : null}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[10px] font-semibold uppercase tracking-wide text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-blue-600" /> Customer / pickup
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-flyt-purple" /> Drop
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-700" /> Pilot
            </span>
            {trail.length > 1 ? (
              <span className="inline-flex items-center gap-1 text-flyt-purple">
                Trail · {trail.length} points
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoChip({
  title,
  subtitle,
  tone,
}: {
  title: string;
  subtitle: string;
  tone: "brand" | "ok" | "warn" | "neutral";
}) {
  return (
    <div
      className={cn(
        "rounded-xl border px-2.5 py-1.5 shadow-sm backdrop-blur",
        tone === "brand" && "border-flyt-purple/30 bg-flyt-purple text-white",
        tone === "ok" && "border-emerald-200 bg-emerald-50 text-emerald-900",
        tone === "warn" && "border-amber-200 bg-amber-50 text-amber-950",
        tone === "neutral" && "border-border bg-white/95 text-ink",
      )}
    >
      <p className="text-[11px] font-bold leading-tight">{title}</p>
      <p
        className={cn(
          "text-[10px] leading-tight",
          tone === "brand" ? "text-white/80" : "text-muted",
        )}
      >
        {subtitle}
      </p>
    </div>
  );
}

export function RideTrackingMap({
  ride,
  followPilot = false,
  height = 420,
}: {
  ride: Ride;
  followPilot?: boolean;
  height?: number;
}) {
  const hasCoords =
    isValidLatLng(ride.pickupLat, ride.pickupLng) ||
    isValidLatLng(ride.dropLat, ride.dropLng) ||
    (ride.pilotLocation &&
      isValidLatLng(ride.pilotLocation.latitude, ride.pilotLocation.longitude));

  if (!isAdminMapsConfigured()) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-ground/40 px-4 py-10 text-center">
        <p className="text-sm font-semibold text-ink">Maps key missing</p>
        <p className="mt-1 text-xs text-muted">
          Set <code className="font-mono">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to enable ride
          tracking.
        </p>
      </div>
    );
  }

  if (!hasCoords) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-ground/40 px-4 py-10 text-center">
        <p className="text-sm font-semibold text-ink">No map coordinates yet</p>
        <p className="mt-1 text-xs text-muted">
          Pickup / drop / Pilot GPS will appear here once available.
        </p>
      </div>
    );
  }

  return (
    <GoogleMapsProvider>
      <MapCanvas ride={ride} followPilot={followPilot} height={height} />
    </GoogleMapsProvider>
  );
}
