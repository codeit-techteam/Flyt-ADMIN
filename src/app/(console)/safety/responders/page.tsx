"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { ResponderDetailDrawer } from "@/components/safety/responder-detail-drawer";
import { ResponderStatusBadge } from "@/components/safety/responder-status-badge";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  ADMIN_SOCKET_EVENTS,
  getAdminSocketStatus,
  onAdminSocketStatus,
  subscribeAdminEvents,
  type AdminSocketStatus,
} from "@/lib/admin-socket";
import { formatRelative } from "@/lib/format";
import {
  asNumber,
  getSosResponderMetrics,
  listSosResponders,
  personName,
  setSosResponderParticipation,
} from "@/services/sos";
import type {
  SosResponder,
  SosResponderMetrics,
  SosResponderOpsStatus,
} from "@/types";
import {
  ArrowLeft,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  UserCheck,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const PAGE_SIZE = 25;

type StatusFilter = SosResponderOpsStatus | "ALL";

const emptyMetrics: SosResponderMetrics = {
  totalOptedIn: 0,
  availableNow: 0,
  responding: 0,
  busy: 0,
  offline: 0,
  staleLocation: 0,
  ineligible: 0,
  paused: 0,
  staleLocationThresholdSeconds: 90,
  generatedAt: new Date().toISOString(),
};

function reliabilityLabel(r: SosResponder): string {
  if (!r.totalResponses) return "No history";
  const score = asNumber(r.reliabilityScore);
  return score != null ? score.toFixed(0) : "—";
}

export default function SosRespondersPage() {
  const { push } = useToast();
  const [responders, setResponders] = useState<SosResponder[]>([]);
  const [total, setTotal] = useState(0);
  const [metrics, setMetrics] = useState<SosResponderMetrics>(emptyMetrics);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>("disconnected");
  const [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [accountStatus, setAccountStatus] = useState("");
  const [sort, setSort] = useState<
    "recently_active" | "gps_freshness" | "availability" | "response_count" | "response_rate"
  >("recently_active");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [disableTarget, setDisableTarget] = useState<SosResponder | null>(null);
  const [disableReason, setDisableReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, metricsRes] = await Promise.all([
        listSosResponders({
          paged: true,
          status: statusFilter,
          city: cityFilter || undefined,
          accountStatus: accountStatus || undefined,
          q: search.trim() || undefined,
          sort,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        }),
        getSosResponderMetrics(),
      ]);
      setResponders(listRes.responders);
      setTotal(listRes.total);
      setIsDemo(listRes.isDemo);
      setMetrics(metricsRes);
      setLastUpdated(new Date());
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load responders";
      setError(message);
      push(message, "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, cityFilter, accountStatus, sort, push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(0);
      setSearch(searchInput);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setSocketStatus(getAdminSocketStatus());
    const unsubStatus = onAdminSocketStatus(setSocketStatus);
    const unsubEvents = subscribeAdminEvents(
      [
        ADMIN_SOCKET_EVENTS.sosResponder,
        ADMIN_SOCKET_EVENTS.sosUpdate,
        ADMIN_SOCKET_EVENTS.sosAlert,
        ADMIN_SOCKET_EVENTS.pilotLocation,
      ],
      () => {
        void refresh();
      },
    );
    const pollMs = socketStatus === "connected" ? 45_000 : 12_000;
    const timer = setInterval(() => void refresh(), pollMs);
    return () => {
      unsubStatus();
      unsubEvents();
      clearInterval(timer);
    };
  }, [refresh, socketStatus]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const r of responders) if (r.pilot.city) set.add(r.pilot.city);
    return Array.from(set).sort();
  }, [responders]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const staleWarn =
    lastUpdated && Date.now() - lastUpdated.getTime() > 60_000 && socketStatus !== "connected";

  const applyKpiFilter = (filter: StatusFilter) => {
    setPage(0);
    setStatusFilter(filter);
  };

  const runDisable = async () => {
    if (!disableTarget || !disableReason.trim()) {
      push("A reason is required to disable participation", "error");
      return;
    }
    setActionBusy(true);
    try {
      await setSosResponderParticipation(disableTarget.pilotId, "disable", disableReason.trim());
      push("Responder participation disabled", "success");
      setDisableTarget(null);
      setDisableReason("");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Disable failed", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const runEnable = async (responder: SosResponder) => {
    setActionBusy(true);
    try {
      await setSosResponderParticipation(responder.pilotId, "enable");
      push("Responder participation reactivated", "success");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Reactivate failed", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const columns: Column<SosResponder>[] = [
    {
      key: "pilot",
      header: "Pilot",
      render: (r) => (
        <button
          type="button"
          className="text-left"
          onClick={() => setDetailId(r.pilotId)}
        >
          <p className="font-medium text-ink">{personName(r.pilot)}</p>
          <p className="font-mono text-[11px] text-muted">{r.pilotId.slice(0, 8)}</p>
        </button>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (r) => (
        <span className="font-mono text-xs text-muted">{r.pilot.phoneMasked ?? "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <ResponderStatusBadge status={r.opsStatus ?? r.pilot.availability} />,
    },
    {
      key: "online",
      header: "Online",
      render: (r) => (
        <Badge tone={r.online ?? r.pilot.availability === "ONLINE" ? "success" : "neutral"}>
          {r.online ?? r.pilot.availability === "ONLINE" ? "Online" : "Offline"}
        </Badge>
      ),
    },
    {
      key: "location",
      header: "Location",
      render: (r) => (
        <span className="text-xs text-muted">
          {r.pilot.location?.label ?? r.pilot.city ?? "No fix"}
        </span>
      ),
    },
    {
      key: "gps",
      header: "GPS updated",
      render: (r) =>
        r.pilot.location?.updatedAt ? (
          <span className="text-xs text-muted">{formatRelative(r.pilot.location.updatedAt)}</span>
        ) : (
          <span className="text-xs text-muted">—</span>
        ),
    },
    {
      key: "ride",
      header: "Active ride",
      render: (r) => (
        <span className="text-xs text-muted">{r.activeRide?.status ?? "—"}</span>
      ),
    },
    {
      key: "sos",
      header: "SOS response",
      render: (r) =>
        r.sosResponse ? (
          <Link
            href={`/safety/${r.sosResponse.incidentId}`}
            className="text-xs font-medium text-flyt-purple hover:underline"
          >
            {r.sosResponse.incidentNumber}
          </Link>
        ) : (
          <span className="text-xs text-muted">—</span>
        ),
    },
    {
      key: "reliability",
      header: "Reliability",
      render: (r) => (
        <span className="tabular-nums text-sm">
          {reliabilityLabel(r)}
          {r.totalResponses > 0 ? (
            <span className="ml-1 text-[11px] text-muted">
              ({r.verifiedCompletions}/{r.totalResponses})
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (r) =>
        r.optedInAt ? (
          <span className="text-xs text-muted">{formatRelative(r.optedInAt)}</span>
        ) : (
          "—"
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" onClick={() => setDetailId(r.pilotId)}>
            Details
          </Button>
          {r.adminDisabled ? (
            <Button
              size="sm"
              variant="outline"
              disabled={actionBusy}
              onClick={() => void runEnable(r)}
            >
              Enable
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={actionBusy}
              onClick={() => {
                setDisableTarget(r);
                setDisableReason("");
              }}
            >
              Disable
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="SOS Responders"
        description="Pilots who have opted into the emergency responder network. Monitor availability and responder readiness."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted">
              {socketStatus === "connected" ? (
                <Wifi className="h-3.5 w-3.5 text-success" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {socketStatus}
            </span>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link href="/safety">
              <Button variant="secondary" size="sm">
                <ShieldAlert className="h-4 w-4" />
                SOS Queue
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
          <span className="font-semibold">DEMO DATA</span> — responder roster is simulated until a
          live admin session is connected.
        </div>
      ) : null}

      {staleWarn ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Data may be stale
          {lastUpdated ? ` · last successful refresh ${formatRelative(lastUpdated.toISOString())}` : ""}.
          Retry or wait for realtime reconnect.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label="Total opted-in"
          value={String(metrics.totalOptedIn)}
          icon={Users}
          onClick={() => applyKpiFilter("ALL")}
          tone="default"
        />
        <KpiCard
          label="Available now"
          value={String(metrics.availableNow)}
          icon={UserCheck}
          onClick={() => applyKpiFilter("AVAILABLE")}
          tone="success"
        />
        <KpiCard
          label="Responding"
          value={String(metrics.responding)}
          icon={Radio}
          onClick={() => applyKpiFilter("RESPONDING")}
          tone="info"
        />
        <KpiCard
          label="Busy"
          value={String(metrics.busy)}
          icon={UserMinus}
          onClick={() => applyKpiFilter("BUSY")}
          tone="warning"
        />
        <KpiCard
          label="Offline"
          value={String(metrics.offline)}
          icon={WifiOff}
          onClick={() => applyKpiFilter("OFFLINE")}
          tone="default"
        />
        <KpiCard
          label="Stale location"
          value={String(metrics.staleLocation)}
          icon={MapPin}
          hint={`>${metrics.staleLocationThresholdSeconds}s`}
          onClick={() => applyKpiFilter("LOCATION_STALE")}
          tone="warning"
        />
      </div>

      {metrics.ineligible > 0 || metrics.paused > 0 ? (
        <div className="flex flex-wrap gap-2">
          {metrics.ineligible > 0 ? (
            <Button
              size="sm"
              variant={statusFilter === "INELIGIBLE" ? "secondary" : "outline"}
              onClick={() => applyKpiFilter("INELIGIBLE")}
            >
              <ShieldOff className="h-3.5 w-3.5" />
              Ineligible ({metrics.ineligible})
            </Button>
          ) : null}
          {metrics.paused > 0 ? (
            <Button
              size="sm"
              variant={statusFilter === "PAUSED" ? "secondary" : "outline"}
              onClick={() => applyKpiFilter("PAUSED")}
            >
              Paused ({metrics.paused})
            </Button>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Responder roster"
          description={
            loading
              ? "Loading…"
              : `${total} responder(s)${statusFilter !== "ALL" ? ` · filter ${statusFilter}` : ""}`
          }
        />
        <CardBody className="space-y-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-end">
            <div className="min-w-[200px] flex-1">
              <Input
                label="Search"
                placeholder="Name, Pilot ID, mobile…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setPage(0);
                  setStatusFilter(e.target.value as StatusFilter);
                }}
              >
                <option value="ALL">All responders</option>
                <option value="AVAILABLE">Available now</option>
                <option value="RESPONDING">Responding</option>
                <option value="BUSY">Busy</option>
                <option value="OFFLINE">Offline</option>
                <option value="LOCATION_STALE">Stale GPS</option>
                <option value="INELIGIBLE">Ineligible</option>
                <option value="PAUSED">Paused</option>
              </Select>
            </div>
            <div className="w-full sm:w-40">
              <Select
                label="City"
                value={cityFilter}
                onChange={(e) => {
                  setPage(0);
                  setCityFilter(e.target.value);
                }}
              >
                <option value="">All cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-full sm:w-44">
              <Select
                label="Account"
                value={accountStatus}
                onChange={(e) => {
                  setPage(0);
                  setAccountStatus(e.target.value);
                }}
              >
                <option value="">Any account status</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="INACTIVE">Inactive</option>
                <option value="PENDING_VERIFICATION">Pending verification</option>
              </Select>
            </div>
            <div className="w-full sm:w-48">
              <Select
                label="Sort"
                value={sort}
                onChange={(e) => {
                  setPage(0);
                  setSort(e.target.value as typeof sort);
                }}
              >
                <option value="recently_active">Most recently active</option>
                <option value="gps_freshness">GPS freshness</option>
                <option value="availability">Availability</option>
                <option value="response_count">Response count</option>
                <option value="response_rate">Response rate</option>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setStatusFilter("ALL");
                setCityFilter("");
                setAccountStatus("");
                setSort("recently_active");
                setPage(0);
              }}
            >
              Reset filters
            </Button>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-danger-soft/40 px-4 py-3 text-sm text-danger">
              {error}{" "}
              <button type="button" className="font-semibold underline" onClick={() => void refresh()}>
                Retry
              </button>
            </div>
          ) : null}

          {loading && responders.length === 0 ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/20" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <DataTable
                columns={columns}
                rows={responders}
                emptyTitle={
                  metrics.totalOptedIn === 0 && statusFilter === "ALL" && !search
                    ? "No SOS responders yet"
                    : "No responders match these filters"
                }
                emptyDescription={
                  metrics.totalOptedIn === 0 && statusFilter === "ALL" && !search
                    ? "Pilots who voluntarily join the SOS responder programme will appear here."
                    : "Try clearing filters or searching a different Pilot."
                }
              />
            </div>
          )}

          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between gap-2 pt-1 text-sm">
              <p className="text-muted">
                Page {page + 1} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <ResponderDetailDrawer
        pilotId={detailId}
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        busy={actionBusy}
        onDisable={(r) => {
          setDisableTarget(r);
          setDisableReason("");
        }}
        onEnable={(r) => void runEnable(r)}
      />

      <Dialog
        open={Boolean(disableTarget)}
        title="Disable SOS responder participation"
        description="This keeps the opt-in record and audit history. The Pilot will not receive new SOS offers until reactivated."
        onClose={() => {
          if (!actionBusy) setDisableTarget(null);
        }}
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {disableTarget ? personName(disableTarget.pilot) : ""}
          </p>
          <Input
            label="Reason (required)"
            value={disableReason}
            onChange={(e) => setDisableReason(e.target.value)}
            placeholder="e.g. Safety review pending"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={actionBusy}
              onClick={() => setDisableTarget(null)}
            >
              Cancel
            </Button>
            <Button disabled={actionBusy || !disableReason.trim()} onClick={() => void runDisable()}>
              Confirm disable
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
