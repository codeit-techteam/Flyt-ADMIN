"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { opsCityQueryValue, useOpsCity } from "@/lib/ops-city-context";
import {
  getHeatmapAnalytics,
  HEATMAP_TIME_RANGE_OPTIONS,
  intensityTone,
  isHeatmapLive,
  listServiceCategories,
  timeRangeToWindow,
  type HeatmapAnalytics,
  type HeatmapTimeRange,
  type ServiceCategoryOption,
} from "@/services/heatmap";
import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

export default function HeatmapAnalyticsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading demand analytics…</p>}>
      <HeatmapAnalyticsInner />
    </Suspense>
  );
}

function HeatmapAnalyticsInner() {
  const { cityId: opsCity, cities } = useOpsCity();
  const searchParams = useSearchParams();
  const router = useRouter();
  const live = isHeatmapLive();

  const cityId =
    searchParams.get("cityId") ?? opsCityQueryValue(opsCity) ?? cities[0]?.id ?? "hyderabad";
  const categoryFromQuery = searchParams.get("categoryId") ?? "";
  const range = (searchParams.get("range") as HeatmapTimeRange | null) ?? "24h";

  const [categories, setCategories] = useState<ServiceCategoryOption[]>([]);
  const [categoryId, setCategoryId] = useState(categoryFromQuery);
  const [data, setData] = useState<HeatmapAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const dateWindow = useMemo(
    () => timeRangeToWindow(range === "live" ? "15m" : range),
    [range],
  );

  useEffect(() => {
    let cancelled = false;
    listServiceCategories()
      .then((rows) => {
        if (cancelled) return;
        setCategories(rows);
        if (!categoryId && rows[0]?.id) setCategoryId(rows[0].id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getHeatmapAnalytics({
      cityId,
      categoryId: categoryId || undefined,
      from: dateWindow.from,
      to: dateWindow.to,
      limit: 200,
    })
      .then((a) => {
        if (!cancelled) setData(a);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cityId, categoryId, dateWindow.from, dateWindow.to]);

  const updateQuery = (patch: Record<string, string>) => {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    router.replace(`/heatmap/analytics?${sp.toString()}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demand Analytics"
        description="Historical H3 cell snapshots for calibration. Does not change customer pricing."
        actions={
          <div className="flex items-center gap-2">
            {!live ? (
              <Badge tone="warning">
                <FlaskConical className="mr-1 h-3.5 w-3.5" />
                Demo / offline
              </Badge>
            ) : null}
            <Link
              href={`/heatmap?${new URLSearchParams({
                cityId,
                ...(categoryId ? { categoryId } : {}),
                range,
              }).toString()}`}
              className="text-sm underline"
            >
              Back to Live HeatMap
            </Link>
          </div>
        }
      />

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-3">
          <Select
            label="City"
            value={cityId}
            onChange={(e) => updateQuery({ cityId: e.target.value })}
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              updateQuery({ categoryId: e.target.value });
            }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </Select>
          <Select
            label="Time range"
            value={range}
            onChange={(e) => updateQuery({ range: e.target.value })}
          >
            {HEATMAP_TIME_RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      <div className="grid gap-4 md:grid-cols-5">
        {loading || !data ? (
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <Stat label="Samples" value={String(data.totals.samples)} />
            <Stat label="Unique cells" value={String(data.totals.uniqueCells ?? "—")} />
            <Stat label="Latest demand" value={String(data.latestTotals?.activeDemand ?? data.totals.activeDemand)} />
            <Stat label="Latest supply" value={String(data.latestTotals?.availablePilots ?? data.totals.availablePilots)} />
            <Stat label="Avg pressure" value={data.totals.avgPressure.toFixed(2)} />
          </>
        )}
      </div>

      {data?.configurationContext ? (
        <Card>
          <CardHeader title="Snapshot configuration" description={data.configurationContext.note} />
          <CardBody className="grid gap-3 text-sm md:grid-cols-3">
            <p>Resolutions: {data.configurationContext.resolutions.join(", ") || "—"}</p>
            <p>
              Config versions: {data.configurationContext.configVersions.join(", ") || "Not recorded"}
            </p>
            <p>
              Demand windows (seconds): {data.configurationContext.demandWindows.join(", ") || "Not recorded"}
            </p>
            {data.configurationContext.multipleConfigurations ? (
              <p className="text-warning md:col-span-3">
                This window contains snapshots from more than one resolution or configuration version.
                Compare them as separate aggregation periods.
              </p>
            ) : null}
            {data.cacheAvailable === false ? (
              <p className="text-muted md:col-span-3">
                Redis metrics are unavailable. Snapshot totals still come from PostgreSQL.
              </p>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Top cells (latest per cell in window)"
          description={`${dateWindow.from} → ${dateWindow.to}`}
        />
        <CardBody>
          {loading || !data ? (
            <Skeleton className="h-40" />
          ) : (data.topCells ?? []).length ? (
            <SnapshotTable rows={data.topCells!} />
          ) : (
            <p className="text-sm text-muted">No snapshots in the selected window.</p>
          )}
        </CardBody>
      </Card>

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
            <SnapshotTable rows={data.snapshots} />
          ) : (
            <p className="text-sm text-muted">No snapshots in the selected window.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function SnapshotTable({
  rows,
}: {
  rows: Array<{
    h3CellId: string;
    activeDemand: number;
    availablePilots: number;
    demandPressure: number;
    intensity: "GREY" | "GREEN" | "YELLOW" | "ORANGE" | "RED";
    calculatedAt: string;
  }>;
}) {
  return (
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
          {rows.map((row) => (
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
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="space-y-1">
        <p className="text-xs text-muted">{label}</p>
        <p className="text-xl font-semibold text-ink tabular-nums">{value}</p>
      </CardBody>
    </Card>
  );
}
