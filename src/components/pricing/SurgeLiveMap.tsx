"use client";

/**
 * Live surge layer map — multipliers are independent of HeatMap colour.
 * Reuses H3 polygon geometry from heatmap pressure cells when available.
 */

import { HeatmapMap, type HeatmapPolygonCell } from "@/components/maps/HeatmapMap";
import { FLYT_CITIES, type FlytCityId } from "@/config/cities";
import { getHeatmapPressureCells } from "@/services/heatmap";
import {
  getSurgeCellDetail,
  listSurgeCells,
  type SurgeCellRow,
} from "@/services/surge-pricing";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatRelative } from "@/lib/format";

export type SurgeMapLayer = "demand" | "supply" | "pressure" | "surge";

function intensityForLayer(
  row: SurgeCellRow | undefined,
  layer: SurgeMapLayer,
): HeatmapPolygonCell["intensity"] {
  if (!row) return "GREY";
  if (layer === "surge") {
    if (row.appliedMultiplier >= 1.4) return "RED";
    if (row.appliedMultiplier >= 1.2) return "ORANGE";
    if (row.appliedMultiplier > 1) return "YELLOW";
    return "GREEN";
  }
  if (layer === "demand") {
    if (row.activeDemand >= 12) return "RED";
    if (row.activeDemand >= 6) return "ORANGE";
    if (row.activeDemand >= 2) return "YELLOW";
    return "GREEN";
  }
  if (layer === "supply") {
    if (row.availableSupply >= 8) return "GREEN";
    if (row.availableSupply >= 3) return "YELLOW";
    if (row.availableSupply >= 1) return "ORANGE";
    return "RED";
  }
  // pressure
  if (row.demandPressure >= 2) return "RED";
  if (row.demandPressure >= 1) return "ORANGE";
  if (row.demandPressure >= 0.5) return "YELLOW";
  return "GREEN";
}

export function SurgeLiveMap({ cityId }: { cityId: FlytCityId }) {
  const [layer, setLayer] = useState<SurgeMapLayer>("surge");
  const [cells, setCells] = useState<SurgeCellRow[]>([]);
  const [geometry, setGeometry] = useState<
    Record<string, { center?: { latitude: number; longitude: number }; vertices?: Array<{ latitude: number; longitude: number }> }>
  >({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SurgeCellRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const surgeRows = await listSurgeCells(cityId);
      setCells(surgeRows);
      const categoryId = surgeRows[0]?.categoryId;
      const pressure = categoryId
        ? await getHeatmapPressureCells({ cityId, categoryId, limit: 120 }).catch(() => null)
        : null;
      const geo: typeof geometry = {};
      for (const c of pressure?.cells ?? []) {
        geo[c.h3CellId] = { center: c.center, vertices: c.vertices };
      }
      setGeometry(geo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load surge map");
    }
  }, [cityId]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 30_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void getSurgeCellDetail(selectedId, cityId).then(setDetail).catch(() => {
      setDetail(cells.find((c) => c.h3CellId === selectedId) ?? null);
    });
  }, [selectedId, cityId, cells]);

  const mapCells: HeatmapPolygonCell[] = useMemo(() => {
    const byId = new Map(cells.map((c) => [c.h3CellId, c]));
    const ids = new Set([...byId.keys(), ...Object.keys(geometry)]);
    return [...ids].map((h3CellId) => {
      const row = byId.get(h3CellId);
      const geo = geometry[h3CellId];
      return {
        h3CellId,
        intensity: intensityForLayer(row, layer),
        center: geo?.center,
        vertices: geo?.vertices,
      };
    });
  }, [cells, geometry, layer]);

  const city = FLYT_CITIES[cityId];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["demand", "Demand"],
            ["supply", "Pilot supply"],
            ["pressure", "Demand/supply"],
            ["surge", "Surge multiplier"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={layer === id ? "primary" : "outline"}
            onClick={() => setLayer(id)}
          >
            {label}
          </Button>
        ))}
        <Button size="sm" variant="secondary" onClick={() => void load()}>
          Refresh map
        </Button>
      </div>
      <p className="text-xs text-muted">
        HeatMap colour shows operational demand. The Surge multiplier layer is the only fare signal —
        red demand cells do not raise prices without a published policy.
      </p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
        <div className="h-[360px] overflow-hidden rounded-xl border border-border">
          <HeatmapMap
            cells={mapCells}
            center={{ lat: city.latitude, lng: city.longitude }}
            selectedCellId={selectedId}
            onSelectCell={setSelectedId}
            className="h-full w-full"
          />
        </div>
        <div className="rounded-xl border border-border p-3 text-sm">
          {detail ? (
            <div className="space-y-2">
              <p className="font-mono text-xs">{detail.h3CellId}</p>
              <p className="text-xs text-muted">
                {detail.cityId}
                {detail.zoneId ? ` · zone ${detail.zoneId.slice(0, 8)}` : ""}
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span>Demand</span>
                <span className="tabular-nums text-right">{detail.activeDemand}</span>
                <span>Supply</span>
                <span className="tabular-nums text-right">{detail.availableSupply}</span>
                <span>Pressure</span>
                <span className="tabular-nums text-right">{detail.demandPressure.toFixed(2)}</span>
                <span>Surge</span>
                <span className="tabular-nums text-right font-semibold">
                  {detail.appliedMultiplier.toFixed(2)}x
                </span>
              </div>
              <Badge tone={detail.appliedMultiplier > 1 ? "warning" : "neutral"}>
                {detail.eligibilityStatus}
              </Badge>
              <p className="text-xs text-muted">
                Policy {detail.policyId ? `${detail.policyId.slice(0, 8)}… v${detail.policyVersion}` : "none"}
              </p>
              <p className="text-xs text-muted">
                Updated {formatRelative(detail.calculatedAt)} · freshness{" "}
                {detail.dataFreshnessSeconds}s
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted">Select an H3 cell to inspect surge metrics.</p>
          )}
        </div>
      </div>
    </div>
  );
}
