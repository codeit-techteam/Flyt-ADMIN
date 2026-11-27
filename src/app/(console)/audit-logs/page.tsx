"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { getDataMode } from "@/services/data";
import { apiRequest } from "@/lib/api-client";
import { env } from "@/config/env";
import type { AuditLog } from "@/types";
import { useCallback, useEffect, useState } from "react";

type AuditListResponse = {
  items: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    actor: { id: string; email: string | null; name: string | null } | null;
    ipAddress: string | null;
    userAgent: string | null;
    outcome: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
  total: number;
  page: number;
  limit: number;
};

function mapRow(row: AuditListResponse["items"][number]): AuditLog {
  return {
    id: row.id,
    actorName: row.actor?.name || row.actor?.email || "System",
    actorId: row.actor?.id ?? null,
    actorEmail: row.actor?.email ?? null,
    action: row.action,
    entity: row.entityType,
    entityId: row.entityId ?? "",
    outcome: row.outcome,
    ipAddress: row.ipAddress,
    metadata: row.metadata,
    createdAt: row.createdAt,
  };
}

export default function AuditLogsPage() {
  const isLive = getDataMode() === "live" && !env.demoMode;
  const [rows, setRows] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [outcome, setOutcome] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<AuditLog | null>(null);

  const load = useCallback(async () => {
    if (!isLive) {
      setLoading(false);
      setError("Audit logs require a live backend connection.");
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (q.trim()) params.set("q", q.trim());
      if (action.trim()) params.set("action", action.trim());
      if (entityType.trim()) params.set("entityType", entityType.trim());
      if (outcome) params.set("outcome", outcome);
      if (from) params.set("from", new Date(from).toISOString());
      if (to) params.set("to", new Date(to).toISOString());
      const live = await apiRequest<AuditListResponse>(`/admin/audit-logs?${params}`);
      setRows((live.items ?? []).map(mapRow));
      setTotal(live.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [isLive, page, q, action, entityType, outcome, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: Column<AuditLog>[] = [
    {
      key: "id",
      header: "Event",
      render: (l) => <span className="font-mono text-xs">{l.id.slice(0, 8)}</span>,
    },
    { key: "actor", header: "Admin", render: (l) => l.actorName },
    { key: "action", header: "Action", render: (l) => <span className="font-medium">{l.action}</span> },
    {
      key: "entity",
      header: "Target",
      render: (l) => (
        <span>
          {l.entity}{" "}
          <span className="font-mono text-xs text-muted">
            {l.entityId ? l.entityId.slice(0, 8) : ""}
          </span>
        </span>
      ),
    },
    {
      key: "outcome",
      header: "Outcome",
      render: (l) => (
        <Badge tone={l.outcome === "success" ? "success" : l.outcome === "denied" ? "warning" : "danger"}>
          {l.outcome ?? "—"}
        </Badge>
      ),
    },
    { key: "at", header: "When", render: (l) => formatDateTime(l.createdAt) },
    {
      key: "actions",
      header: "",
      render: (l) => (
        <Button size="sm" variant="ghost" onClick={() => setSelected(l)}>
          Details
        </Button>
      ),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit Logs"
        description="Immutable trail of sensitive admin actions from FLYT Backend. Entries cannot be edited or deleted."
      />
      <Card>
        <CardBody className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Input label="Search" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Admin, action, target…" />
          <Input label="Action" value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }} placeholder="ADMIN_INVITED" />
          <Input label="Module / entity" value={entityType} onChange={(e) => { setPage(1); setEntityType(e.target.value); }} placeholder="admin" />
          <Select label="Outcome" value={outcome} onChange={(e) => { setPage(1); setOutcome(e.target.value); }}>
            <option value="">All</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
            <option value="denied">Denied</option>
          </Select>
          <Input label="From" type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} />
          <Input label="To" type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} />
        </CardBody>
      </Card>
      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          <span>{error}</span>
          <Button size="sm" variant="ghost" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}
      {loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState title="No audit entries" description="Sensitive admin actions will appear here once performed." />
      ) : (
        <Card>
          <DataTable columns={columns} rows={rows} />
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-muted">
              {total} total · page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="ghost" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="Audit event">
        {selected ? (
          <div className="space-y-2 text-sm">
            <Row label="Event ID" value={selected.id} mono />
            <Row label="Timestamp" value={formatDateTime(selected.createdAt)} />
            <Row label="Admin" value={`${selected.actorName}${selected.actorEmail ? ` (${selected.actorEmail})` : ""}`} />
            <Row label="Admin ID" value={selected.actorId ?? "—"} mono />
            <Row label="Action" value={selected.action} />
            <Row label="Target" value={`${selected.entity} ${selected.entityId || ""}`.trim()} />
            <Row label="Outcome" value={selected.outcome ?? "—"} />
            <Row label="IP" value={selected.ipAddress ?? "—"} />
            <div>
              <p className="text-xs text-muted">Metadata</p>
              <pre className="mt-1 max-h-56 overflow-auto rounded-lg bg-ground p-3 text-xs">
                {JSON.stringify(selected.metadata ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className={mono ? "font-mono text-xs text-ink" : "font-medium text-ink"}>{value}</p>
    </div>
  );
}
