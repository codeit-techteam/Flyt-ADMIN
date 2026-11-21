"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import { asNumber, listSosResponders, personName } from "@/services/sos";
import type { SosResponder } from "@/types";
import { ArrowLeft, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function availabilityTone(availability: string): BadgeTone {
  const a = availability.toUpperCase();
  if (a === "ONLINE" || a === "AVAILABLE") return "success";
  if (a === "BUSY") return "warning";
  return "neutral";
}

export default function SosRespondersPage() {
  const { push } = useToast();
  const [responders, setResponders] = useState<SosResponder[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSosResponders();
      setResponders(res.responders);
      setIsDemo(res.isDemo);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load responders", "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const columns: Column<SosResponder>[] = [
    {
      key: "name",
      header: "Pilot",
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{personName(r.pilot)}</p>
          <p className="font-mono text-[11px] text-muted">{r.pilotId.slice(0, 8)}</p>
        </div>
      ),
    },
    {
      key: "availability",
      header: "Availability",
      render: (r) => (
        <Badge tone={availabilityTone(r.pilot.availability)}>{r.pilot.availability}</Badge>
      ),
    },
    {
      key: "status",
      header: "Pilot status",
      render: (r) => <span className="text-xs text-muted">{r.pilot.status}</span>,
    },
    {
      key: "responses",
      header: "Responses",
      render: (r) => (
        <span className="tabular-nums text-sm">
          {r.verifiedCompletions}/{r.totalResponses}
        </span>
      ),
    },
    {
      key: "score",
      header: "Reliability",
      render: (r) => (
        <span className="tabular-nums text-sm font-medium">
          {asNumber(r.reliabilityScore)?.toFixed(0) ?? "—"}
        </span>
      ),
    },
    {
      key: "optedIn",
      header: "Opted in",
      render: (r) =>
        r.optedInAt ? (
          <span className="text-xs text-muted">{formatRelative(r.optedInAt)}</span>
        ) : (
          "—"
        ),
    },
    {
      key: "location",
      header: "Location",
      render: (r) => {
        const lat = asNumber(r.pilot.location?.latitude ?? null);
        const lng = asNumber(r.pilot.location?.longitude ?? null);
        if (lat == null || lng == null) {
          return <span className="text-xs text-muted">No fix</span>;
        }
        return (
          <span className="font-mono text-[11px] text-muted">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Responders"
        description="Pilots opted into the SOS responder programme. Assign from an incident workspace."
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
          <span className="font-semibold">DEMO DATA</span> — responder roster is simulated.
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Opted-in responders"
          description={loading ? "Loading…" : `${responders.length} responder(s)`}
        />
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            rows={responders}
            emptyTitle="No responders opted in"
            emptyDescription="Pilots who opt into SOS responder mode will appear here."
          />
        </CardBody>
      </Card>
    </div>
  );
}
