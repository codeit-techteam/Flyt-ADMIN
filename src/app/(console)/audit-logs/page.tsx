"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { getDataMode, listAuditLogs } from "@/services/data";
import type { AuditLog } from "@/types";
import { useEffect, useState } from "react";

export default function AuditLogsPage() {
  const [rows, setRows] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const isLive = getDataMode() === "live";

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    listAuditLogs({ action: action.trim() || undefined })
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load audit logs");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [action]);

  const columns: Column<AuditLog>[] = [
    { key: "id", header: "ID", render: (l) => <span className="font-mono text-xs">{l.id.slice(0, 8)}</span> },
    { key: "actor", header: "Actor", render: (l) => l.actorName },
    { key: "action", header: "Action", render: (l) => <span className="font-medium">{l.action}</span> },
    {
      key: "entity",
      header: "Entity",
      render: (l) => (
        <span>
          {l.entity}{" "}
          <span className="font-mono text-xs text-muted">{l.entityId ? l.entityId.slice(0, 8) : ""}</span>
        </span>
      ),
    },
    {
      key: "at",
      header: "When",
      render: (l) => formatDateTime(l.createdAt),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit Logs"
        description={
          isLive
            ? "Immutable trail of sensitive admin actions from FLYT Backend."
            : "Demo audit trail — enable live mode to load backend AuditLog records."
        }
      />
      <Card>
        <CardBody>
          <Input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="Filter by action (e.g. PILOT_APPROVED, CUSTOMER_SUSPENDED)"
            className="max-w-lg"
          />
        </CardBody>
      </Card>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No audit entries"
          description="Sensitive admin actions will appear here once performed."
        />
      ) : (
        <Card>
          <DataTable columns={columns} rows={rows} />
        </Card>
      )}
    </div>
  );
}
