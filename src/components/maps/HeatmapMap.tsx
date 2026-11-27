"use client";

import { Map, Polygon, useMap } from "@vis.gl/react-google-maps";
import { HEATMAP_FILL, isAdminMapsConfigured } from "@/config/maps";
import type { HeatmapIntensity, HeatmapLegendItem } from "@/services/heatmap";
import { useEffect, useMemo } from "react";
import { GoogleMapsProvider } from "./GoogleMapsProvider";

export type HeatmapPolygonCell = {
  h3CellId: string;
  intensity: HeatmapIntensity;
  center?: { latitude: number; longitude: number };
  vertices?: Array<{ latitude: number; longitude: number }>;
};

function FitBounds({
  cells,
  center,
  focusCellId,
}: {
  cells: HeatmapPolygonCell[];
  center: { lat: number; lng: number };
  focusCellId?: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    const focus = focusCellId ? cells.find((c) => c.h3CellId === focusCellId) : null;
    if (focus?.center) {
      map.panTo({ lat: focus.center.latitude, lng: focus.center.longitude });
      map.setZoom(14);
      return;
    }

    const points = cells.flatMap((c) => {
      if (c.vertices?.length) {
        return c.vertices.map((v) => ({ lat: v.latitude, lng: v.longitude }));
      }
      if (c.center) return [{ lat: c.center.latitude, lng: c.center.longitude }];
      return [];
    });

    if (points.length >= 2 && typeof google !== "undefined") {
      const bounds = new google.maps.LatLngBounds();
      for (const p of points) bounds.extend(p);
      map.fitBounds(bounds, 48);
      return;
    }

    map.setCenter(center);
    map.setZoom(12);
  }, [map, cells, center, focusCellId]);

  return null;
}

function MapCanvas({
  cells,
  className,
  center,
  selectedCellId,
  focusCellId,
  onSelectCell,
  legend,
}: {
  cells: HeatmapPolygonCell[];
  className?: string;
  center: { lat: number; lng: number };
  selectedCellId?: string | null;
  focusCellId?: string | null;
  onSelectCell?: (h3CellId: string) => void;
  legend?: HeatmapLegendItem[];
}) {
  const solidFill = useMemo(
    () =>
      ({
        GREY: "#94a3b8",
        GREEN: "#22c55e",
        YELLOW: "#eab308",
        ORANGE: "#f97316",
        RED: "#ef4444",
      }) as Record<string, string>,
    [],
  );

  return (
    <div className="relative">
      <div className={className ?? "h-[480px] w-full overflow-hidden rounded-xl border border-border"}>
        <Map
          defaultCenter={center}
          defaultZoom={12}
          gestureHandling="greedy"
          mapTypeControl
          fullscreenControl
          style={{ width: "100%", height: "100%" }}
        >
          <FitBounds cells={cells} center={center} focusCellId={focusCellId} />
          {cells.map((cell) => {
            const path =
              cell.vertices && cell.vertices.length >= 3
                ? cell.vertices.map((v) => ({ lat: v.latitude, lng: v.longitude }))
                : null;
            if (!path) return null;
            const selected = cell.h3CellId === selectedCellId;
            return (
              <Polygon
                key={cell.h3CellId}
                paths={path}
                fillColor={solidFill[cell.intensity] ?? solidFill.GREY}
                fillOpacity={selected ? 0.72 : 0.45}
                strokeColor={selected ? "#4c1d95" : "#334155"}
                strokeOpacity={selected ? 0.95 : 0.4}
                strokeWeight={selected ? 2.5 : 1}
                onClick={() => onSelectCell?.(cell.h3CellId)}
              />
            );
          })}
        </Map>
      </div>
      {legend?.length ? (
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2 rounded-lg border border-border bg-surface/95 px-2.5 py-2 shadow-sm">
          {legend.map((item) => (
            <div key={item.color} className="flex items-center gap-1.5 text-[11px] text-ink">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: HEATMAP_FILL[item.color]?.slice(0, 7) ?? "#94a3b8" }}
              />
              {item.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function HeatmapMap({
  cells,
  className,
  center,
  selectedCellId,
  focusCellId,
  onSelectCell,
  legend,
}: {
  cells: HeatmapPolygonCell[];
  className?: string;
  center: { lat: number; lng: number };
  selectedCellId?: string | null;
  focusCellId?: string | null;
  onSelectCell?: (h3CellId: string) => void;
  legend?: HeatmapLegendItem[];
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
      <MapCanvas
        cells={cells}
        className={className}
        center={center}
        selectedCellId={selectedCellId}
        focusCellId={focusCellId}
        onSelectCell={onSelectCell}
        legend={legend}
      />
    </GoogleMapsProvider>
  );
}
