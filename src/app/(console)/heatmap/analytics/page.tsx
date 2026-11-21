"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getHeatmapAnalytics,
  intensityTone,
  isHeatmapLive,
  type HeatmapAnalytics,
} from "@/services/heatmap";
import { FlaskConical } from "lucide-react";
import { useEffect, useState } from "react";

export default function HeatmapAnalyticsPage() {
  const [data, setData] = useState<HeatmapAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const live = isHeatmapLive();

  useEffect(() => {
    let cancelled = false;
    getHeatmapAnalytics()
      .then((a) => {
        if (!cancelled) setData(a);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demand Analytics"
        description="Historical H3 cell snapshots for calibration. Does not change customer pricing."
        actions={
          !live ? (
            <Badge tone="warning">
              <FlaskConical className="mr-1 h-3.5 w-3.5" />
              Demo / offline
            </Badge>
          ) : null
        }
      />

      <div className="grid gap-4 md:grid-cols-4">
        {loading || !data ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <Stat label="Samples" value={String(data.totals.samples)} />
            <Stat label="Σ active demand" value={String(data.totals.activeDemand)} />
            <Stat label="Σ available pilots" value={String(data.totals.availablePilots)} />
            <Stat label="Avg pressure" value={data.totals.avgPressure.toFixed(2)} />
          </>
        )}
      </div>

      <Card>
        <CardHeader title="Redis processing metrics" description="Counters from the live aggregation cache." />
        <CardBody>
          {loading || !data ? (
            <Skeleton className="h-20" />
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              {Object.entries(data.redisMetrics).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="text-lg font-semibold text-ink">{v}</dd>
                </div>
              ))}
              {!Object.keys(data.redisMetrics).length ? (
                <p className="text-sm text-muted">No Redis metrics yet.</p>
              ) : null}
            </dl>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent snapshots" />
        <CardBody>
          {loading || !data ? (
            <Skeleton className="h-40" />
          ) : data.snapshots.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted">
                    <th className="py-2 pr-3 font-medium">Cell</th>
                    <th className="py-2 pr-3 font-medium">Demand</th>
                    <th className="py-2 pr-3 font-medium">Supply</th>
                    <th className="py-2 pr-3 font-medium">Pressure</th>
                    <th className="py-2 font-medium">Band</th>
                  </tr>
                </thead>
                <tbody>
                  {data.snapshots.map((row) => (
                    <tr key={`${row.h3CellId}-${row.calculatedAt}`} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-xs">{row.h3CellId}</td>
                      <td className="py-2 pr-3">{row.activeDemand}</td>
                      <td className="py-2 pr-3">{row.availablePilots}</td>
                      <td className="py-2 pr-3">{row.demandPressure.toFixed(2)}</td>
                      <td className="py-2">
                        <Badge tone={intensityTone(row.intensity)}>{row.intensity}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted">No snapshots in the selected window.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="space-y-1">
        <p className="text-xs text-muted">{label}</p>
        <p className="text-xl font-semibold text-ink">{value}</p>
      </CardBody>
    </Card>
  );
}
