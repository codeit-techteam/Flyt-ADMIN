"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { formatPhone } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import { listSafetyOperators, updateSafetyOperator } from "@/services/safety-assistance";
import type { SafetyOperator, SafetyOperatorStatus } from "@/types";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function operatorStatusTone(status: SafetyOperatorStatus): BadgeTone {
  switch (status) {
    case "AVAILABLE":
      return "success";
    case "BUSY":
      return "warning";
    case "ON_BREAK":
      return "info";
    default:
      return "neutral";
  }
}

export default function SafetyOperatorsPage() {
  const { push } = useToast();
  const [operators, setOperators] = useState<SafetyOperator[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSafetyOperators();
      setOperators(res.operators);
      setIsDemo(res.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load operators", "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggleAvailability = async (op: SafetyOperator) => {
    setTogglingId(op.id);
    try {
      const updated = await updateSafetyOperator(op.id, { isAvailable: !op.isAvailable });
      setOperators((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      push(
        updated.isAvailable ? `${updated.displayName} is available` : `${updated.displayName} is offline`,
        "success",
      );
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setTogglingId(null);
    }
  };

  const columns: Column<SafetyOperator>[] = [
    {
      key: "name",
      header: "Operator",
      render: (o) => <span className="font-semibold text-ink">{o.displayName}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      render: (o) => <span className="font-mono text-xs">{formatPhone(o.phone)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (o) => (
        <Badge tone={operatorStatusTone(o.operatorStatus)}>
          {o.operatorStatus.replaceAll("_", " ")}
        </Badge>
      ),
    },
    {
      key: "available",
      header: "Availability",
      render: (o) => (
        <Badge tone={o.isAvailable ? "success" : "neutral"}>
          {o.isAvailable ? "Available for queue" : "Unavailable"}
        </Badge>
      ),
    },
    {
      key: "session",
      header: "Active session",
      render: (o) =>
        o.activeSessionId ? (
          <Link
            href={`/safety/live-assistance/${o.activeSessionId}`}
            className="font-mono text-xs font-semibold text-flyt-purple hover:underline"
          >
            {o.activeSessionId.slice(0, 8)}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      key: "actions",
      header: "",
      render: (o) => (
        <Button
          size="sm"
          variant={o.isAvailable ? "outline" : "primary"}
          loading={togglingId === o.id}
          onClick={() => void toggleAvailability(o)}
        >
          {o.isAvailable ? "Set offline" : "Set available"}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operator Management"
        description="Safety operators who accept live assistance requests."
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
          DEMO DATA — operator roster is a local fixture; toggles do not hit the backend.
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Operators"
          description={loading ? "Loading…" : `${operators.length} operator(s)`}
        />
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            rows={operators}
            emptyTitle="No operators"
            emptyDescription="Create operators via POST /admin/safety-operators (linked to admin users)."
          />
        </CardBody>
      </Card>
    </div>
  );
}
