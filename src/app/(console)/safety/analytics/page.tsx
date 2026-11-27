"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import { getSosAnalytics } from "@/services/sos";
import type { SosAnalytics } from "@/types";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  MapPinned,
  RefreshCw,
  ShieldAlert,
  Siren,
  Timer,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function pct(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "n/a";
  return `${(rate * 100).toFixed(1)}%`;
}

export default function SosAnalyticsPage() {
  const { push } = useToast();
  const [data, setData] = useState<(SosAnalytics & { isDemo: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getSosAnalytics({
        dateFrom: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        dateTo: dateTo ? new Date(`${dateTo}T23:59:59`).toISOString() : undefined,
      });
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load analytics";
      setError(message);
      push(message, "error");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Analytics"
        description="Operational SOS metrics from the live incident database — not page-local estimates."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/safety">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Queue
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        }
      />

      {data?.isDemo ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">DEMO DATA</span> — analytics reflect demo fixtures until
          the live backend is connected.
        </div>
      ) : null}

      <Card>
        <CardHeader title="Date range" description="Defaults to the last 30 days (Asia/Kolkata ops day for KPIs)." />
        <CardBody className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Input
              type="date"
              label="From"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="w-44">
            <Input
              type="date"
              label="To"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <Button size="sm" onClick={() => void refresh()} disabled={loading}>
            Apply
          </Button>
        </CardBody>
      </Card>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {error}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      ) : null}

      {!data && loading ? <p className="text-sm text-muted">Loading analytics…</p> : null}

      {data ? (
        <>
          <p className="text-xs text-muted">
            Range {formatDateTime(data.range.from)} → {formatDateTime(data.range.to)}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Total SOS" value={String(data.totalIncidents)} icon={ShieldAlert} />
            <KpiCard
              label="Customer originated"
              value={String(data.customerOriginated)}
              icon={Users}
            />
            <KpiCard
              label="Pilot originated"
              value={String(data.pilotOriginated)}
              icon={Siren}
            />
            <KpiCard
              label="Acceptance rate"
              value={pct(data.responderAcceptanceRate)}
              icon={UserCheck}
              tone="info"
            />
            <KpiCard
              label="No-responder rate"
              value={pct(data.noResponderRate)}
              icon={XCircle}
              tone="warning"
            />
            <KpiCard
              label="Escalation rate"
              value={pct(data.escalationRate)}
              icon={AlertTriangle}
              tone="danger"
            />
            <KpiCard
              label="Intervention rate"
              value={pct(data.interventionRate)}
              icon={AlertTriangle}
              tone="warning"
            />
            <KpiCard
              label="Avg response"
              value={data.averageResponseTimeLabel ?? "n/a"}
              icon={Clock3}
              tone="success"
            />
            <KpiCard
              label="Avg arrival"
              value={data.averageArrivalTimeLabel ?? "n/a"}
              icon={MapPinned}
            />
            <KpiCard
              label="Avg resolution"
              value={data.averageResolutionTimeLabel ?? "n/a"}
              icon={Timer}
            />
            <KpiCard
              label="Offers accepted"
              value={`${data.offerStats.accepted}/${data.offerStats.total}`}
              icon={CheckCircle2}
            />
            <KpiCard
              label="Offers rejected / expired"
              value={`${data.offerStats.rejected} / ${data.offerStats.expired}`}
              icon={XCircle}
              tone="warning"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader title="By severity" />
              <CardBody className="space-y-2 text-sm">
                {Object.entries(data.bySeverity).length === 0 ? (
                  <p className="text-muted">No data</p>
                ) : (
                  Object.entries(data.bySeverity).map(([key, count]) => (
                    <div key={key} className="flex justify-between border-b border-border py-1.5 last:border-0">
                      <span className="text-muted">{key}</span>
                      <span className="font-semibold tabular-nums text-ink">{count}</span>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="By city" />
              <CardBody className="space-y-2 text-sm">
                {data.byCity.length === 0 ? (
                  <p className="text-muted">No city-linked incidents</p>
                ) : (
                  data.byCity.map((row) => (
                    <div
                      key={row.city}
                      className="flex justify-between border-b border-border py-1.5 last:border-0"
                    >
                      <span className="text-muted">{row.city}</span>
                      <span className="font-semibold tabular-nums text-ink">{row.count}</span>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="By day" />
              <CardBody className="max-h-72 space-y-2 overflow-y-auto text-sm">
                {data.byDay.length === 0 ? (
                  <p className="text-muted">No daily series</p>
                ) : (
                  data.byDay.map((row) => (
                    <div
                      key={row.day}
                      className="flex justify-between border-b border-border py-1.5 last:border-0"
                    >
                      <span className="text-muted">{formatDateTime(row.day).split(",")[0]}</span>
                      <span className="font-semibold tabular-nums text-ink">{row.count}</span>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
