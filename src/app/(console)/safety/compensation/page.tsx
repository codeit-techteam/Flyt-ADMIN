"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  approveSosCompensation,
  asNumber,
  listSosCompensation,
  personName,
  rejectSosCompensation,
} from "@/services/sos";
import type { SosCompensation, SosCompensationApprovalStatus } from "@/types";
import { ArrowLeft, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function approvalTone(status: SosCompensationApprovalStatus): BadgeTone {
  switch (status) {
    case "APPROVED":
      return "success";
    case "REJECTED":
      return "danger";
    case "PENDING_APPROVAL":
      return "warning";
    default:
      return "neutral";
  }
}

export default function SosCompensationPage() {
  const { push } = useToast();
  const [items, setItems] = useState<SosCompensation[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"" | SosCompensationApprovalStatus>("PENDING_APPROVAL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSosCompensation({
        approvalStatus: filter || undefined,
      });
      setItems(res.items);
      setIsDemo(res.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load compensation", "error");
    } finally {
      setLoading(false);
    }
  }, [filter, push]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const onApprove = async (id: string) => {
    setBusyId(id);
    try {
      await approveSosCompensation(id);
      push("Compensation approved", "success");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Approve failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const onReject = async (id: string) => {
    setBusyId(id);
    try {
      await rejectSosCompensation(id, rejectReasons[id]?.trim() || undefined);
      push("Compensation rejected", "info");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Reject failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const columns: Column<SosCompensation>[] = [
    {
      key: "incident",
      header: "Incident",
      render: (c) => (
        <Link
          href={`/safety/${c.incidentId}`}
          className="font-mono text-xs font-semibold text-danger hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {c.incident?.incidentNumber ?? c.incidentId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "pilot",
      header: "Responder",
      render: (c) => personName(c.pilot),
    },
    {
      key: "amount",
      header: "Total",
      render: (c) => (
        <span className="tabular-nums font-semibold">
          ₹{asNumber(c.totalReward)?.toFixed(0) ?? "—"}
        </span>
      ),
    },
    {
      key: "breakdown",
      header: "Breakdown",
      render: (c) => (
        <span className="text-xs text-muted tabular-nums">
          base ₹{asNumber(c.baseReward)?.toFixed(0) ?? "—"}
          {(asNumber(c.additionalReward) ?? 0) > 0
            ? ` + ₹${asNumber(c.additionalReward)!.toFixed(0)}`
            : ""}
        </span>
      ),
    },
    {
      key: "approval",
      header: "Approval",
      render: (c) => (
        <Badge tone={approvalTone(c.approvalStatus)}>{c.approvalStatus.replaceAll("_", " ")}</Badge>
      ),
    },
    {
      key: "payout",
      header: "Payout",
      render: (c) => (
        <span className="text-xs text-muted">{c.payoutStatus.replaceAll("_", " ")}</span>
      ),
    },
    {
      key: "created",
      header: "Created",
      render: (c) => (
        <span className="text-xs text-muted" title={formatDateTime(c.createdAt)}>
          {formatRelative(c.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (c) => {
        if (c.approvalStatus !== "PENDING_APPROVAL" && c.approvalStatus !== "ESTIMATED") {
          return <span className="text-xs text-muted">—</span>;
        }
        return (
          <div className="flex min-w-[220px] flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busyId === c.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void onApprove(c.id);
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === c.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void onReject(c.id);
                }}
              >
                Reject
              </Button>
            </div>
            <Input
              aria-label="Reject reason"
              placeholder="Reject reason (optional)"
              value={rejectReasons[c.id] ?? ""}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                setRejectReasons((prev) => ({ ...prev, [c.id]: e.target.value }))
              }
            />
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Compensation"
        description="Review and approve responder compensation after assistance is verified."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Link href="/safety">
              <Button variant="secondary" size="sm">
                <ShieldAlert className="h-4 w-4" />
                SOS queue
              </Button>
            </Link>
            <Link href="/safety">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">DEMO DATA</span> — approvals update local demo state only.
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Compensation queue"
          description={loading ? "Loading…" : `${items.length} record(s)`}
          action={
            <div className="w-52">
              <Select
                aria-label="Filter by approval status"
                value={filter}
                onChange={(e) =>
                  setFilter(e.target.value as "" | SosCompensationApprovalStatus)
                }
              >
                <option value="">All</option>
                <option value="PENDING_APPROVAL">Pending approval</option>
                <option value="ESTIMATED">Estimated</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            rows={items}
            emptyTitle="No compensation records"
            emptyDescription="Verified assistance creates estimates for approval here."
          />
        </CardBody>
      </Card>
    </div>
  );
}
