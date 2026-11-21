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
  PhoneCall,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

const STATUS_FILTERS: Array<{ value: "" | SosLiveStatus; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "TRIGGERED", label: "Triggered" },
  { value: "ACKNOWLEDGED", label: "Acknowledged" },
  { value: "RESPONDER_SEARCHING", label: "Searching" },
  { value: "RESPONDER_OFFERED", label: "Offers out" },
  { value: "RESPONDER_EN_ROUTE", label: "En route" },
  { value: "ASSISTANCE_ACTIVE", label: "Assistance active" },
  { value: "EMERGENCY_HANDOVER", label: "Emergency handover" },
  { value: "NO_RESPONDER_AVAILABLE", label: "No responder" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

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

export default function SosQueuePage() {
  const router = useRouter();
  const { push } = useToast();
  const [kpis, setKpis] = useState<(SosDashboardKpis & { isDemo: boolean }) | null>(null);
  const [items, setItems] = useState<SosIncidentListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<"" | SosLiveStatus>("");
  const [role, setRole] = useState<"" | SosTriggeredByRole>("");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, list] = await Promise.all([
        getSosDashboard(),
        listSosIncidents({
          status: status || undefined,
          triggeredByRole: role || undefined,
          unassigned: unassignedOnly || undefined,
          limit: 100,
        }),
      ]);
      setKpis(dash);
      setItems(list.items);
      setTotal(list.total);
      setIsDemo(dash.isDemo || list.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load SOS queue", "error");
    } finally {
      setLoading(false);
    }
  }, [push, status, role, unassignedOnly]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 12_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const columns: Column<SosIncidentListItem>[] = [
    {
      key: "incident",
      header: "Incident",
      render: (i) => (
        <span className="font-mono text-xs font-semibold text-danger">{i.incidentNumber}</span>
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
      key: "location",
      header: "Location",
      render: (i) =>
        i.lastLocationAt ? (
          <span className="text-xs text-muted">
            {i.locationStale ? "Stale · " : ""}
            {formatRelative(i.lastLocationAt)}
          </span>
        ) : (
          <Badge tone="danger">No GPS</Badge>
        ),
    },
    {
      key: "opened",
      header: "Opened",
      render: (i) => formatRelative(i.triggerTime),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Emergency Ops"
        description="Live incident queue — acknowledge, assign responders, and escalate to 112 when needed. FLYT does not dispatch police."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <KpiCard
          label="Active SOS"
          value={String(kpis?.activeSosIncidents ?? "—")}
          icon={ShieldAlert}
          tone="danger"
        />
        <KpiCard
          label="Unassigned"
          value={String(kpis?.unassignedEmergencies ?? "—")}
          icon={Search}
          tone="warning"
        />
        <KpiCard
          label="Searching"
          value={String(kpis?.respondersSearching ?? "—")}
          icon={Radio}
          tone="info"
        />
        <KpiCard
          label="Accepted / en route"
          value={String(kpis?.respondersAccepted ?? "—")}
          icon={UserCheck}
          tone="success"
        />
        <KpiCard
          label="Needs intervention"
          value={String(kpis?.requiringAdminIntervention ?? "—")}
          icon={AlertTriangle}
          tone="danger"
        />
        <KpiCard
          label="Customer originated"
          value={String(kpis?.customerOriginated ?? "—")}
          icon={Users}
        />
        <KpiCard
          label="Pilot originated"
          value={String(kpis?.pilotOriginated ?? "—")}
          icon={PhoneCall}
        />
        <KpiCard
          label="Pending compensation"
          value={String(kpis?.pendingCompensationApprovals ?? "—")}
          icon={BadgeIndianRupee}
          tone="warning"
          href="/safety/compensation"
        />
      </div>

      <Card className="overflow-hidden border-red-200">
        <CardHeader
          title="Incident queue"
          description={loading ? "Loading…" : `${total} incident(s)`}
          action={
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-44">
                <Select
                  aria-label="Filter by status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "" | SosLiveStatus)}
                >
                  {STATUS_FILTERS.map((opt) => (
                    <option key={opt.value || "all"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-36">
                <Select
                  aria-label="Filter by role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as "" | SosTriggeredByRole)}
                >
                  <option value="">All roles</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="PILOT">Pilot</option>
                  <option value="ADMIN">Admin</option>
                  <option value="SYSTEM">System</option>
                </Select>
              </div>
              <label className="mb-2 flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  className="rounded border-border"
                  checked={unassignedOnly}
                  onChange={(e) => setUnassignedOnly(e.target.checked)}
                />
                Unassigned only
              </label>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            rows={items}
            onRowClick={(i) => router.push(`/safety/${i.id}`)}
            emptyTitle="No SOS incidents"
            emptyDescription="Active and filtered incidents will appear here."
          />
        </CardBody>
      </Card>
    </div>
  );
}
