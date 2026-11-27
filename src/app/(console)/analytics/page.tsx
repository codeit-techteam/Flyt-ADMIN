"use client";

import { DateRangeFilter } from "@/components/analytics/date-range-filter";
import { DemandSupplyPanel } from "@/components/analytics/demand-supply-panel";
import { OnboardingComparison } from "@/components/analytics/onboarding-comparison";
import {
  RideActivityChart,
  formatPeakDescription,
  usePeakHour,
} from "@/components/analytics/ride-activity-chart";
import {
  ZoneCustomerKpis,
  ZonePilotKpis,
  ZoneRecentActivity,
  ZoneRideKpis,
} from "@/components/analytics/zone-kpi-grids";
import { ZoneReportTable } from "@/components/analytics/zone-report-table";
import { ZoneSelector, type ZoneSelection } from "@/components/analytics/zone-selector";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { rideCategoryLabel } from "@/config/ride-categories";
import { Button } from "@/components/ui/button";
import { ALL_ZONES_ID, getZoneLabel, isZoneId } from "@/config/zones";
import { ALL_DATE_PRESETS, DATE_PRESET_LABELS, resolveDateRange } from "@/lib/date-range";
import { useOpsCity } from "@/lib/ops-city-context";
import {
  analyticsSummaryToCsv,
  downloadCsv,
  getZoneAnalyticsBundle,
  zoneReportToCsv,
} from "@/services/zone-analytics";
import type { DateRangePreset, ZoneAnalyticsBundle } from "@/types";
import { Download, FlaskConical } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

function AnalyticsPageInner() {
  const router = useRouter();
  const { cityId, label: cityLabel } = useOpsCity();
  const searchParams = useSearchParams();
  const initialZoneParam = searchParams.get("zone") ?? ALL_ZONES_ID;
  const initialPreset = (searchParams.get("period") as DateRangePreset | null) ?? "today";

  // Live ServiceZone UUIDs are valid selections; demo uses kebab ZoneId.
  const [selection, setSelection] = useState<ZoneSelection | string>(() => {
    if (initialZoneParam === ALL_ZONES_ID || isZoneId(initialZoneParam)) return initialZoneParam;
    if (initialZoneParam.length > 8) return initialZoneParam;
    return ALL_ZONES_ID;
  });
  const [preset, setPreset] = useState<DateRangePreset>(
    ALL_DATE_PRESETS.includes(initialPreset) ? initialPreset : "today",
  );
  const [customFrom, setCustomFrom] = useState(() => resolveDateRange("custom").from);
  const [customTo, setCustomTo] = useState(() => resolveDateRange("custom").to);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ZoneAnalyticsBundle | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const period = resolveDateRange(preset, { from: customFrom, to: customTo });
  const peakHour = usePeakHour(bundle?.analytics.activity ?? []);

  const syncUrl = useCallback(
    (zone: ZoneSelection | string, nextPreset: DateRangePreset) => {
      const params = new URLSearchParams();
      params.set("zone", zone);
      params.set("period", nextPreset);
      router.replace(`/analytics?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getZoneAnalyticsBundle({
      zoneId: selection,
      opsCityId: cityId,
      preset,
      from: customFrom,
      to: customTo,
    })
      .then((data) => {
        if (!cancelled) {
          setBundle(data);
          setUpdatedAt(new Date());
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message =
            err instanceof Error && err.message
              ? err.message
              : "Failed to load zone analytics. Please try again.";
          setError(message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selection, preset, customFrom, customTo, cityId]);

  const onZoneChange = (id: ZoneSelection | string) => {
    setSelection(id);
    syncUrl(id, preset);
  };

  const onPresetChange = (next: DateRangePreset) => {
    setPreset(next);
    syncUrl(selection, next);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Reports"
        description={`${
          bundle && !bundle.isDemo
            ? bundle.analytics.zoneName
            : getZoneLabel(selection as ZoneSelection)
        } · ${DATE_PRESET_LABELS[preset]} · ${cityLabel}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {bundle && !bundle.isDemo ? (
              <Badge tone="success">Live backend</Badge>
            ) : null}
            {bundle?.isDemo ? (
              <Badge tone="warning">
                <span className="inline-flex items-center gap-1">
                  <FlaskConical className="h-3 w-3" />
                  DEMO DATA
                </span>
              </Badge>
            ) : null}
            {updatedAt ? (
              <span className="text-[11px] text-muted">
                Updated {updatedAt.toLocaleTimeString()}
              </span>
            ) : null}
            {bundle ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    `flyt-analytics-summary-${period.from}_${period.to}.csv`,
                    analyticsSummaryToCsv(bundle),
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export summary
              </Button>
            ) : null}
            {bundle ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    `flyt-zone-report-${period.from}_${period.to}.csv`,
                    zoneReportToCsv(bundle.report),
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export zones
              </Button>
            ) : null}
          </div>
        }
      />

      <Card>
        <CardBody className="space-y-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
              City / zone
            </p>
            <ZoneSelector
              value={selection}
              onChange={onZoneChange}
              includeAll
              zones={
                bundle && !bundle.isDemo
                  ? bundle.zones.map((z) => ({
                      id: String(z.id),
                      name: z.name,
                      shortLabel: z.shortLabel,
                    }))
                  : undefined
              }
            />
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Reporting period
            </p>
            <DateRangeFilter
              period={period}
              onPresetChange={onPresetChange}
              onCustomChange={({ from, to }) => {
                setCustomFrom(from);
                setCustomTo(to);
              }}
            />
          </div>
        </CardBody>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : null}

      {error ? (
        <Card>
          <CardBody>
            <p className="text-sm text-danger">{error}</p>
          </CardBody>
        </Card>
      ) : null}

      {!loading && !error && bundle ? (
        <>
          <div className="rounded-xl border border-flyt-purple/15 bg-flyt-purple-soft/40 px-4 py-3">
            <p className="text-sm font-semibold text-flyt-purple">
              Viewing · {bundle.analytics.zoneName}
            </p>
            <p className="text-xs text-muted">
              Service area {bundle.analytics.status} · {period.from} → {period.to}
            </p>
          </div>

          <ZoneCustomerKpis data={bundle.analytics.customers} zoneId={selection} />
          <ZonePilotKpis data={bundle.analytics.pilots} zoneId={selection} />

          <OnboardingComparison
            rows={bundle.comparison}
            trend={bundle.analytics.onboardingTrend}
          />

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-ink">Ride operations</h2>
            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader
                  title="Ride activity"
                  description={formatPeakDescription(peakHour)}
                />
                <CardBody className="h-80 pt-2">
                  <RideActivityChart
                    data={bundle.analytics.activity}
                    gradientId="analyticsRideBar"
                  />
                </CardBody>
              </Card>
              <DemandSupplyPanel data={bundle.analytics.demandSupply} />
            </div>
            <ZoneRideKpis
              data={bundle.analytics.rides}
              zoneId={selection}
              showTitle={false}
            />
          </section>

          <ZoneReportTable
            rows={
              selection === ALL_ZONES_ID
                ? bundle.report
                : bundle.report.filter((r) => String(r.id) === String(selection))
            }
            periodLabel={DATE_PRESET_LABELS[preset]}
            isDemo={bundle.isDemo}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Vehicle category distribution" />
              <CardBody className="space-y-3">
                {bundle.analytics.vehicleDistribution.length ? (
                  bundle.analytics.vehicleDistribution.map((item) => (
                    <div key={item.category}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium text-ink">
                          {rideCategoryLabel(item.category)}
                        </span>
                        <span className="tabular-nums text-muted">
                          {item.rides} · {item.sharePct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-ground">
                        <div
                          className="h-2 rounded-full bg-flyt-purple"
                          style={{ width: `${Math.max(item.sharePct, 2)}%` }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted">No vehicle distribution available.</p>
                )}
              </CardBody>
            </Card>
            <ZoneRecentActivity events={bundle.analytics.recentEvents} />
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-12 w-72" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      }
    >
      <AnalyticsPageInner />
    </Suspense>
  );
}
