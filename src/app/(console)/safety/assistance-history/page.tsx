"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_STATUS_LABEL,
  listAssistanceHistory,
  sessionCustomerName,
  sessionPilotName,
} from "@/services/safety-assistance";
import type { SafetyAssistanceSession, SafetyAssistanceStatus } from "@/types";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

const FILTER_OPTIONS: Array<{ value: "" | SafetyAssistanceStatus; label: string }> = [
  { value: "", label: "All closed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "FAILED", label: "Failed" },
];

function statusTone(status: SafetyAssistanceStatus): BadgeTone {
  switch (status) {
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "neutral";
    case "FAILED":
      return "danger";
    default:
      return "neutral";
  }
}

export default function AssistanceHistoryPage() {
  const router = useRouter();
  const { push } = useToast();
  const [sessions, setSessions] = useState<SafetyAssistanceSession[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [filter, setFilter] = useState<"" | SafetyAssistanceStatus>("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAssistanceHistory();
      setSessions(res.sessions);
      setIsDemo(res.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load history", "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const filtered = useMemo(() => {
    if (!filter) return sessions;
    return sessions.filter((s) => s.status === filter);
  }, [sessions, filter]);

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
      key: "reason",
      header: "Closed reason",
      render: (s) =>
        s.closedReason ? (
          <span className="text-xs">{s.closedReason.replaceAll("_", " ")}</span>
        ) : (
          "—"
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
      key: "closed",
      header: "Closed",
      render: (s) => (s.closedAt ? formatDateTime(s.closedAt) : "—"),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assistance History"
        description="Completed, cancelled, and failed safety assistance sessions."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Link href="/safety/live-assistance">
              <Button variant="secondary" size="sm">
                Live Assistance
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo ? (
        <div className="rounded-xl border border-amber-200 bg-warning-soft/50 px-4 py-2 text-xs font-medium text-warning">
          DEMO DATA — history rows are fixtures for UI verification.
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Closed sessions"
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
            emptyTitle="No closed sessions"
            emptyDescription="Completed, cancelled, and failed sessions will appear here."
          />
        </CardBody>
      </Card>
    </div>
  );
}
