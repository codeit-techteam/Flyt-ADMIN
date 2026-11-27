"use client";

import { PageHeader } from "@/components/layout/page-header";
import { HeatmapMap } from "@/components/maps/HeatmapMap";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { FLYT_CITIES, mapCenterForOpsCity, type FlytCityId } from "@/config/cities";
import {
  ADMIN_SOCKET_EVENTS,
  connectAdminSocket,
  onAdminSocketStatus,
  subscribeAdminEvents,
  subscribeAdminHeatmap,
  type AdminSocketStatus,
} from "@/lib/admin-socket";
import { useOpsCity, opsCityQueryValue } from "@/lib/ops-city-context";
import {
  getHeatmapCell,
  getHeatmapHealth,
  getHeatmapInitial,
  getHeatmapPressureCells,
  HEATMAP_TIME_RANGE_OPTIONS,
  intensityTone,
  isHeatmapLive,
  listHeatmapZones,
  listServiceCategories,
  refreshHeatmapAggregation,
  type HeatmapCellRow,
  type HeatmapHealth,
  type HeatmapInitial,
  type HeatmapPressureCells,
  type HeatmapTimeRange,
  type HeatmapZone,
  type ServiceCategoryOption,
} from "@/services/heatmap";
import { FlaskConical, Hexagon, Radio, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

type PressureSort = "pressure" | "demand" | "supply" | "recent";

export default function LiveHeatmapPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading live heatmap…</p>}>
      <LiveHeatmapPageInner />
    </Suspense>
  );
}

function LiveHeatmapPageInner() {
  const { cityId: opsCity, cities } = useOpsCity();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { push: toast } = useToast();
  const live = isHeatmapLive();

  const cityFromQuery = searchParams.get("cityId");
  const categoryFromQuery = searchParams.get("categoryId");
  const zoneFromQuery = searchParams.get("zoneId");
  const rangeFromQuery = searchParams.get("range") as HeatmapTimeRange | null;
  const resolutionFromQuery = searchParams.get("resolution");

  const effectiveCityId = useMemo(() => {
    if (cityFromQuery) return cityFromQuery;
    const fromOps = opsCityQueryValue(opsCity);
    if (fromOps) return fromOps;
    return cities[0]?.id ?? "hyderabad";
  }, [cityFromQuery, opsCity, cities]);

  const [categories, setCategories] = useState<ServiceCategoryOption[]>([]);
  const [zones, setZones] = useState<HeatmapZone[]>([]);
  const [categoryId, setCategoryId] = useState(categoryFromQuery ?? "");
  const [zoneId, setZoneId] = useState(zoneFromQuery ?? "");
  const [timeRange, setTimeRange] = useState<HeatmapTimeRange>(rangeFromQuery ?? "live");
  const [resolution, setResolution] = useState<number | undefined>(
    resolutionFromQuery ? Number(resolutionFromQuery) : undefined,
  );
  const [sort, setSort] = useState<PressureSort>("pressure");

  const [health, setHealth] = useState<HeatmapHealth | null>(null);
  const [initial, setInitial] = useState<HeatmapInitial | null>(null);
  const [pressure, setPressure] = useState<HeatmapPressureCells | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>("disconnected");

  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [focusCellId, setFocusCellId] = useState<string | null>(null);
  const [cellDetail, setCellDetail] = useState<HeatmapCellRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const refreshInFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const syncQuery = useCallback(
    (next: {
      cityId?: string;
      categoryId?: string;
      zoneId?: string;
      range?: HeatmapTimeRange;
      resolution?: number | null;
    }) => {
      const sp = new URLSearchParams(searchParams.toString());
      const city = next.cityId ?? effectiveCityId;
      const cat = next.categoryId ?? categoryId;
      const zone = next.zoneId !== undefined ? next.zoneId : zoneId;
      const range = next.range ?? timeRange;
      const res = "resolution" in next ? next.resolution : resolution;
      if (city) sp.set("cityId", city);
      if (cat) sp.set("categoryId", cat);
      else sp.delete("categoryId");
      if (zone) sp.set("zoneId", zone);
      else sp.delete("zoneId");
      sp.set("range", range);
      if (res) sp.set("resolution", String(res));
      else sp.delete("resolution");
      router.replace(`/heatmap?${sp.toString()}`);
    },
    [searchParams, router, effectiveCityId, categoryId, zoneId, timeRange, resolution],
  );

  useEffect(() => {
    let cancelled = false;
    listServiceCategories()
      .then((rows) => {
        if (cancelled) return;
        setCategories(rows);
        if (!categoryId && rows[0]?.id) {
          setCategoryId(rows[0].id);
          syncQuery({ categoryId: rows[0].id });
        }
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load service categories.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    listHeatmapZones(effectiveCityId)
      .then((rows) => {
        if (!cancelled) setZones(rows);
      })
      .catch(() => {
        if (!cancelled) setZones([]);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveCityId]);

  const load = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!categoryId) return;
      if (!opts?.soft) setLoading(true);
      setError(null);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const [h, init, top] = await Promise.all([
          getHeatmapHealth(effectiveCityId),
          getHeatmapInitial({
            cityId: effectiveCityId,
            categoryId,
            zoneId: zoneId || undefined,
            resolution,
          }),
          getHeatmapPressureCells({
            cityId: effectiveCityId,
            categoryId,
            zoneId: zoneId || undefined,
            resolution,
            sort,
            limit: 40,
          }),
        ]);
        if (controller.signal.aborted) return;
        setHealth(h);
        setInitial(init);
        setPressure(top);
      } catch {
        if (!controller.signal.aborted) {
          setError("Failed to load live heatmap. Check backend connectivity.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [effectiveCityId, categoryId, zoneId, resolution, sort],
  );

  useEffect(() => {
    void load();
    const id = setInterval(() => void load({ soft: true }), 15_000);
    const onVis = () => {
      if (document.visibilityState === "visible") void load({ soft: true });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      abortRef.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    if (!live || !categoryId) return;
    connectAdminSocket();
    const offStatus = onAdminSocketStatus(setSocketStatus);
    const unsubRoom = subscribeAdminHeatmap(effectiveCityId, categoryId);

    let mergeTimer: ReturnType<typeof setTimeout> | null = null;
    const pending = new Map<string, HeatmapCellRow>();

    const flush = () => {
      mergeTimer = null;
      if (!pending.size) return;
      const updates = [...pending.values()];
      pending.clear();
      setInitial((prev) => {
        if (!prev) return prev;
        const byId = new Map(prev.cells.map((c) => [c.h3CellId, c]));
        for (const u of updates) {
          const existing = byId.get(u.h3CellId);
          byId.set(u.h3CellId, existing ? { ...existing, ...u } : u);
        }
        return { ...prev, updatedAt: new Date().toISOString(), cells: [...byId.values()] };
      });
      setHealth((prev) =>
        prev
          ? {
              ...prev,
              lastUpdatedAt: new Date().toISOString(),
              ageSeconds: 0,
              stale: false,
              hasData: true,
              status: "live",
            }
          : prev,
      );
    };

    const unsubEvents = subscribeAdminEvents(
      [
        ADMIN_SOCKET_EVENTS.heatmapUpdate,
        ADMIN_SOCKET_EVENTS.heatmapStale,
        ADMIN_SOCKET_EVENTS.heatmapConfigUpdate,
        "heatmap:config.updated",
      ],
      (payload) => {
        const data = payload as {
          type?: string;
          cityId?: string;
          categoryId?: string | null;
          cells?: HeatmapCellRow[];
        };
        if (data.cityId && data.cityId !== effectiveCityId) return;
        if (
          data.type === "heatmap:config.updated" ||
          data.type === ADMIN_SOCKET_EVENTS.heatmapConfigUpdate
        ) {
          void load({ soft: true });
          return;
        }
        if (data.categoryId && data.categoryId !== categoryId) return;

        if (data.type === "heatmap:stale") {
          setHealth((prev) => (prev ? { ...prev, stale: true, status: "stale" } : prev));
          return;
        }

        for (const cell of data.cells ?? []) {
          pending.set(cell.h3CellId, cell);
        }
        if (!mergeTimer) mergeTimer = setTimeout(flush, 400);
      },
    );

    const offReconnect = onAdminSocketStatus((s) => {
      if (s === "connected") void load({ soft: true });
    });

    return () => {
      if (mergeTimer) clearTimeout(mergeTimer);
      unsubRoom();
      unsubEvents();
      offStatus();
      offReconnect();
    };
  }, [live, effectiveCityId, categoryId, load]);

  const onRefresh = async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setRefreshing(true);
    try {
      if (live) {
        await refreshHeatmapAggregation(effectiveCityId);
      }
      await load({ soft: true });
      toast("Heatmap refreshed", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Refresh failed", "error");
    } finally {
      setRefreshing(false);
      refreshInFlight.current = false;
    }
  };

  const openCell = async (h3CellId: string) => {
    setSelectedCellId(h3CellId);
    setFocusCellId(h3CellId);
    if (!categoryId) return;
    setDetailLoading(true);
    try {
      const detail = await getHeatmapCell({
        h3CellId,
        categoryId,
        cityId: effectiveCityId,
      });
      setCellDetail(detail);
    } catch {
      const fallback =
        initial?.cells.find((c) => c.h3CellId === h3CellId) ??
        pressure?.cells.find((c) => c.h3CellId === h3CellId) ??
        null;
      setCellDetail(fallback);
      toast("Showing cached cell metrics", "info");
    } finally {
      setDetailLoading(false);
    }
  };

  const mapCenter = useMemo(() => {
    const known = FLYT_CITIES[effectiveCityId as FlytCityId];
    if (known) return { lat: known.latitude, lng: known.longitude };
    const fromList = cities.find((c) => c.id === effectiveCityId);
    if (fromList) return { lat: fromList.latitude, lng: fromList.longitude };
    return mapCenterForOpsCity(opsCity);
  }, [effectiveCityId, cities, opsCity]);

  const cells = useMemo(() => initial?.cells ?? [], [initial?.cells]);
  const totals = useMemo(() => {
    return cells.reduce(
      (acc, c) => {
        acc.demand += c.activeDemand;
        acc.supply += c.availablePilots;
        acc.busyAware += c.unmetDemand ? 1 : 0;
        return acc;
      },
      { demand: 0, supply: 0, busyAware: 0 },
    );
  }, [cells]);

  const pressureRatio =
    totals.supply > 0 ? totals.demand / totals.supply : totals.demand > 0 ? Infinity : 0;

  const statusTone =
    !live
      ? "warning"
      : health?.status === "live" && socketStatus === "connected"
        ? "success"
        : health?.stale || health?.status === "stale" || health?.status === "empty"
          ? "warning"
          : "danger";

  const statusLabel = !live
    ? "Demo / offline"
    : refreshing
      ? "Updating"
      : socketStatus === "connecting"
        ? "Reconnecting"
        : health?.status === "empty"
          ? "No data"
          : health?.stale
            ? "Stale"
            : socketStatus === "connected"
              ? "Live"
              : "Delayed";

  const analyticsHref = `/heatmap/analytics?${new URLSearchParams({
    cityId: effectiveCityId,
    ...(categoryId ? { categoryId } : {}),
    ...(zoneId ? { zoneId } : {}),
    range: timeRange,
  }).toString()}`;

  const configHref = `/heatmap/configuration?cityId=${encodeURIComponent(effectiveCityId)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live HeatMap"
        description="H3 hexagonal demand vs eligible Pilot supply. Operational guidance only — not surge pricing."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone}>
              {!live ? (
                <FlaskConical className="mr-1 h-3.5 w-3.5" />
              ) : (
                <Radio className="mr-1 h-3.5 w-3.5" />
              )}
              {statusLabel}
            </Badge>
            <Badge tone="neutral">Socket {socketStatus}</Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onRefresh()}
              loading={refreshing}
              disabled={refreshing}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <Select
            label="City"
            value={effectiveCityId}
            onChange={(e) => {
              const next = e.target.value;
              setZoneId("");
              syncQuery({ cityId: next, zoneId: "" });
            }}
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Zone"
            value={zoneId}
            onChange={(e) => {
              const next = e.target.value;
              setZoneId(next);
              syncQuery({ zoneId: next });
            }}
          >
            <option value="">All zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </Select>
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => {
              const next = e.target.value;
              setCategoryId(next);
              syncQuery({ categoryId: next });
            }}
          >
            {!categoryId ? <option value="">Select category</option> : null}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </Select>
          <Select
            label="Time range"
            value={timeRange}
            onChange={(e) => {
              const next = e.target.value as HeatmapTimeRange;
              setTimeRange(next);
              syncQuery({ range: next });
            }}
          >
            {HEATMAP_TIME_RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Select
            label="H3 resolution"
            value={resolution ? String(resolution) : "config"}
            onChange={(e) => {
              const next = e.target.value === "config" ? null : Number(e.target.value);
              setResolution(next ?? undefined);
              syncQuery({ resolution: next });
            }}
          >
            <option value="config">City default ({health?.resolution ?? 8})</option>
            <option value="8">8 — city overview</option>
            <option value="9">9 — neighbourhood</option>
          </Select>
        </CardBody>
      </Card>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      {initial?.resolutionMismatch ? (
        <p className="text-sm text-warning">
          This map is requesting H3 resolution {initial.resolution}. Saved configuration uses{" "}
          {initial.appliedConfig?.resolution}. Cells are aggregated separately per resolution, so a
          mismatched view can be empty until processing catches up. Choose City default to follow the
          saved configuration.
        </p>
      ) : null}
      {initial?.appliedConfig ? (
        <p className="text-xs text-muted">
          Applied configuration version {initial.appliedConfig.configVersion ?? "—"} · demand window{" "}
          {initial.appliedConfig.demandWindowSeconds}s · GPS freshness{" "}
          {initial.appliedConfig.pilotFreshnessSeconds}s · generated{" "}
          {new Date(initial.appliedConfig.generatedAt).toLocaleTimeString()}
        </p>
      ) : null}
      {health?.stale && health.lastUpdatedAt ? (
        <p className="text-sm text-warning">
          Stale operational data — last valid aggregation{" "}
          {new Date(health.lastUpdatedAt).toLocaleString()} (
          {health.ageSeconds != null ? `${health.ageSeconds}s ago` : "age unknown"}). Showing last
          valid snapshot.
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        {loading && !health ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <Kpi label="Active demand" value={String(totals.demand)} />
            <Kpi label="Eligible pilots" value={String(totals.supply)} />
            <Kpi
              label="Demand / supply"
              value={
                Number.isFinite(pressureRatio) ? pressureRatio.toFixed(2) : totals.demand > 0 ? "∞" : "0"
              }
            />
            <Kpi label="Shortage cells" value={String(totals.busyAware)} />
            <Kpi label="H3 resolution" value={String(initial?.appliedConfig?.resolution ?? initial?.resolution ?? health?.resolution ?? "—")} />
            <Kpi
              label="Last update age"
              value={health?.ageSeconds != null ? `${health.ageSeconds}s` : "—"}
            />
          </>
        )}
      </div>

      <Card>
        <CardHeader
          title="Demand map"
          description="Backend H3 cell polygons. Intensity is operational only — not surge pricing."
          action={
            <Link href={analyticsHref} className="text-sm text-flyt-purple underline">
              Open Demand Analytics
            </Link>
          }
        />
        <CardBody className="relative">
          {loading && !initial ? (
            <Skeleton className="h-[420px]" />
          ) : (
            <>
              {loading ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/50 text-sm text-muted">
                  Updating map…
                </div>
              ) : null}
              {!cells.length ? (
                <div className="flex flex-col items-center gap-2 py-16 text-center text-muted">
                  <Hexagon className="h-8 w-8 opacity-40" />
                  <p>
                    No ride demand has been recorded for this selected area and time period.
                  </p>
                  <p className="text-xs">
                    Eligible Pilot supply alone does not paint cells — demand or supply activity is
                    required.
                  </p>
                </div>
              ) : (
                <HeatmapMap
                  cells={cells}
                  center={mapCenter}
                  className="h-[420px] w-full overflow-hidden rounded-xl border border-border"
                  selectedCellId={selectedCellId}
                  focusCellId={focusCellId}
                  onSelectCell={(id) => void openCell(id)}
                  legend={initial?.legend}
                />
              )}
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Top pressure cells"
          description="Highest operational demand pressure — aggregated only, no customer coordinates."
          action={
            <div className="flex items-center gap-3">
              <Select
                aria-label="Sort pressure cells"
                value={sort}
                onChange={(e) => setSort(e.target.value as PressureSort)}
                className="h-9 w-44"
              >
                <option value="pressure">Highest pressure</option>
                <option value="demand">Highest demand</option>
                <option value="supply">Lowest supply</option>
                <option value="recent">Most recent</option>
              </Select>
              <Link href={configHref} className="text-sm underline">
                Configure thresholds
              </Link>
            </div>
          }
        />
        <CardBody>
          {loading && !pressure ? (
            <Skeleton className="h-40" />
          ) : pressure?.cells.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">H3 cell</th>
                    <th className="py-2 pr-3 font-medium">Demand</th>
                    <th className="py-2 pr-3 font-medium">Pilots</th>
                    <th className="py-2 pr-3 font-medium">Pressure</th>
                    <th className="py-2 pr-3 font-medium">Intensity</th>
                    <th className="py-2 font-medium">Calculated</th>
                  </tr>
                </thead>
                <tbody>
                  {pressure.cells.map((row) => (
                    <tr
                      key={`${row.h3CellId}-${row.rank}`}
                      className="cursor-pointer border-b last:border-0 hover:bg-ground/60"
                      onClick={() => void openCell(row.h3CellId)}
                    >
                      <td className="py-2 pr-3 tabular-nums text-muted">{row.rank}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{row.h3CellId}</td>
                      <td className="py-2 pr-3">{row.activeDemand}</td>
                      <td className="py-2 pr-3">{row.availablePilots}</td>
                      <td className="py-2 pr-3">{row.demandPressure.toFixed(2)}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={intensityTone(row.intensity)}>{row.intensity}</Badge>
                      </td>
                      <td className="py-2 text-muted">
                        {new Date(row.calculatedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted">
              <Hexagon className="h-8 w-8 opacity-40" />
              <p>No pressure cells yet. Demand appears when rides are requested.</p>
              <Link href={analyticsHref} className="text-sm underline">
                Open Demand Analytics
              </Link>
            </div>
          )}
        </CardBody>
      </Card>

      <p className="text-xs text-muted">
        Heatmap intensity remains separate from surge pricing. Red cells do not automatically change
        customer fares. Live map uses current Redis aggregation; the time-range filter is preserved
        when opening Demand Analytics historical snapshots.
      </p>

      <Dialog
        open={Boolean(selectedCellId)}
        title="H3 cell details"
        description="Aggregated operational metrics only — no customer PII."
        onClose={() => {
          setSelectedCellId(null);
          setCellDetail(null);
        }}
        className="max-w-xl"
      >
        {detailLoading && !cellDetail ? (
          <Skeleton className="h-40" />
        ) : cellDetail ? (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <Detail label="H3 cell" value={cellDetail.h3CellId} mono />
              <Detail label="City" value={effectiveCityId} />
              <Detail label="Demand" value={String(cellDetail.activeDemand)} />
              <Detail label="Eligible pilots" value={String(cellDetail.availablePilots)} />
              <Detail label="Pressure" value={cellDetail.demandPressure.toFixed(2)} />
              <Detail
                label="Smoothed"
                value={
                  cellDetail.smoothedPressure != null
                    ? cellDetail.smoothedPressure.toFixed(2)
                    : "N/A"
                }
              />
              <Detail label="Intensity" value={cellDetail.intensity} />
              <Detail
                label="Freshness"
                value={
                  cellDetail.dataFreshnessSeconds != null
                    ? `${cellDetail.dataFreshnessSeconds}s`
                    : "N/A"
                }
              />
              <Detail
                label="Updated"
                value={new Date(cellDetail.calculatedAt).toLocaleString()}
              />
              <Detail
                label="Unmet demand"
                value={cellDetail.unmetDemand ? "Yes" : "No"}
              />
            </dl>
            {cellDetail.insights?.length ? (
              <div>
                <p className="mb-1 font-medium text-ink">Operational insights</p>
                <ul className="list-disc space-y-1 pl-5 text-muted">
                  {cellDetail.insights.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted">No cell details available.</p>
        )}
      </Dialog>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="text-xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
      </CardBody>
    </Card>
  );
}

function Detail({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-ink ${mono ? "font-mono text-xs break-all" : "font-medium"}`}>
        {value}
      </dd>
    </div>
  );
}
