"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_PRIORITY_LABEL,
  SAFETY_ASSISTANCE_STATUS_LABEL,
  acceptAssistanceSession,
  getSafetyAssistanceStats,
  listActiveAssistanceSessions,
  sessionCustomerName,
  sessionPilotName,
} from "@/services/safety-assistance";
import type {
  SafetyAssistancePriority,
  SafetyAssistanceSession,
  SafetyAssistanceStats,
  SafetyAssistanceStatus,
} from "@/types";
import {
  AlertTriangle,
  Headphones,
  PhoneCall,
  Radio,
  RefreshCw,
  Users,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

type StatusFilter = "" | SafetyAssistanceStatus | "CRITICAL" | "SLA_OVERDUE";

const FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "", label: "All active" },
  { value: "REQUESTED", label: "Requested" },
  { value: "QUEUED", label: "Waiting" },
  { value: "ASSIGNED", label: "Assigned" },
  { value: "CALL_INITIATED", label: "Calling" },
  { value: "CONNECTED", label: "Connected" },
  { value: "MONITORING", label: "Monitoring" },
  { value: "ESCALATED", label: "Escalated" },
  { value: "CRITICAL", label: "Critical priority" },
  { value: "SLA_OVERDUE", label: "SLA overdue" },
];

function statusTone(status: SafetyAssistanceStatus): BadgeTone {
  switch (status) {
    case "CONNECTED":
    case "MONITORING":
      return "success";
    case "ESCALATED":
      return "danger";
    case "REQUESTED":
    case "QUEUED":
      return "warning";
    case "CALL_INITIATED":
    case "ASSIGNED":
      return "info";
    default:
      return "neutral";
  }
}

function priorityTone(priority: SafetyAssistancePriority): BadgeTone {
  switch (priority) {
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

function formatWait(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export default function LiveAssistancePage() {
  const router = useRouter();
  const { push } = useToast();
  const [stats, setStats] = useState<(SafetyAssistanceStats & { isDemo: boolean }) | null>(null);
  const [sessions, setSessions] = useState<SafetyAssistanceSession[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<"connected" | "disconnected" | "connecting" | "error">(
    "disconnected",
  );
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);

  const refresh = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    try {
      const statusFilter =
        filter && filter !== "CRITICAL" && filter !== "SLA_OVERDUE"
          ? (filter as SafetyAssistanceStatus)
          : undefined;
      const priorityFilter = filter === "CRITICAL" ? ("CRITICAL" as const) : undefined;

      const [statsRes, listRes] = await Promise.all([
        getSafetyAssistanceStats(),
        listActiveAssistanceSessions({
          status: statusFilter,
          priority: priorityFilter,
          q: search.trim() || undefined,
        }),
      ]);
      setStats(statsRes);
      setSessions(listRes.sessions);
      setIsDemo(statsRes.isDemo || listRes.isDemo);
      setLastRefreshAt(new Date().toISOString());
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load assistance queue", "error");
    } finally {
      setLoading(false);
    }
  }, [filter, search, push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Polling fallback — slower when socket is connected.
  useEffect(() => {
    const intervalMs = socketStatus === "connected" ? 30_000 : 12_000;
    const timer = setInterval(() => void refresh({ quiet: true }), intervalMs);
    return () => clearInterval(timer);
  }, [refresh, socketStatus]);

  // Real-time assistance sockets (with polling fallback above).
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
        unsubStatus = onAdminSocketStatus((s) => setSocketStatus(s));
        unsubEvents = subscribeAdminEvents(
          [
            ADMIN_SOCKET_EVENTS.safetyRequest,
            ADMIN_SOCKET_EVENTS.safetySession,
            ADMIN_SOCKET_EVENTS.safetyCall,
            ADMIN_SOCKET_EVENTS.safetyPilot,
            ADMIN_SOCKET_EVENTS.safetyRide,
          ],
          () => {
            void refresh({ quiet: true });
          },
        );
      },
    );
    return () => {
      unsubEvents?.();
      unsubStatus?.();
    };
  }, [refresh]);

  const filtered = useMemo(() => {
    if (filter === "SLA_OVERDUE") {
      return sessions.filter((s) => s.slaOverdue);
    }
    // Server already applied status/priority/search when live; still apply locally for demo + SLA.
    return sessions;
  }, [sessions, filter]);

  const onAccept = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAcceptingId(sessionId);
    try {
      const updated = await acceptAssistanceSession(sessionId);
      push("Session accepted", "success");
      router.push(`/safety/live-assistance/${updated.id}`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Accept failed", "error");
      void refresh({ quiet: true });
    } finally {
      setAcceptingId(null);
    }
  };

  const columns: Column<SafetyAssistanceSession>[] = [
    {
      key: "id",
      header: "Session",
      render: (s) => (
        <span className="font-mono text-xs font-semibold text-flyt-purple">
          {s.id.slice(0, 8)}
        </span>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      render: (s) => (
        <Badge tone={priorityTone(s.priority)}>
          {SAFETY_ASSISTANCE_PRIORITY_LABEL[s.priority]}
        </Badge>
      ),
    },
    {
      key: "ride",
      header: "Ride",
      render: (s) => (
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-ink">{s.ride?.rideNumber ?? s.rideId.slice(0, 8)}</p>
          <p className="text-[11px] text-muted">{s.ride?.status ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (s) => (
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-ink">{sessionCustomerName(s)}</p>
          {s.ride?.mode ? (
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {s.ride.mode}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "pilot",
      header: "Pilot",
      render: (s) => sessionPilotName(s),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={statusTone(s.status)}>{SAFETY_ASSISTANCE_STATUS_LABEL[s.status]}</Badge>
          {s.slaOverdue ? <Badge tone="danger">SLA</Badge> : null}
        </div>
      ),
    },
    {
      key: "wait",
      header: "Wait",
      render: (s) => (
        <span className={s.slaOverdue ? "font-semibold text-danger" : "tabular-nums text-ink"}>
          {formatWait(s.waitingSeconds)}
        </span>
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
      render: (s) => formatRelative(s.requestedAt),
    },
    {
      key: "actions",
      header: "",
      render: (s) => {
        const canAccept = s.status === "REQUESTED" || s.status === "QUEUED";
        if (!canAccept) {
          return (
            <Link
              href={`/safety/live-assistance/${s.id}`}
              onClick={(e) => e.stopPropagation()}
              className="text-xs font-semibold text-flyt-purple hover:underline"
            >
              Open
            </Link>
          );
        }
        return (
          <Button
            size="sm"
            variant="primary"
            loading={acceptingId === s.id}
            onClick={(e) => void onAccept(s.id, e)}
          >
            Accept
          </Button>
        );
      },
    },
  ];

  const voiceReady = stats?.voiceProductionReady === true;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Assistance"
        description="Real-time She Mode safety assistance queue — accept, monitor, and escalate."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Link href="/safety/operators">
              <Button variant="secondary" size="sm">
                Operators
              </Button>
            </Link>
            <Link href="/safety/assistance-history">
              <Button variant="outline" size="sm">
                History
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
        <span className="font-semibold uppercase tracking-wide text-muted">Realtime</span>
        <Badge tone={socketStatus === "connected" ? "success" : "warning"}>
          {socketStatus === "connected" ? (
            <span className="inline-flex items-center gap-1">
              <Wifi className="h-3 w-3" /> Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <WifiOff className="h-3 w-3" /> Polling fallback
            </span>
          )}
        </Badge>
        {lastRefreshAt ? (
          <span className="text-muted">Updated {formatRelative(lastRefreshAt)}</span>
        ) : null}
        <span className="mx-1 text-border">|</span>
        <span className="font-semibold uppercase tracking-wide text-muted">Voice</span>
        <Badge tone={voiceReady ? "success" : "warning"}>
          {voiceReady ? "Production ready" : "Not configured for production"}
        </Badge>
        <span className="text-muted">
          Provider:{" "}
          <span className="font-mono font-medium text-ink">{stats?.voiceProvider ?? "—"}</span>
          {stats?.voiceEnvironment ? ` · ${stats.voiceEnvironment}` : ""}
        </span>
        {isDemo ? (
          <Badge tone="warning" className="ml-auto">
            DEMO DATA
          </Badge>
        ) : null}
      </div>

      {(stats?.overdueWaiting ?? 0) > 0 || (stats?.criticalWaiting ?? 0) > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-warning-soft/50 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Queue attention required</p>
            <p className="text-xs opacity-90">
              {stats?.overdueWaiting ?? 0} waiting past SLA
              {stats?.sla?.warnSeconds ? ` (${stats.sla.warnSeconds}s)` : ""}
              {(stats?.criticalWaiting ?? 0) > 0
                ? ` · ${stats?.criticalWaiting} critical waiting`
                : ""}
              {stats?.longestWaitSeconds != null
                ? ` · longest wait ${formatWait(stats.longestWaitSeconds)}`
                : ""}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label="Active sessions"
          value={String(stats?.activeSessions ?? "—")}
          icon={Headphones}
          tone="info"
          onClick={() => setFilter("")}
        />
        <KpiCard
          label="Waiting"
          value={String(stats?.waitingRequests ?? "—")}
          icon={Radio}
          tone="warning"
          hint={
            stats?.avgWaitSeconds != null
              ? `Avg wait ${formatWait(stats.avgWaitSeconds)}`
              : "Requested + queued"
          }
          onClick={() => setFilter("QUEUED")}
        />
        <KpiCard
          label="Ops available"
          value={String(stats?.operatorsAvailable ?? "—")}
          icon={UserCheck}
          tone="success"
        />
        <KpiCard
          label="Ops busy"
          value={String(stats?.operatorsBusy ?? "—")}
          icon={Users}
        />
        <KpiCard
          label="Connected calls"
          value={String(stats?.connectedCalls ?? "—")}
          icon={PhoneCall}
          tone="info"
          hint="Connected + initiating"
          onClick={() => setFilter("CONNECTED")}
        />
        <KpiCard
          label="Escalated"
          value={String(stats?.escalatedIncidents ?? "—")}
          icon={AlertTriangle}
          tone="danger"
          href="/safety"
        />
      </div>

      <Card>
        <CardHeader
          title="Assistance queue"
          description={loading ? "Loading…" : `${filtered.length} session(s)`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-52">
                <Input
                  aria-label="Search sessions"
                  placeholder="Search customer, ride, phone…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-44">
                <Select
                  aria-label="Filter by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as StatusFilter)}
                >
                  {FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value || "all"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            rows={filtered}
            onRowClick={(row) => router.push(`/safety/live-assistance/${row.id}`)}
            emptyTitle="No active assistance"
            emptyDescription="Waiting and in-progress sessions will appear here."
          />
        </CardBody>
      </Card>
    </div>
  );
}
