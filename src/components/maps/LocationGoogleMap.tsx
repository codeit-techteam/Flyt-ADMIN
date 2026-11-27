"use client";

import { Map, Marker, Polyline } from "@vis.gl/react-google-maps";
import { isAdminMapsConfigured } from "@/config/maps";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

export type GoogleMapPin = {
  latitude: number;
  longitude: number;
  label?: string;
};

function MapCanvas({
  pins,
  trail,
  height = 192,
}: {
  pins: GoogleMapPin[];
  trail?: Array<{ latitude: number; longitude: number }>;
  height?: number;
}) {
  // Empty pins: India midpoint fallback — never claim Hyderabad as a live location.
  const center = pins[0]
    ? { lat: pins[0].latitude, lng: pins[0].longitude }
    : { lat: 20.0, lng: 83.4 };

  return (
    <div className="overflow-hidden rounded-xl border border-border" style={{ height }}>
      <Map
        defaultCenter={center}
        defaultZoom={14}
        gestureHandling="greedy"
        disableDefaultUI
        style={{ width: "100%", height: "100%" }}
      >
        {trail && trail.length > 1 ? (
          <Polyline
            path={trail.map((p) => ({ lat: p.latitude, lng: p.longitude }))}
            strokeColor="#7c3aed"
            strokeOpacity={0.7}
            strokeWeight={3}
          />
        ) : null}
        {pins.map((pin, idx) => (
          <Marker
            key={`${pin.latitude}-${pin.longitude}-${idx}`}
            position={{ lat: pin.latitude, lng: pin.longitude }}
            title={pin.label}
          />
        ))}
      </Map>
    </div>
  );
}

export function LocationGoogleMap(props: {
  pins: GoogleMapPin[];
  trail?: Array<{ latitude: number; longitude: number }>;
  height?: number;
}) {
  if (!isAdminMapsConfigured() || props.pins.length === 0) return null;
  return (
    <GoogleMapsProvider>
      <MapCanvas {...props} />
    </GoogleMapsProvider>
  );
}
