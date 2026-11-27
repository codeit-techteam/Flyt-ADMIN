"use client";

import { DateRangeFilter } from "@/components/analytics/date-range-filter";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { AssistanceHistoryDrawer } from "@/components/safety/assistance-history-drawer";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  ADMIN_SOCKET_EVENTS,
  getAdminSocketStatus,
  onAdminSocketStatus,
  subscribeAdminEvents,
  type AdminSocketStatus,
} from "@/lib/admin-socket";
import { ALL_DATE_PRESETS, resolveDateRange } from "@/lib/date-range";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_STATUS_LABEL,
  exportAssistanceHistoryCsv,
  getAssistanceHistoryStats,
  listAssistanceHistory,
  listSafetyOperators,
  sessionCustomerName,
  type AssistanceHistoryQuery,
} from "@/services/safety-assistance";
import { downloadCsv } from "@/services/zone-analytics";
import type {
  DateRangePreset,
  ReportingDateRange,
  SafetyAssistanceClosedReason,
  SafetyAssistanceHistoryStats,
  SafetyAssistanceSession,
  SafetyAssistanceStatus,
  SafetyOperator,
} from "@/types";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  Headphones,
  RefreshCw,
  Timer,
  XCircle,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const PAGE_SIZE = 25;

type StatusFilter =
  | ""
  | SafetyAssistanceStatus
  | "ESCALATED_FILTER"
  | "REASSIGNED"
  | "ABANDONED";

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "", label: "All closed / escalated" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "FAILED", label: "Failed" },
  { value: "ESCALATED", label: "Escalated (active)" },
  { value: "ESCALATED_FILTER", label: "Ever escalated to SOS" },
  { value: "REASSIGNED", label: "Operator reassigned" },
  { value: "ABANDONED", label: "Abandoned (no operator)" },
];

function statusTone(status: SafetyAssistanceStatus): BadgeTone {
  switch (status) {
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "neutral";
    case "FAILED":
      return "danger";
    case "ESCALATED":
      return "danger";
    default:
      return "info";
  }
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function deltaHint(current: number, previous?: number): string | undefined {
  if (previous == null) return undefined;
  const diff = current - previous;
  if (diff === 0) return "vs prior period: flat";
  return `vs prior period: ${diff > 0 ? "+" : ""}${diff}`;
}

export default function AssistanceHistoryPage() {
  const { push } = useToast();
  const [sessions, setSessions] = useState<SafetyAssistanceSession[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<SafetyAssistanceHistoryStats | null>(null);
  const [operators, setOperators] = useState<SafetyOperator[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [operatorId, setOperatorId] = useState("");
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateField, setDateField] = useState<"requested" | "closed">("requested");
  const [period, setPeriod] = useState<ReportingDateRange>(() =>
    resolveDateRange("last_30_days"),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>(getAdminSocketStatus());
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(0);
  }, [statusFilter, operatorId, city, debouncedSearch, period.from, period.to, dateField]);

  const queryFilters = useMemo((): AssistanceHistoryQuery => {
    const base: AssistanceHistoryQuery = {
      includeEscalated: true,
      from: period.from,
      to: period.to,
      dateField,
      q: debouncedSearch || undefined,
      operatorId: operatorId || undefined,
      city: city.trim() || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      sortBy: dateField === "closed" ? "closedAt" : "requestedAt",
      sortDir: "desc",
    };

    if (statusFilter === "ESCALATED_FILTER") {
      base.escalated = true;
    } else if (statusFilter === "REASSIGNED") {
      base.reassigned = true;
    } else if (statusFilter === "ABANDONED") {
      base.closedReason = "NO_OPERATOR" satisfies SafetyAssistanceClosedReason;
      base.status = "FAILED";
    } else if (statusFilter) {
      base.status = statusFilter as SafetyAssistanceStatus;
    }
    return base;
  }, [period, dateField, debouncedSearch, operatorId, city, page, statusFilter]);

  const statsFilters = useMemo((): AssistanceHistoryQuery => {
    return {
      status: queryFilters.status,
      priority: queryFilters.priority,
      operatorId: queryFilters.operatorId,
      customerId: queryFilters.customerId,
      rideId: queryFilters.rideId,
      city: queryFilters.city,
      closedReason: queryFilters.closedReason,
      escalated: queryFilters.escalated,
      reassigned: queryFilters.reassigned,
      includeEscalated: queryFilters.includeEscalated,
      q: queryFilters.q,
      dateField: queryFilters.dateField,
      from: queryFilters.from,
      to: queryFilters.to,
    };
  }, [queryFilters]);

  const refresh = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setLoading(true);
      else setSearching(true);
      setError(null);
      try {
        const [listRes, statsRes, opsRes] = await Promise.all([
          listAssistanceHistory(queryFilters),
          getAssistanceHistoryStats(statsFilters),
          listSafetyOperators({ limit: 100, offset: 0, paged: true }).catch(() => ({
            operators: [] as SafetyOperator[],
            total: 0,
            limit: 100,
            offset: 0,
            isDemo: false,
            mode: "demo" as const,
          })),
        ]);
        setSessions(listRes.sessions);
        setTotal(listRes.total);
        setStats(statsRes);
        setIsDemo(listRes.isDemo || statsRes.isDemo);
        setOperators(opsRes.operators ?? []);
        setLastRefreshAt(new Date().toISOString());
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not load assistance history";
        setError(message);
        if (!opts?.quiet) push(message, "error");
      } finally {
        setLoading(false);
        setSearching(false);
      }
    },
    [queryFilters, statsFilters, push],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => onAdminSocketStatus(setSocketStatus), []);

  useEffect(() => {
    if (!autoRefresh) return;
    return subscribeAdminEvents(
      [
        ADMIN_SOCKET_EVENTS.safetySession,
        ADMIN_SOCKET_EVENTS.safetyRequest,
        ADMIN_SOCKET_EVENTS.safetyCall,
      ],
      () => {
        void refresh({ quiet: true });
      },
    );
  }, [autoRefresh, refresh]);

  useEffect(() => {
    if (!autoRefresh) return;
    const intervalMs = socketStatus === "connected" ? 45_000 : 20_000;
    const id = setInterval(() => void refresh({ quiet: true }), intervalMs);
    return () => clearInterval(id);
  }, [autoRefresh, socketStatus, refresh]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const applyKpiFilter = (next: StatusFilter | "") => {
    setStatusFilter(next);
  };

  async function handleExport() {
    setExporting(true);
    try {
      const { csv, filename } = await exportAssistanceHistoryCsv(statsFilters);
      downloadCsv(filename, csv);
      push("History export downloaded", "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setExporting(false);
    }
  }

  const columns: Column<SafetyAssistanceSession>[] = [
    {
      key: "id",
      header: "Session",
      render: (s) => (
        <span className="font-mono text-xs font-semibold text-flyt-purple">{s.id.slice(0, 8)}</span>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (s) => (
        <div>
          <div className="font-medium">{sessionCustomerName(s)}</div>
          <div className="hidden text-xs text-muted md:block">
            {s.customer?.phone ? formatPhone(s.customer.phone) : "—"}
          </div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      className: "hidden lg:table-cell",
      render: () => "She Mode HELP",
    },
    {
      key: "ride",
      header: "Ride",
      render: (s) => (
        <span className="font-mono text-xs">{s.ride?.rideNumber ?? s.rideId.slice(0, 8)}</span>
      ),
    },
    {
      key: "operator",
      header: "Operator",
      render: (s) => s.operator?.displayName ?? "—",
    },
    {
      key: "requested",
      header: "Requested",
      className: "hidden md:table-cell",
      render: (s) => (
        <div>
          <div>{formatRelative(s.requestedAt)}</div>
          <div className="text-[11px] text-muted">{formatDateTime(s.requestedAt)}</div>
        </div>
      ),
    },
    {
      key: "assigned",
      header: "Accepted",
      className: "hidden xl:table-cell",
      render: (s) => (s.assignedAt ? formatDateTime(s.assignedAt) : "—"),
    },
    {
      key: "ended",
      header: "Ended",
      className: "hidden lg:table-cell",
      render: (s) => (s.closedAt ? formatDateTime(s.closedAt) : "—"),
    },
    {
      key: "response",
      header: "Response",
      className: "hidden xl:table-cell",
      render: (s) => formatDuration(s.responseSeconds ?? s.waitingSeconds),
    },
    {
      key: "duration",
      header: "Duration",
      className: "hidden xl:table-cell",
      render: (s) => formatDuration(s.handleSeconds),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <Badge tone={statusTone(s.status)}>{SAFETY_ASSISTANCE_STATUS_LABEL[s.status]}</Badge>
      ),
    },
    {
      key: "escalation",
      header: "Escalation",
      className: "hidden md:table-cell",
      render: (s) =>
        s.linkedIncidentId || s.status === "ESCALATED" || s.closedReason === "ESCALATED_TO_SOS" ? (
          <Badge tone="danger">SOS</Badge>
        ) : (
          "—"
        ),
    },
    {
      key: "city",
      header: "City",
      className: "hidden lg:table-cell",
      render: (s) => s.city ?? s.operator?.city ?? "—",
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assistance History"
        description="Immutable safety assistance records for investigation, audit, and operator performance review."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAutoRefresh((v) => !v)}
              title="Toggle automatic refresh"
            >
              {socketStatus === "connected" ? (
                <Wifi className="h-4 w-4 text-success" />
              ) : (
                <WifiOff className="h-4 w-4 text-muted" />
              )}
              {autoRefresh ? "Live on" : "Live off"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExport()}
              disabled={exporting || loading}
            >
              <Download className="h-4 w-4" />
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
            <Link href="/safety/live-assistance">
              <Button variant="secondary" size="sm">
                <Headphones className="h-4 w-4" />
                Live Assistance
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo ? (
        <div className="rounded-xl border border-amber-200 bg-warning-soft/50 px-4 py-2 text-xs font-medium text-warning">
          DEMO DATA — history rows are fixtures for UI verification. Connect a live admin JWT for
          PostgreSQL-backed records.
        </div>
      ) : null}

      {lastRefreshAt ? (
        <p className="text-xs text-muted">
          Last refreshed {formatRelative(lastRefreshAt)}
          {socketStatus === "connected" ? " · socket connected" : " · polling fallback"}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total sessions"
          value={String(stats?.totalSessions ?? "—")}
          hint={deltaHint(stats?.totalSessions ?? 0, stats?.previous?.totalSessions)}
          icon={Headphones}
          onClick={() => applyKpiFilter("")}
          tone="default"
        />
        <KpiCard
          label="Completed"
          value={String(stats?.completedSessions ?? "—")}
          hint={deltaHint(stats?.completedSessions ?? 0, stats?.previous?.completedSessions)}
          icon={CheckCircle2}
          onClick={() => applyKpiFilter("COMPLETED")}
          tone="success"
        />
        <KpiCard
          label="Cancelled"
          value={String(stats?.cancelledSessions ?? "—")}
          hint={deltaHint(stats?.cancelledSessions ?? 0, stats?.previous?.cancelledSessions)}
          icon={XCircle}
          onClick={() => applyKpiFilter("CANCELLED")}
          tone="default"
        />
        <KpiCard
          label="Failed"
          value={String(stats?.failedSessions ?? "—")}
          hint={deltaHint(stats?.failedSessions ?? 0, stats?.previous?.failedSessions)}
          icon={AlertTriangle}
          onClick={() => applyKpiFilter("FAILED")}
          tone="warning"
        />
        <KpiCard
          label="Escalated"
          value={String(stats?.escalatedSessions ?? "—")}
          hint={deltaHint(stats?.escalatedSessions ?? 0, stats?.previous?.escalatedSessions)}
          icon={AlertTriangle}
          onClick={() => applyKpiFilter("ESCALATED_FILTER")}
          tone="danger"
        />
        <KpiCard
          label="Avg response"
          value={formatDuration(stats?.avgResponseSeconds)}
          hint="requested → assigned"
          icon={Timer}
          tone="info"
        />
        <KpiCard
          label="Avg handle"
          value={formatDuration(stats?.avgHandleSeconds)}
          hint="assigned → closed"
          icon={Clock3}
          tone="info"
        />
        <KpiCard
          label="Sessions today"
          value={String(stats?.sessionsToday ?? "—")}
          hint="IST calendar day"
          icon={Headphones}
          onClick={() => {
            setPeriod(resolveDateRange("today"));
            applyKpiFilter("");
          }}
          tone="default"
        />
      </div>

      <Card>
        <CardHeader
          title="Filters"
          description="Server-side search and filters. Date range uses Asia/Kolkata day boundaries."
        />
        <CardBody className="space-y-4">
          <DateRangeFilter
            period={period}
            onPresetChange={(preset: DateRangePreset) => {
              if ((ALL_DATE_PRESETS as readonly string[]).includes(preset)) {
                setPeriod(resolveDateRange(preset));
              }
            }}
            onCustomChange={(next) => setPeriod(resolveDateRange("custom", next))}
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <Input
              aria-label="Search history"
              placeholder="Session, customer, phone, operator, ride, incident…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              aria-label="Status filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Operator filter"
              value={operatorId}
              onChange={(e) => setOperatorId(e.target.value)}
            >
              <option value="">All operators</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.displayName}
                </option>
              ))}
            </Select>
            <Input
              aria-label="City filter"
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Select
              aria-label="Date field"
              value={dateField}
              onChange={(e) => setDateField(e.target.value as "requested" | "closed")}
            >
              <option value="requested">Filter by requested date</option>
              <option value="closed">Filter by closed date</option>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
                setOperatorId("");
                setCity("");
                setDateField("requested");
                setPeriod(resolveDateRange("last_30_days"));
              }}
            >
              Clear filters
            </Button>
            {searching ? <span className="text-xs text-muted">Searching…</span> : null}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Session history"
          description={
            loading
              ? "Loading…"
              : error
                ? "Could not load sessions"
                : `${total} session(s) · page ${page + 1} of ${totalPages}`
          }
        />
        <CardBody className="p-0">
          {error && sessions.length === 0 ? (
            <div className="space-y-3 px-5 py-10 text-center">
              <p className="text-sm text-danger">{error}</p>
              <Button size="sm" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={sessions}
              loading={loading}
              onRowClick={(row) => {
                setSelectedId(row.id);
                setDrawerOpen(true);
              }}
              emptyTitle="No assistance sessions found"
              emptyDescription="Completed, cancelled, failed, and escalated assistance records will appear here after sessions are closed."
              emptyAction={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => void refresh()}>
                    Refresh
                  </Button>
                  <Link href="/safety/live-assistance">
                    <Button size="sm" variant="secondary">
                      Live Assistance
                    </Button>
                  </Link>
                </div>
              }
            />
          )}
          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <p className="text-xs text-muted">
                Page {page + 1} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 0 || loading}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <AssistanceHistoryDrawer
        sessionId={selectedId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onNoteAdded={() => void refresh({ quiet: true })}
      />
    </div>
  );
}
