"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SOS_SEVERITY_LABEL,
  SOS_STATUS_LABEL,
  getSosDashboard,
  listSosIncidents,
  personName,
} from "@/services/sos";
import type {
  SosDashboardKpis,
  SosIncidentListItem,
  SosLiveSeverity,
  SosLiveStatus,
  SosTriggeredByRole,
} from "@/types";
import {
  AlertTriangle,
  BadgeIndianRupee,
  Clock3,
  PhoneCall,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  Timer,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PAGE_SIZE = 25;

const STATUS_FILTERS: Array<{ value: "" | SosLiveStatus; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "TRIGGERED", label: "Triggered" },
  { value: "ACKNOWLEDGED", label: "Acknowledged" },
  { value: "RESPONDER_SEARCHING", label: "Searching" },
  { value: "RESPONDER_OFFERED", label: "Offers out" },
  { value: "RESPONDER_ACCEPTED", label: "Accepted" },
  { value: "RESPONDER_EN_ROUTE", label: "En route" },
  { value: "RESPONDER_ARRIVED", label: "Arrived" },
  { value: "ASSISTANCE_ACTIVE", label: "Assistance active" },
  { value: "EMERGENCY_HANDOVER", label: "Emergency handover" },
  { value: "NO_RESPONDER_AVAILABLE", label: "No responder" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

type QuickFilter =
  | "all"
  | "active"
  | "critical"
  | "unassigned"
  | "intervention"
  | "customer"
  | "pilot"
  | "accepted"
  | "en_route"
  | "resolved"
  | "closed";

type SocketStatus = "disconnected" | "connecting" | "connected" | "error";

function statusTone(status: SosLiveStatus): BadgeTone {
  switch (status) {
    case "RESOLVED":
    case "CLOSED":
      return "success";
    case "EMERGENCY_HANDOVER":
    case "NO_RESPONDER_AVAILABLE":
    case "NO_LOCATION":
    case "FAILED":
    case "TRIGGERED":
    case "ADMIN_ALERTED":
      return "danger";
    case "RESPONDER_EN_ROUTE":
    case "RESPONDER_ARRIVED":
    case "ASSISTANCE_ACTIVE":
    case "RESPONDER_ACCEPTED":
      return "info";
    case "FALSE_ALARM_REVIEW":
    case "RESPONDER_SEARCHING":
    case "RESPONDER_OFFERED":
      return "warning";
    default:
      return "neutral";
  }
}

function severityTone(severity: SosLiveSeverity): BadgeTone {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "danger";
    case "MEDIUM":
      return "warning";
    default:
      return "neutral";
  }
}

function kpiValue(
  kpis: SosDashboardKpis | null,
  key: keyof SosDashboardKpis,
  failed: boolean,
): string {
  if (failed) return "!";
  if (!kpis) return "—";
  const value = kpis[key];
  if (value == null) return "—";
  return String(value);
}

export default function SosQueuePage() {
  const router = useRouter();
  const [kpis, setKpis] = useState<(SosDashboardKpis & { isDemo: boolean }) | null>(null);
  const [items, setItems] = useState<SosIncidentListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [loadingKpis, setLoadingKpis] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [kpiError, setKpiError] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | SosLiveStatus>("");
  const [severity, setSeverity] = useState<"" | SosLiveSeverity>("");
  const [role, setRole] = useState<"" | SosTriggeredByRole>("");
  const [quick, setQuick] = useState<QuickFilter>("active");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>("disconnected");
  const [tick, setTick] = useState(0);
  const refreshInFlight = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(0);
  }, [status, severity, role, quick, search]);

  const listFilters = useMemo(() => {
    const base = {
      status: status || undefined,
      severity: severity || undefined,
      triggeredByRole: role || undefined,
      q: search || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      sort: "severity_desc" as const,
    };

    switch (quick) {
      case "active":
        return { ...base, activeOnly: true };
      case "critical":
        return { ...base, activeOnly: true, severity: "CRITICAL" as const };
      case "unassigned":
        return { ...base, unassigned: true };
      case "intervention":
        return { ...base, needsIntervention: true };
      case "customer":
        return { ...base, activeOnly: true, triggeredByRole: "CUSTOMER" as const };
      case "pilot":
        return { ...base, activeOnly: true, triggeredByRole: "PILOT" as const };
      case "accepted":
        return {
          ...base,
          statuses: ["RESPONDER_ACCEPTED", "RESPONDER_EN_ROUTE", "RESPONDER_ARRIVED"] as SosLiveStatus[],
        };
      case "en_route":
        return { ...base, status: "RESPONDER_EN_ROUTE" as const };
      case "resolved":
        return { ...base, status: "RESOLVED" as const };
      case "closed":
        return { ...base, status: "CLOSED" as const };
      default:
        return base;
    }
  }, [status, severity, role, quick, search, page]);

  const refreshKpis = useCallback(async () => {
    setLoadingKpis(true);
    setKpiError(false);
    try {
      const dash = await getSosDashboard();
      setKpis(dash);
      setIsDemo(dash.isDemo);
    } catch {
      setKpiError(true);
    } finally {
      setLoadingKpis(false);
    }
  }, []);

  const refreshList = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setLoadingList(true);
    setListError(null);
    try {
      const list = await listSosIncidents(listFilters);
      setItems(list.items);
      setTotal(list.total);
      setIsDemo((prev) => prev || list.isDemo);
      setLastUpdated(new Date());
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Could not load incident queue");
    } finally {
      setLoadingList(false);
      refreshInFlight.current = false;
    }
  }, [listFilters]);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshKpis(), refreshList()]);
  }, [refreshKpis, refreshList]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Fallback poll — slower when socket is healthy.
  useEffect(() => {
    const interval = socketStatus === "connected" ? 45_000 : 12_000;
    const timer = setInterval(() => void refreshAll(), interval);
    return () => clearInterval(timer);
  }, [refreshAll, socketStatus]);

  // Age labels tick every 30s without refetch.
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let unsubEvents: (() => void) | undefined;
    let unsubStatus: (() => void) | undefined;
    void import("@/lib/admin-socket").then(
      ({
        ADMIN_SOCKET_EVENTS,
        connectAdminSocket,
        onAdminSocketStatus,
        subscribeAdminEvents,
      }) => {
        connectAdminSocket();
        unsubStatus = onAdminSocketStatus(setSocketStatus);
        unsubEvents = subscribeAdminEvents(
          [
            ADMIN_SOCKET_EVENTS.sosAlert,
            ADMIN_SOCKET_EVENTS.sosUpdate,
            ADMIN_SOCKET_EVENTS.sosLocation,
            ADMIN_SOCKET_EVENTS.sosResponder,
          ],
          () => {
            void refreshAll();
          },
        );
      },
    );
    return () => {
      unsubEvents?.();
      unsubStatus?.();
    };
  }, [refreshAll]);

  const clearFilters = () => {
    setQuick("active");
    setStatus("");
    setSeverity("");
    setRole("");
    setSearchInput("");
    setSearch("");
    setPage(0);
  };

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: Column<SosIncidentListItem>[] = [
    {
      key: "incident",
      header: "Incident",
      render: (i) => (
        <Link
          href={`/safety/${i.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-xs font-semibold text-danger hover:underline"
        >
          {i.incidentNumber}
        </Link>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (i) => (
        <Badge tone={severityTone(i.severity)}>{SOS_SEVERITY_LABEL[i.severity]}</Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (i) => <Badge tone={statusTone(i.status)}>{SOS_STATUS_LABEL[i.status]}</Badge>,
    },
    {
      key: "role",
      header: "Triggered by",
      render: (i) => (
        <span className="text-xs font-medium uppercase tracking-wide text-muted">
          {i.triggeredByRole}
        </span>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (i) => personName(i.customer),
    },
    {
      key: "pilot",
      header: "Pilot",
      render: (i) => personName(i.pilot),
    },
    {
      key: "responder",
      header: "Responder",
      render: (i) =>
        i.assignedResponder ? (
          <span className="text-sm">
            {i.assignedResponder.name}
            <span className="ml-1 text-xs text-muted">({i.assignedResponder.status})</span>
          </span>
        ) : (
          <Badge tone="warning">Unassigned</Badge>
        ),
    },
    {
      key: "city",
      header: "City",
      render: (i) => <span className="text-xs text-muted">{i.city ?? "—"}</span>,
    },
    {
      key: "ride",
      header: "Ride",
      render: (i) =>
        i.rideId ? (
          <Link
            href={`/rides/${i.rideId}`}
            onClick={(e) => e.stopPropagation()}
            className="font-mono text-xs text-flyt-purple hover:underline"
          >
            {i.rideNumber ?? i.rideId.slice(0, 8)}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      key: "location",
      header: "Location",
      render: (i) =>
        i.lastLocationAt ? (
          <span className="text-xs text-muted">
            {i.locationStale ? "Stale · " : "Live · "}
            {formatRelative(i.lastLocationAt)}
          </span>
        ) : (
          <Badge tone="danger">No GPS</Badge>
        ),
    },
    {
      key: "age",
      header: "Age",
      render: (i) => {
        void tick;
        const label =
          i.ageLabel ??
          (i.triggerTime ? formatRelative(i.triggerTime).replace(/^about /, "") : "—");
        return <span className="text-xs font-medium text-ink">{label}</span>;
      },
    },
    {
      key: "response",
      header: "Response",
      render: (i) => (
        <span className="text-xs text-muted">{i.responseTimeLabel ?? "—"}</span>
      ),
    },
    {
      key: "opened",
      header: "Opened",
      render: (i) => formatRelative(i.triggerTime),
    },
  ];

  const quickFilters: Array<{ id: QuickFilter; label: string }> = [
    { id: "active", label: "Active" },
    { id: "critical", label: "Critical" },
    { id: "unassigned", label: "Unassigned" },
    { id: "intervention", label: "Needs intervention" },
    { id: "customer", label: "Customer" },
    { id: "pilot", label: "Pilot" },
    { id: "accepted", label: "Responder accepted" },
    { id: "en_route", label: "En route" },
    { id: "resolved", label: "Resolved" },
    { id: "closed", label: "Closed" },
    { id: "all", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Emergency Ops"
        description="Live safety operations center — acknowledge, assign responders, and escalate to 112 when needed. FLYT does not dispatch police."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                socketStatus === "connected"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : socketStatus === "connecting"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-border bg-ground text-muted",
              )}
              title="Realtime connection"
            >
              {socketStatus === "connected" ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {socketStatus === "connected"
                ? "Live"
                : socketStatus === "connecting"
                  ? "Connecting…"
                  : "Polling"}
            </span>
            {lastUpdated ? (
              <span className="text-[11px] text-muted">
                Updated {formatRelative(lastUpdated.toISOString())}
              </span>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshAll()}
              disabled={loadingList || loadingKpis}
            >
              <RefreshCw className={cn("h-4 w-4", (loadingList || loadingKpis) && "animate-spin")} />
              Refresh
            </Button>
            <Link href="/safety/responders">
              <Button variant="secondary" size="sm">
                <Siren className="h-4 w-4" />
                Responders
              </Button>
            </Link>
            <Link href="/safety/compensation">
              <Button variant="secondary" size="sm">
                <BadgeIndianRupee className="h-4 w-4" />
                Compensation
              </Button>
            </Link>
            <Link href="/safety/analytics">
              <Button variant="outline" size="sm">
                Analytics
              </Button>
            </Link>
            <Link href="/safety/live-assistance">
              <Button variant="outline" size="sm">
                Live Assistance
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">DEMO DATA</span> — connect the live backend and sign in
          to operate real SOS incidents.
        </div>
      ) : null}

      {kpiError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
          KPI metrics failed to load.{" "}
          <button type="button" className="font-semibold underline" onClick={() => void refreshKpis()}>
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <KpiCard
          label="Active incidents"
          value={kpiValue(kpis, "activeSosIncidents", kpiError)}
          icon={ShieldAlert}
          tone="danger"
        />
        <KpiCard
          label="Critical"
          value={kpiValue(kpis, "criticalIncidents", kpiError)}
          icon={Siren}
          tone="danger"
        />
        <KpiCard
          label="Unassigned"
          value={kpiValue(kpis, "unassignedEmergencies", kpiError)}
          icon={Search}
          tone="warning"
        />
        <KpiCard
          label="Awaiting response"
          value={kpiValue(kpis, "awaitingResponse", kpiError)}
          icon={Clock3}
          tone="warning"
        />
        <KpiCard
          label="Responder accepted"
          value={kpiValue(kpis, "respondersAccepted", kpiError)}
          icon={UserCheck}
          tone="success"
        />
        <KpiCard
          label="En route"
          value={kpiValue(kpis, "respondersEnRoute", kpiError)}
          icon={Radio}
          tone="info"
        />
        <KpiCard
          label="Needs intervention"
          value={kpiValue(kpis, "requiringAdminIntervention", kpiError)}
          icon={AlertTriangle}
          tone="danger"
        />
        <KpiCard
          label="Resolved today"
          value={kpiValue(kpis, "resolvedToday", kpiError)}
          icon={Timer}
          tone="success"
        />
        <KpiCard
          label="Avg response"
          value={
            kpiError
              ? "!"
              : (kpis?.averageResponseTimeLabel ?? (loadingKpis ? "—" : "n/a"))
          }
          icon={Clock3}
        />
        <KpiCard
          label="Avg resolution"
          value={
            kpiError
              ? "!"
              : (kpis?.averageResolutionTimeLabel ?? (loadingKpis ? "—" : "n/a"))
          }
          icon={Timer}
        />
        <KpiCard
          label="Customer originated"
          value={kpiValue(kpis, "customerOriginated", kpiError)}
          icon={Users}
        />
        <KpiCard
          label="Pilot originated"
          value={kpiValue(kpis, "pilotOriginated", kpiError)}
          icon={PhoneCall}
        />
        <KpiCard
          label="Pending compensation"
          value={kpiValue(kpis, "pendingCompensationApprovals", kpiError)}
          icon={BadgeIndianRupee}
          tone="warning"
          href="/safety/compensation"
        />
      </div>

      <Card className="overflow-hidden border-red-200">
        <CardHeader
          title="Incident queue"
          description={
            listError
              ? "Queue unavailable"
              : loadingList && items.length === 0
                ? "Loading…"
                : `${total} incident(s)`
          }
          action={
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-52">
                <Input
                  aria-label="Search incidents"
                  placeholder="ID, name, phone, ride…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
              <div className="w-40">
                <Select
                  aria-label="Filter by status"
                  value={status}
                  onChange={(e) => {
                    setQuick("all");
                    setStatus(e.target.value as "" | SosLiveStatus);
                  }}
                >
                  {STATUS_FILTERS.map((opt) => (
                    <option key={opt.value || "all"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-32">
                <Select
                  aria-label="Filter by severity"
                  value={severity}
                  onChange={(e) => {
                    setQuick("all");
                    setSeverity(e.target.value as "" | SosLiveSeverity);
                  }}
                >
                  <option value="">All severity</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </Select>
              </div>
              <div className="w-32">
                <Select
                  aria-label="Filter by role"
                  value={role}
                  onChange={(e) => {
                    setQuick("all");
                    setRole(e.target.value as "" | SosTriggeredByRole);
                  }}
                >
                  <option value="">All roles</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="PILOT">Pilot</option>
                  <option value="ADMIN">Admin</option>
                  <option value="SYSTEM">System</option>
                </Select>
              </div>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear
              </Button>
            </div>
          }
        />
        <div className="flex flex-wrap gap-1.5 border-b border-border px-4 py-2">
          {quickFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setQuick(f.id);
                if (f.id !== "all") {
                  setStatus("");
                  if (f.id === "critical") setSeverity("CRITICAL");
                  else setSeverity("");
                  if (f.id === "customer") setRole("CUSTOMER");
                  else if (f.id === "pilot") setRole("PILOT");
                  else setRole("");
                }
              }}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                quick === f.id
                  ? "border-danger/40 bg-danger/10 text-danger"
                  : "border-border bg-white text-muted hover:border-danger/30 hover:text-ink",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <CardBody className="p-0">
          {listError ? (
            <div className="space-y-3 px-4 py-10 text-center">
              <p className="text-sm text-danger">{listError}</p>
              <Button variant="outline" size="sm" onClick={() => void refreshList()}>
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={items}
              loading={loadingList && items.length === 0}
              onRowClick={(i) => router.push(`/safety/${i.id}`)}
              emptyTitle="No SOS incidents"
              emptyDescription="Active and filtered incidents will appear here."
            />
          )}
        </CardBody>
        {total > PAGE_SIZE ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted">
            <span>
              Page {page + 1} of {pageCount} · showing {items.length} of {total}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || loadingList}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= pageCount || loadingList}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
