"use client";

import { Map, Polygon } from "@vis.gl/react-google-maps";
import { HEATMAP_FILL, HYDERABAD_MAP_CENTER, isAdminMapsConfigured } from "@/config/maps";
import type { HeatmapIntensity } from "@/services/heatmap";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

export type HeatmapPolygonCell = {
  h3CellId: string;
  intensity: HeatmapIntensity;
  center?: { latitude: number; longitude: number };
  vertices?: Array<{ latitude: number; longitude: number }>;
};

function MapCanvas({
  cells,
  className,
}: {
  cells: HeatmapPolygonCell[];
  className?: string;
}) {
  return (
    <div className={className ?? "h-[480px] w-full overflow-hidden rounded-xl border border-border"}>
      <Map
        defaultCenter={HYDERABAD_MAP_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        style={{ width: "100%", height: "100%" }}
      >
        {cells.map((cell) => {
          const path =
            cell.vertices && cell.vertices.length >= 3
              ? cell.vertices.map((v) => ({ lat: v.latitude, lng: v.longitude }))
              : cell.center
                ? hexApprox(cell.center.latitude, cell.center.longitude)
                : null;
          if (!path) return null;
          return (
            <Polygon
              key={cell.h3CellId}
              paths={path}
              fillColor={HEATMAP_FILL[cell.intensity] ?? HEATMAP_FILL.GREY}
              fillOpacity={0.55}
              strokeColor="#334155"
              strokeOpacity={0.35}
              strokeWeight={1}
            />
          );
        })}
      </Map>
    </div>
  );
}

/** Lightweight hex approximation when backend omits vertices. */
function hexApprox(lat: number, lng: number): Array<{ lat: number; lng: number }> {
  const dLat = 0.004;
  const dLng = 0.0045;
  return [
    { lat: lat + dLat, lng },
    { lat: lat + dLat / 2, lng: lng + dLng },
    { lat: lat - dLat / 2, lng: lng + dLng },
    { lat: lat - dLat, lng },
    { lat: lat - dLat / 2, lng: lng - dLng },
    { lat: lat + dLat / 2, lng: lng - dLng },
  ];
}

export function HeatmapMap({
  cells,
  className,
}: {
  cells: HeatmapPolygonCell[];
  className?: string;
}) {
  if (!isAdminMapsConfigured()) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border bg-ground/40 px-4 text-center text-sm text-muted">
        Set <code className="mx-1">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to render H3 heatmap
        polygons on Google Maps.
      </div>
    );
  }

  return (
    <GoogleMapsProvider>
      <MapCanvas cells={cells} className={className} />
    </GoogleMapsProvider>
  );
}
