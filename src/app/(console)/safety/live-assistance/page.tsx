"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_STATUS_LABEL,
  acceptAssistanceSession,
  getSafetyAssistanceStats,
  listActiveAssistanceSessions,
  sessionCustomerName,
  sessionPilotName,
} from "@/services/safety-assistance";
import type {
  SafetyAssistanceSession,
  SafetyAssistanceStats,
  SafetyAssistanceStatus,
} from "@/types";
import {
  AlertTriangle,
  Headphones,
  PhoneCall,
  Radio,
  Users,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

const FILTER_OPTIONS: Array<{ value: "" | SafetyAssistanceStatus; label: string }> = [
  { value: "", label: "All active" },
  { value: "REQUESTED", label: "Requested" },
  { value: "QUEUED", label: "Waiting" },
  { value: "ASSIGNED", label: "Assigned" },
  { value: "CALL_INITIATED", label: "Calling" },
  { value: "CONNECTED", label: "Connected" },
  { value: "MONITORING", label: "Monitoring" },
  { value: "ESCALATED", label: "Escalated" },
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

export default function LiveAssistancePage() {
  const router = useRouter();
  const { push } = useToast();
  const [stats, setStats] = useState<(SafetyAssistanceStats & { isDemo: boolean }) | null>(null);
  const [sessions, setSessions] = useState<SafetyAssistanceSession[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [filter, setFilter] = useState<"" | SafetyAssistanceStatus>("");
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, listRes] = await Promise.all([
        getSafetyAssistanceStats(),
        listActiveAssistanceSessions(),
      ]);
      setStats(statsRes);
      setSessions(listRes.sessions);
      setIsDemo(statsRes.isDemo || listRes.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load assistance queue", "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const filtered = useMemo(() => {
    if (!filter) return sessions;
    return sessions.filter((s) => s.status === filter);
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
      key: "ride",
      header: "Ride",
      render: (s) => s.ride?.rideNumber ?? s.rideId.slice(0, 8),
    },
    {
      key: "customer",
      header: "Customer",
      render: (s) => sessionCustomerName(s),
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
        <Badge tone={statusTone(s.status)}>{SAFETY_ASSISTANCE_STATUS_LABEL[s.status]}</Badge>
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

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Assistance"
        description="Accept waiting requests and monitor active customer safety calls."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              Refresh
            </Button>
            <Link href="/safety/operators">
              <Button variant="secondary" size="sm">
                Operators
              </Button>
            </Link>
          </div>
        }
      />

      {stats ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
          <span className="font-semibold uppercase tracking-wide text-muted">Voice</span>
          <Badge tone={stats.voiceProductionReady ? "success" : "warning"}>
            {stats.voiceProductionReady ? "Production ready" : "Mock / non-production"}
          </Badge>
          <span className="text-muted">
            Provider: <span className="font-mono font-medium text-ink">{stats.voiceProvider}</span>
          </span>
          {isDemo ? (
            <Badge tone="warning" className="ml-auto">
              DEMO DATA
            </Badge>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label="Active sessions"
          value={String(stats?.activeSessions ?? "—")}
          icon={Headphones}
          tone="info"
        />
        <KpiCard
          label="Waiting"
          value={String(stats?.waitingRequests ?? "—")}
          icon={Radio}
          tone="warning"
          hint="Requested + queued"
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
            <div className="w-44">
              <Select
                aria-label="Filter by status"
                value={filter}
                onChange={(e) => setFilter(e.target.value as "" | SafetyAssistanceStatus)}
              >
                {FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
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
