"use client";

import { DateRangeFilter } from "@/components/analytics/date-range-filter";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { IncidentReportDrawer } from "@/components/safety/incident-report-drawer";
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
import { formatDateTime, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  exportSafetyIncidentReportsCsv,
  getSafetyIncidentReportAnalytics,
  getSafetyIncidentReportMetrics,
  listSafetyIncidentReports,
  listSafetyReportAssignees,
  type SafetyIncidentReportRow,
  type SafetyReportAnalytics,
  type SafetyReportAssignee,
  type SafetyReportListFilters,
  type SafetyReportMetrics,
} from "@/services/sos";
import { downloadCsv } from "@/services/zone-analytics";
import type { DateRangePreset, ReportingDateRange } from "@/types";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FolderSearch,
  RefreshCw,
  Siren,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const PAGE_SIZE = 25;

function statusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case "RESOLVED":
    case "CLOSED":
      return "success";
    case "REJECTED":
    case "ESCALATED":
      return "danger";
    case "UNDER_REVIEW":
    case "UNDER_INVESTIGATION":
    case "NEEDS_INFO":
    case "ACKNOWLEDGED":
      return "warning";
    default:
      return "neutral";
  }
}

function severityTone(severity: string): BadgeTone {
  switch (severity.toUpperCase()) {
    case "CRITICAL":
      return "danger";
    case "HIGH":
      return "warning";
    case "MEDIUM":
      return "info";
    default:
      return "neutral";
  }
}

function labelize(value: string): string {
  return value.replaceAll("_", " ");
}

export default function SafetyIncidentReportsPage() {
  const { push } = useToast();
  const [items, setItems] = useState<SafetyIncidentReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [metrics, setMetrics] = useState<SafetyReportMetrics | null>(null);
  const [analytics, setAnalytics] = useState<SafetyReportAnalytics | null>(null);
  const [assignees, setAssignees] = useState<SafetyReportAssignee[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [reporterFilter, setReporterFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [rideRelated, setRideRelated] = useState("");
  const [sort, setSort] = useState<SafetyReportListFilters["sort"]>("newest");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [period, setPeriod] = useState<ReportingDateRange>(() => resolveDateRange("last_30_days"));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>(getAdminSocketStatus());
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(0);
  }, [
    statusFilter,
    severityFilter,
    categoryFilter,
    reporterFilter,
    assigneeFilter,
    rideRelated,
    sort,
    debouncedSearch,
    period.from,
    period.to,
  ]);

  const filters = useMemo((): SafetyReportListFilters => {
    return {
      status: statusFilter || undefined,
      severity: severityFilter || undefined,
      category: categoryFilter || undefined,
      reporterRole: reporterFilter || undefined,
      assignedToAdminId: assigneeFilter || undefined,
      q: debouncedSearch || undefined,
      rideRelated: rideRelated === "yes" ? true : rideRelated === "no" ? false : undefined,
      from: period.from,
      to: period.to,
      sort,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    };
  }, [
    statusFilter,
    severityFilter,
    categoryFilter,
    reporterFilter,
    assigneeFilter,
    rideRelated,
    debouncedSearch,
    period.from,
    period.to,
    sort,
    page,
  ]);

  const refresh = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!opts?.soft) setLoading(true);
      setError(null);
      try {
        const [listRes, metricsRes, analyticsRes, assigneesRes] = await Promise.all([
          listSafetyIncidentReports(filters),
          getSafetyIncidentReportMetrics({ from: period.from, to: period.to }),
          getSafetyIncidentReportAnalytics({ from: period.from, to: period.to }),
          listSafetyReportAssignees().catch(() => [] as SafetyReportAssignee[]),
        ]);
        setItems(listRes.items);
        setTotal(listRes.total);
        setIsDemo(listRes.isDemo);
        setMetrics(metricsRes);
        setAnalytics(analyticsRes);
        setAssignees(assigneesRes);
        setLastRefreshAt(new Date().toISOString());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load safety reports");
        push(err instanceof Error ? err.message : "Could not load safety reports", "error");
      } finally {
        setLoading(false);
      }
    },
    [filters, period.from, period.to, push],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => onAdminSocketStatus(setSocketStatus), []);

  useEffect(() => {
    return subscribeAdminEvents(
      [ADMIN_SOCKET_EVENTS.safetyReportCreated, ADMIN_SOCKET_EVENTS.safetyReportUpdated],
      () => {
        void refresh({ soft: true });
      },
    );
  }, [refresh]);

  const resetFilters = () => {
    setStatusFilter("");
    setSeverityFilter("");
    setCategoryFilter("");
    setReporterFilter("");
    setAssigneeFilter("");
    setRideRelated("");
    setSort("newest");
    setSearch("");
    setPeriod(resolveDateRange("last_30_days"));
    setPage(0);
  };

  const openReport = (id: string) => {
    setSelectedId(id);
    setDrawerOpen(true);
  };

  const applyMetricFilter = (key: string) => {
    setPage(0);
    switch (key) {
      case "new":
        setStatusFilter("SUBMITTED");
        break;
      case "investigation":
        setStatusFilter("UNDER_INVESTIGATION");
        break;
      case "critical":
        setSeverityFilter("CRITICAL");
        setStatusFilter("");
        break;
      case "resolved":
        setStatusFilter("RESOLVED");
        break;
      case "escalated":
        setStatusFilter("ESCALATED");
        break;
      default:
        setStatusFilter("");
        setSeverityFilter("");
    }
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const { csv, filename } = await exportSafetyIncidentReportsCsv({
        ...filters,
        limit: undefined,
        offset: undefined,
      });
      downloadCsv(filename, csv);
      push("Export downloaded", "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<SafetyIncidentReportRow>[] = [
    {
      key: "reference",
      header: "Report ID",
      render: (r) => (
        <button type="button" className="text-left" onClick={() => openReport(r.id)}>
          <div className="font-medium text-flyt-purple hover:underline">
            {r.referenceId ?? r.reportNumber ?? r.id.slice(0, 8)}
          </div>
          <div className="text-xs text-muted">{labelize(r.category)}</div>
        </button>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (r) => (
        <Badge tone={severityTone(r.severity ?? "MEDIUM")}>{labelize(r.severity ?? "MEDIUM")}</Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <Badge tone={statusTone(r.status)}>{labelize(r.status)}</Badge>,
    },
    {
      key: "reporter",
      header: "Reported by",
      render: (r) => (
        <div>
          <div className="text-sm">{r.reporterName ?? "—"}</div>
          <div className="text-xs text-muted">{r.reporterRole ?? "—"}</div>
        </div>
      ),
    },
    {
      key: "subject",
      header: "Subject",
      render: (r) => <span className="text-sm">{r.subjectName ?? "—"}</span>,
    },
    {
      key: "ride",
      header: "Ride",
      render: (r) =>
        r.rideId ? (
          <Link href={`/rides/${r.rideId}`} className="text-sm text-flyt-purple hover:underline">
            {r.rideId.slice(0, 8)}
          </Link>
        ) : (
          <span className="text-sm text-muted">—</span>
        ),
    },
    {
      key: "city",
      header: "City",
      render: (r) => <span className="text-sm">{r.cityName ?? r.cityId ?? "—"}</span>,
    },
    {
      key: "assigned",
      header: "Assigned to",
      render: (r) => <span className="text-sm">{r.assignedToName ?? "Unassigned"}</span>,
    },
    {
      key: "submitted",
      header: "Submitted",
      render: (r) => (
        <div>
          <div className="text-sm">{formatDateTime(r.createdAt)}</div>
          <div className="text-xs text-muted">{formatRelative(r.createdAt)}</div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={() => openReport(r.id)}>
          Investigate
        </Button>
      ),
    },
  ];

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Safety Incident Reports"
        description="Review, investigate, and resolve safety reports submitted by Customers and Pilots."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/safety">
              <Button variant="secondary" size="sm">
                <Siren className="h-4 w-4" />
                SOS Queue
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => void onExport()} disabled={exporting}>
              <Download className="h-4 w-4" />
              {exporting ? "Exporting…" : "Export"}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          {socketStatus === "connected" ? (
            <Wifi className="h-3.5 w-3.5 text-success" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
          Live updates {socketStatus === "connected" ? "on" : "off"}
        </span>
        {lastRefreshAt ? <span>Updated {formatRelative(lastRefreshAt)}</span> : null}
      </div>

      {isDemo ? (
        <Card>
          <CardBody className="text-sm text-amber-800">
            Showing demo report fixtures. Connect a live admin JWT and disable demo mode to review
            real intake.
          </CardBody>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label="Total reports"
          value={String(metrics?.total ?? "—")}
          icon={ClipboardList}
          onClick={() => applyMetricFilter("all")}
        />
        <KpiCard
          label="New / unreviewed"
          value={String(metrics?.newUnreviewed ?? "—")}
          icon={FolderSearch}
          tone="info"
          onClick={() => applyMetricFilter("new")}
        />
        <KpiCard
          label="Under investigation"
          value={String(metrics?.underInvestigation ?? "—")}
          icon={FolderSearch}
          tone="warning"
          onClick={() => applyMetricFilter("investigation")}
        />
        <KpiCard
          label="Critical / high"
          value={String(metrics?.criticalHigh ?? "—")}
          icon={AlertTriangle}
          tone="danger"
          onClick={() => applyMetricFilter("critical")}
        />
        <KpiCard
          label="Resolved"
          value={String(metrics?.resolved ?? "—")}
          icon={CheckCircle2}
          tone="success"
          onClick={() => applyMetricFilter("resolved")}
        />
        <KpiCard
          label="Escalated"
          value={String(metrics?.escalated ?? "—")}
          icon={Siren}
          tone="danger"
          onClick={() => applyMetricFilter("escalated")}
        />
      </div>

      {analytics && analytics.total > 0 ? (
        <Card>
          <CardHeader
            title="Report analytics"
            description="Server-side aggregates for the selected date range. Allegations only — not guilt."
          />
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Resolution rate</p>
                <p className="mt-1 text-xl font-bold tabular-nums">
                  {Math.round(analytics.resolutionRate * 100)}%
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Escalation rate</p>
                <p className="mt-1 text-xl font-bold tabular-nums">
                  {Math.round(analytics.escalationRate * 100)}%
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Top category</p>
                <p className="mt-1 font-medium">
                  {analytics.byCategory[0]
                    ? `${labelize(analytics.byCategory[0].category)} (${analytics.byCategory[0].count})`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Customer vs Pilot</p>
                <p className="mt-1 font-medium">
                  {analytics.byReporterRole
                    .map((r) => `${r.reporterRole}: ${r.count}`)
                    .join(" · ") || "—"}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Report queue"
          description="Backend is the source of truth. Filters and pagination are server-backed."
        />
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <DateRangeFilter
              period={period}
              onPresetChange={(preset: DateRangePreset) => {
                if ((ALL_DATE_PRESETS as readonly string[]).includes(preset)) {
                  setPeriod(resolveDateRange(preset));
                }
              }}
              onCustomChange={(next) => setPeriod(resolveDateRange("custom", next))}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={resetFilters}>
                Reset filters
              </Button>
            </div>
          </div>

          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-6">
            <Input
              placeholder="Search report, ride, or ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search reports"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              <option value="SUBMITTED">New</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="UNDER_REVIEW">Under review</option>
              <option value="UNDER_INVESTIGATION">Under investigation</option>
              <option value="NEEDS_INFO">Awaiting information</option>
              <option value="ESCALATED">Escalated</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
              <option value="REJECTED">Rejected</option>
            </Select>
            <Select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Filter by severity"
            >
              <option value="">All severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              <option value="SAFETY_CONCERN">Safety concern</option>
              <option value="ACCIDENT_INJURY">Accident / injury</option>
              <option value="RIDER_BEHAVIOR">Rider behavior</option>
              <option value="HARASSMENT">Harassment</option>
              <option value="MEDICAL_EMERGENCY">Medical emergency</option>
              <option value="THEFT">Theft</option>
              <option value="THREAT">Threat</option>
              <option value="VEHICLE_ISSUE">Vehicle issue</option>
              <option value="ROUTE_LOCATION">Route / location</option>
              <option value="OTHER">Other</option>
            </Select>
            <Select
              value={reporterFilter}
              onChange={(e) => setReporterFilter(e.target.value)}
              aria-label="Filter by reporter type"
            >
              <option value="">All reporters</option>
              <option value="CUSTOMER">Customer</option>
              <option value="PILOT">Pilot</option>
            </Select>
            <Select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              aria-label="Filter by assignee"
            >
              <option value="">All officers</option>
              <option value="unassigned">Unassigned</option>
              {assignees.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Select
              value={rideRelated}
              onChange={(e) => setRideRelated(e.target.value)}
              aria-label="Filter by ride linkage"
            >
              <option value="">Ride-related: any</option>
              <option value="yes">Ride-related</option>
              <option value="no">Non-ride-related</option>
            </Select>
            <Select
              value={sort}
              onChange={(e) => setSort(e.target.value as SafetyReportListFilters["sort"])}
              aria-label="Sort reports"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="severity">Highest severity</option>
              <option value="updated">Recently updated</option>
              <option value="pending_longest">Pending longest</option>
            </Select>
          </div>

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
              <Button className="ml-3" size="sm" variant="secondary" onClick={() => void refresh()}>
                Retry
              </Button>
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <DataTable
              columns={columns}
              rows={items}
              emptyTitle={
                statusFilter || severityFilter || debouncedSearch
                  ? "No reports match your current filters."
                  : "No safety reports yet"
              }
              emptyDescription={
                statusFilter || severityFilter || debouncedSearch
                  ? "Try resetting filters to see the full queue."
                  : "Reports submitted by Customers and Pilots will appear here for review and investigation."
              }
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">
              {total === 0 ? "0 reports" : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total}`}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 0 || loading}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <span className="flex items-center text-muted">
                Page {page + 1} / {pageCount}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page + 1 >= pageCount || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      <IncidentReportDrawer
        reportId={selectedId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onChanged={() => void refresh({ soft: true })}
      />
    </div>
  );
}
