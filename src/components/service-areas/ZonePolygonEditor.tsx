"use client";

import { Button } from "@/components/ui/button";
import { GoogleMapsProvider } from "@/components/maps/GoogleMapsProvider";
import { HYDERABAD_MAP_CENTER, isAdminMapsConfigured } from "@/config/maps";
import { Map, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useRef, useState } from "react";

type LatLngLiteral = { lat: number; lng: number };

export type GeoJsonPolygon = {
  type: "Polygon";
  coordinates: number[][][];
};

function ringToPath(ring: number[][]): LatLngLiteral[] {
  return ring.map(([lng, lat]) => ({ lat, lng }));
}

function pathToRing(path: LatLngLiteral[]): number[][] {
  const ring = path.map((p) => [p.lng, p.lat]);
  if (ring.length === 0) return ring;
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0]!, first[1]!]);
  }
  return ring;
}

function EditorInner({
  initial,
  center,
  otherPolygons,
  onChange,
  readOnly,
}: {
  initial: GeoJsonPolygon | null;
  center: LatLngLiteral;
  otherPolygons?: GeoJsonPolygon[];
  onChange: (polygon: GeoJsonPolygon | null) => void;
  readOnly?: boolean;
}) {
  const map = useMap();
  const polygonRef = useRef<google.maps.Polygon | null>(null);
  const othersRef = useRef<google.maps.Polygon[]>([]);
  const clickListenerRef = useRef<google.maps.MapsEventListener | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [vertices, setVertices] = useState<LatLngLiteral[]>(() =>
    initial?.coordinates?.[0] ? ringToPath(initial.coordinates[0]).slice(0, -1) : [],
  );
  const historyRef = useRef<GeoJsonPolygon[]>([]);

  useEffect(() => {
    if (!map) return;
    for (const p of othersRef.current) p.setMap(null);
    othersRef.current = [];
    for (const geo of otherPolygons ?? []) {
      const ring = geo.coordinates[0];
      if (!ring) continue;
      othersRef.current.push(
        new google.maps.Polygon({
          paths: ringToPath(ring),
          strokeColor: "#94a3b8",
          strokeOpacity: 0.8,
          strokeWeight: 1,
          fillColor: "#94a3b8",
          fillOpacity: 0.12,
          clickable: false,
          map,
        }),
      );
    }
    return () => {
      for (const p of othersRef.current) p.setMap(null);
      othersRef.current = [];
    };
  }, [map, otherPolygons]);

  useEffect(() => {
    if (!map) return;
    if (polygonRef.current) {
      polygonRef.current.setMap(null);
      polygonRef.current = null;
    }
    if (vertices.length < 3) {
      onChange(null);
      return;
    }

    const poly = new google.maps.Polygon({
      paths: vertices,
      editable: !readOnly && !drawing,
      draggable: false,
      strokeColor: "#7c3aed",
      strokeWeight: 2,
      fillColor: "#7c3aed",
      fillOpacity: 0.25,
      map,
    });
    polygonRef.current = poly;

    const emitFromPath = () => {
      const path = poly
        .getPath()
        .getArray()
        .map((ll) => ({ lat: ll.lat(), lng: ll.lng() }));
      setVertices(path);
      const next: GeoJsonPolygon = { type: "Polygon", coordinates: [pathToRing(path)] };
      historyRef.current.push(next);
      onChange(next);
    };

    const path = poly.getPath();
    const listeners = [
      google.maps.event.addListener(path, "set_at", emitFromPath),
      google.maps.event.addListener(path, "insert_at", emitFromPath),
      google.maps.event.addListener(path, "remove_at", emitFromPath),
    ];

    const next: GeoJsonPolygon = { type: "Polygon", coordinates: [pathToRing(vertices)] };
    onChange(next);

    const bounds = new google.maps.LatLngBounds();
    for (const p of vertices) bounds.extend(p);
    if (!bounds.isEmpty()) map.fitBounds(bounds, 48);

    return () => {
      listeners.forEach((l) => google.maps.event.removeListener(l));
      poly.setMap(null);
      polygonRef.current = null;
    };
    // intentionally omit onChange to avoid redraw loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, vertices, readOnly, drawing]);

  useEffect(() => {
    if (!map || !drawing || readOnly) {
      if (clickListenerRef.current) {
        google.maps.event.removeListener(clickListenerRef.current);
        clickListenerRef.current = null;
      }
      return;
    }
    clickListenerRef.current = map.addListener("click", (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const point = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      setVertices((prev) => [...prev, point]);
    });
    return () => {
      if (clickListenerRef.current) {
        google.maps.event.removeListener(clickListenerRef.current);
        clickListenerRef.current = null;
      }
    };
  }, [map, drawing, readOnly]);

  function startDraw() {
    if (readOnly) return;
    setDrawing(true);
    setVertices([]);
    onChange(null);
  }

  function finishDraw() {
    setDrawing(false);
    if (vertices.length >= 3) {
      const next: GeoJsonPolygon = { type: "Polygon", coordinates: [pathToRing(vertices)] };
      historyRef.current.push(next);
      onChange(next);
    }
  }

  function clearPolygon() {
    setDrawing(false);
    setVertices([]);
    onChange(null);
  }

  function undo() {
    const prev = historyRef.current.pop();
    if (!prev) {
      clearPolygon();
      return;
    }
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last?.coordinates[0]) {
      clearPolygon();
      return;
    }
    setVertices(ringToPath(last.coordinates[0]).slice(0, -1));
    onChange(last);
    void prev;
  }

  return (
    <div className="space-y-2">
      {!readOnly ? (
        <div className="flex flex-wrap gap-2">
          {!drawing ? (
            <Button size="sm" variant="outline" onClick={startDraw}>
              Draw polygon
            </Button>
          ) : (
            <Button size="sm" onClick={finishDraw} disabled={vertices.length < 3}>
              Finish ({vertices.length} points)
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={clearPolygon}>
            Clear
          </Button>
          <Button size="sm" variant="ghost" onClick={undo}>
            Undo
          </Button>
        </div>
      ) : null}
      <div className="h-[360px] overflow-hidden rounded-xl border border-border">
        <Map
          defaultCenter={center}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI={false}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      <p className="text-xs text-muted">
        {drawing
          ? "Click the map to add vertices, then Finish. Drag vertices after finishing to refine."
          : "Draw a polygon or drag existing vertices. Overlaps are validated on save."}
      </p>
    </div>
  );
}

export function ZonePolygonEditor(props: {
  initial: GeoJsonPolygon | null;
  center?: LatLngLiteral;
  otherPolygons?: GeoJsonPolygon[];
  onChange: (polygon: GeoJsonPolygon | null) => void;
  readOnly?: boolean;
}) {
  if (!isAdminMapsConfigured()) {
    return (
      <div className="rounded-xl border border-amber-200 bg-warning-soft px-3 py-3 text-sm text-warning">
        Google Maps API key is not configured. Set{" "}
        <code className="font-mono text-xs">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to enable the
        polygon editor.
      </div>
    );
  }

  return (
    <GoogleMapsProvider>
      <EditorInner
        initial={props.initial}
        center={props.center ?? HYDERABAD_MAP_CENTER}
        otherPolygons={props.otherPolygons}
        onChange={props.onChange}
        readOnly={props.readOnly}
      />
    </GoogleMapsProvider>
  );
}
