"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { rideModeLabel } from "@/config/ride-modes";
import {
  ADMIN_SOCKET_EVENTS,
  connectAdminSocket,
  subscribeAdminEvents,
} from "@/lib/admin-socket";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInr } from "@/lib/format";
import { rideStatusLabel, rideTone } from "@/lib/status";
import { listScheduledRides } from "@/services/data";
import type { Ride } from "@/types";
import { MapPinned, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function pilotCell(ride: Ride) {
  if (ride.pilotName) {
    return <span className="text-sm font-medium text-ink">{ride.pilotName}</span>;
  }
  if (ride.status === "searching" || ride.status === "requested" || ride.status === "scheduled") {
    return <span className="text-sm font-medium text-flyt-purple">Dispatching…</span>;
  }
  return <span className="text-sm font-medium text-warning">Unassigned</span>;
}

type Attention =
  | "all"
  | "upcoming"
  | "today"
  | "unassigned"
  | "late"
  | "dispatching"
  | "failed"
  | "cancelled";

const ATTENTION_TABS: Array<{ id: Attention; label: string }> = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "today", label: "Today" },
  { id: "unassigned", label: "Unassigned" },
  { id: "late", label: "Late" },
  { id: "dispatching", label: "Dispatching" },
  { id: "failed", label: "Failed" },
  { id: "cancelled", label: "Cancelled" },
];

const EMPTY_COUNTS = {
  all: 0,
  upcoming: 0,
  today: 0,
  unassigned: 0,
  late: 0,
  dispatching: 0,
  failed: 0,
  cancelled: 0,
};

export default function ScheduledRidesPage() {
  const [attention, setAttention] = useState<Attention>("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rides, setRides] = useState<Ride[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState(EMPTY_COUNTS);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listScheduledRides({ attention, q: q.trim() || undefined });
      setRides(data.rides);
      setTotal(data.total);
      setCounts({ ...EMPTY_COUNTS, ...data.attentionCounts });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scheduled rides");
    } finally {
      setLoading(false);
    }
  }, [attention, q]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    connectAdminSocket();
    const refresh = () => {
      void load();
    };
    const unsub = subscribeAdminEvents(
      [ADMIN_SOCKET_EVENTS.rideUpdate, ADMIN_SOCKET_EVENTS.dispatchUpdate],
      refresh,
    );
    return unsub;
  }, [load]);

  const columns: Column<Ride>[] = [
    {
      key: "id",
      header: "Ride",
      render: (r) => (
        <Link
          href={`/rides/${r.id}`}
          className="font-mono text-xs font-semibold text-flyt-purple hover:underline"
        >
          {r.rideNumber ?? r.id}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", render: (r) => r.customerName },
    {
      key: "pickup",
      header: "Pickup",
      render: (r) => <span className="line-clamp-2 max-w-[180px] text-sm">{r.pickup}</span>,
    },
    {
      key: "drop",
      header: "Destination",
      render: (r) => <span className="line-clamp-2 max-w-[180px] text-sm">{r.destination}</span>,
    },
    {
      key: "when",
      header: "Scheduled pickup",
      render: (r) =>
        r.scheduledPickupAt ? (
          <span className="text-sm tabular-nums">{formatDateTime(r.scheduledPickupAt)}</span>
        ) : (
          "—"
        ),
    },
    {
      key: "mode",
      header: "Mode",
      render: (r) => rideModeLabel(r.mode),
    },
    {
      key: "pilot",
      header: "Pilot",
      render: (r) => pilotCell(r),
    },
    {
      key: "fare",
      header: "Fare",
      render: (r) => <span className="tabular-nums">{formatInr(r.fareInr)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <div className="flex flex-col gap-0.5">
          <Badge tone={rideTone(r.status)}>{rideStatusLabel[r.status]}</Badge>
          {r.backendStatus ? (
            <span className="font-mono text-[10px] uppercase text-muted">{r.backendStatus}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "map",
      header: "",
      render: (r) => (
        <Link
          href={`/rides/${r.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-flyt-purple hover:underline"
          title="Open ride map tracking"
        >
          <MapPinned className="h-3.5 w-3.5" />
          Track
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scheduled Rides"
        description="All scheduled bookings plus dispatch attention queues. Open a ride to view live Pilot / customer map tracking."
        actions={
          <Button size="sm" variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {ATTENTION_TABS.map((tab) => {
          const count = counts[tab.id] ?? 0;
          const active = attention === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAttention(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                active
                  ? "border-flyt-purple bg-flyt-purple text-white"
                  : "border-border bg-surface text-ink hover:border-flyt-purple/40",
                tab.id === "late" && count > 0 && !active && "border-danger/40 text-danger",
                tab.id === "failed" && count > 0 && !active && "border-warning/40 text-warning",
              )}
            >
              {tab.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  active ? "bg-white/20" : "bg-ground",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <Card>
        <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ride #, customer, phone, address…"
            className="max-w-md"
          />
          <p className="text-xs text-muted">
            Showing {rides.length} of {total} · policy in{" "}
            <Link href="/settings" className="font-semibold text-flyt-purple hover:underline">
              Settings
            </Link>
          </p>
        </CardBody>
      </Card>

      {error ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-danger">{error}</p>
            <Button size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {loading ? (
        <Skeleton className="h-72 w-full rounded-2xl" />
      ) : rides.length === 0 ? (
        <EmptyState
          title="No scheduled rides in this queue"
          description="Try All, Failed, or Cancelled — Upcoming only shows future pickups that are still active."
          actionLabel="Show all scheduled"
          onAction={() => {
            setAttention("all");
            setQ("");
          }}
        />
      ) : (
        <Card>
          <DataTable columns={columns} rows={rides} />
        </Card>
      )}
    </div>
  );
}
