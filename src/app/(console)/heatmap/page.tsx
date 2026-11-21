"use client";

import { PageHeader } from "@/components/layout/page-header";
import { HeatmapMap } from "@/components/maps/HeatmapMap";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getHeatmapAnalytics,
  getHeatmapHealth,
  intensityTone,
  isHeatmapLive,
  type HeatmapAnalytics,
  type HeatmapHealth,
} from "@/services/heatmap";
import { FlaskConical, Hexagon, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

export default function LiveHeatmapPage() {
  const [health, setHealth] = useState<HeatmapHealth | null>(null);
  const [analytics, setAnalytics] = useState<HeatmapAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const live = isHeatmapLive();

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([getHeatmapHealth(), getHeatmapAnalytics()])
      .then(([h, a]) => {
        setHealth(h);
        setAnalytics(a);
      })
      .catch(() => setError("Failed to load live heatmap. Check backend connectivity."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live HeatMap"
        description="H3 hexagonal demand vs eligible Pilot supply. Operational guidance only — not surge pricing."
        actions={
          <div className="flex items-center gap-2">
            {!live ? (
              <Badge tone="warning">
                <FlaskConical className="mr-1 h-3.5 w-3.5" />
                Demo / offline
              </Badge>
            ) : (
              <Badge tone={health?.stale ? "warning" : "success"}>
                {health?.stale ? "Stale" : "Live"}
              </Badge>
            )}
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <div className="grid gap-4 md:grid-cols-4">
        {loading && !health ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <Kpi label="City" value={health?.cityId ?? "—"} />
            <Kpi label="H3 resolution" value={String(health?.resolution ?? "—")} />
            <Kpi
              label="Last update age"
              value={health?.ageSeconds != null ? `${health.ageSeconds}s` : "—"}
            />
            <Kpi
              label="Cell updates"
              value={String(health?.metrics.cell_updates ?? 0)}
            />
          </>
        )}
      </div>

      <Card>
        <CardHeader
          title="Demand map"
          description="Backend H3 cell polygons on Google Maps. Intensity is operational only — not surge pricing."
        />
        <CardBody>
          {loading && !analytics ? (
            <Skeleton className="h-[280px]" />
          ) : (
            <HeatmapMap cells={analytics?.snapshots ?? []} />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Top pressure cells"
          description="Aggregated demand only — no customer coordinates."
          action={
            <Link href="/heatmap/configuration" className="text-sm underline">
              Configure thresholds
            </Link>
          }
        />
        <CardBody>
          {loading && !analytics ? (
            <Skeleton className="h-40" />
          ) : analytics?.snapshots.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted">
                    <th className="py-2 pr-3 font-medium">H3 cell</th>
                    <th className="py-2 pr-3 font-medium">Demand</th>
                    <th className="py-2 pr-3 font-medium">Pilots</th>
                    <th className="py-2 pr-3 font-medium">Pressure</th>
                    <th className="py-2 pr-3 font-medium">Intensity</th>
                    <th className="py-2 font-medium">Calculated</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.snapshots.slice(0, 40).map((row) => (
                    <tr key={`${row.h3CellId}-${row.calculatedAt}`} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-xs">{row.h3CellId}</td>
                      <td className="py-2 pr-3">{row.activeDemand}</td>
                      <td className="py-2 pr-3">{row.availablePilots}</td>
                      <td className="py-2 pr-3">{row.demandPressure.toFixed(2)}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={intensityTone(row.intensity)}>{row.intensity}</Badge>
                      </td>
                      <td className="py-2 text-muted">
                        {new Date(row.calculatedAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted">
              <Hexagon className="h-8 w-8 opacity-40" />
              <p>No heatmap snapshots yet. Demand appears when rides are requested.</p>
              <Link href="/heatmap/analytics" className="text-sm underline">
                Open demand analytics
              </Link>
            </div>
          )}
        </CardBody>
      </Card>

      <p className="text-xs text-muted">
        Heatmap intensity remains separate from surge pricing. Red cells do not automatically change
        customer fares.
      </p>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="space-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold tracking-tight">{value}</p>
      </CardBody>
    </Card>
  );
}
