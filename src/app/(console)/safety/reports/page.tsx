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
  listSafetyIncidentReports,
  updateSafetyIncidentReportStatus,
  type SafetyIncidentReportRow,
} from "@/services/sos";
import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function statusTone(status: string): BadgeTone {
  switch (status.toLowerCase()) {
    case "resolved":
    case "closed":
      return "success";
    case "rejected":
      return "danger";
    case "under_review":
    case "needs_info":
      return "warning";
    default:
      return "neutral";
  }
}

export default function SafetyIncidentReportsPage() {
  const { push } = useToast();
  const [items, setItems] = useState<SafetyIncidentReportRow[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSafetyIncidentReports({
        status: filter || undefined,
      });
      setItems(res.items);
      setIsDemo(res.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load safety reports", "error");
    } finally {
      setLoading(false);
    }
  }, [filter, push]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const onStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      await updateSafetyIncidentReportStatus(id, status);
      push(`Report marked ${status.toLowerCase().replaceAll("_", " ")}`, "success");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const columns: Column<SafetyIncidentReportRow>[] = [
    {
      key: "reference",
      header: "Report",
      render: (r) => (
        <div>
          <div className="font-medium">{r.referenceId ?? r.reportNumber ?? r.id.slice(0, 8)}</div>
          <div className="text-xs text-muted">{r.category.replaceAll("_", " ")}</div>
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      render: (r) => <span className="line-clamp-2 max-w-md text-sm">{r.description}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
    },
    {
      key: "created",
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
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={busyId === r.id || r.status.toLowerCase() === "under_review"}
            onClick={() => void onStatus(r.id, "UNDER_REVIEW")}
          >
            Review
          </Button>
          <Button
            size="sm"
            disabled={busyId === r.id || r.status.toLowerCase() === "resolved"}
            onClick={() => void onStatus(r.id, "RESOLVED")}
          >
            Resolve
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Safety incident reports"
        description="Non-SOS reports filed from Customer and Pilot apps. Backend is the source of truth."
        actions={
          <div className="flex gap-2">
            <Link href="/safety">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                SOS queue
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {isDemo ? (
        <Card>
          <CardBody className="text-sm text-amber-800">
            Showing demo report fixtures. Connect a live admin JWT and disable demo mode to review
            real intake.
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Report queue"
          description="Filed after the user reviews details. Duplicate taps reuse the same idempotency key."
          action={
            <Select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under review</option>
              <option value="NEEDS_INFO">Needs info</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
              <option value="REJECTED">Rejected</option>
            </Select>
          }
        />
        <CardBody>
          <DataTable
            columns={columns}
            rows={items}
            emptyTitle="No safety reports"
            emptyDescription="Reports appear here after Customer or Pilot apps submit them to the backend."
          />
        </CardBody>
      </Card>
    </div>
  );
}
