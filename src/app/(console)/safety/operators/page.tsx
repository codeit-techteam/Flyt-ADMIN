"use client";

import { OperatorDetailDrawer } from "@/components/safety/operator-detail-drawer";
import { OperatorStatusBadge } from "@/components/safety/operator-status-badge";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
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
import { formatPhone, formatRelative } from "@/lib/format";
import {
  assignSafetyOperatorShift,
  createSafetyOperator,
  getSafetyOperatorWorkforceStats,
  listSafetyOperators,
  reactivateSafetyOperator,
  setSafetyOperatorStatus,
  suspendSafetyOperator,
  updateSafetyOperator,
} from "@/services/safety-assistance";
import type {
  SafetyOperator,
  SafetyOperatorShift,
  SafetyOperatorStatus,
  SafetyOperatorWorkforceStats,
} from "@/types";
import {
  Activity,
  Coffee,
  Headphones,
  PauseCircle,
  RefreshCw,
  ShieldOff,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type StatusFilter = SafetyOperatorStatus | "ALL" | "ACTIVE_SESSION";

const PAGE_SIZE = 25;

const emptyStats: SafetyOperatorWorkforceStats = {
  totalOperators: 0,
  activeOperators: 0,
  availableOperators: 0,
  busyOperators: 0,
  offlineOperators: 0,
  onBreakOperators: 0,
  trainingOperators: 0,
  suspendedOperators: 0,
  inactiveOperators: 0,
  activeAssistanceSessions: 0,
  completedSessionsToday: 0,
  missedAssistanceRequests: 0,
  avgResponseSeconds: null,
  capacityUtilization: 0,
  byCity: [],
  byShift: [],
};

export default function SafetyOperatorsPage() {
  const { push } = useToast();
  const [operators, setOperators] = useState<SafetyOperator[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<SafetyOperatorWorkforceStats>(emptyStats);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>("disconnected");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState<SafetyOperatorShift | "">("");
  const [actionId, setActionId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<SafetyOperator | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [shiftTarget, setShiftTarget] = useState<SafetyOperator | null>(null);
  const [shiftValue, setShiftValue] = useState<SafetyOperatorShift>("FLEXIBLE");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [form, setForm] = useState({
    userId: "",
    displayName: "",
    phone: "",
    email: "",
    city: "",
    department: "Safety Desk",
    shift: "FLEXIBLE" as SafetyOperatorShift,
    maxConcurrentSessions: "1",
    isAvailable: true,
    emergencyContactName: "",
    emergencyContactPhone: "",
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Parameters<typeof listSafetyOperators>[0] = {
        paged: true,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        q: search.trim() || undefined,
        city: cityFilter || undefined,
        shift: shiftFilter || undefined,
      };
      if (statusFilter === "ACTIVE_SESSION") {
        params.hasActiveSession = true;
      } else if (statusFilter !== "ALL") {
        params.status = statusFilter;
      }

      const [listRes, statsRes] = await Promise.all([
        listSafetyOperators(params),
        getSafetyOperatorWorkforceStats(),
      ]);
      setOperators(listRes.operators);
      setTotal(listRes.total ?? listRes.operators.length);
      setIsDemo(listRes.isDemo);
      setStats(statsRes.stats);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load operators";
      setError(message);
      push(message, "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, cityFilter, shiftFilter, push]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    setSocketStatus(getAdminSocketStatus());
    const unsubStatus = onAdminSocketStatus(setSocketStatus);
    const unsubEvents = subscribeAdminEvents(
      [
        ADMIN_SOCKET_EVENTS.safetyOperator,
        ADMIN_SOCKET_EVENTS.safetySession,
        ADMIN_SOCKET_EVENTS.safetyRequest,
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
    for (const c of stats.byCity) if (c.city) set.add(c.city);
    for (const o of operators) if (o.city) set.add(o.city);
    return Array.from(set).sort();
  }, [stats.byCity, operators]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const applyKpiFilter = (filter: StatusFilter) => {
    setPage(0);
    setStatusFilter(filter);
  };

  const runAction = async (op: SafetyOperator, fn: () => Promise<SafetyOperator>, ok: string) => {
    setActionId(op.id);
    setMenuId(null);
    try {
      await fn();
      push(ok, "success");
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setActionId(null);
    }
  };

  const onCreate = async () => {
    if (!form.userId.trim() || !form.displayName.trim() || !form.phone.trim()) {
      push("User ID, display name, and phone are required", "error");
      return;
    }
    setCreating(true);
    try {
      await createSafetyOperator({
        userId: form.userId.trim(),
        displayName: form.displayName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        city: form.city.trim() || undefined,
        department: form.department.trim() || undefined,
        shift: form.shift,
        maxConcurrentSessions: Number(form.maxConcurrentSessions) || 1,
        isAvailable: form.isAvailable,
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
      });
      push("Operator created", "success");
      setShowCreate(false);
      setForm({
        userId: "",
        displayName: "",
        phone: "",
        email: "",
        city: "",
        department: "Safety Desk",
        shift: "FLEXIBLE",
        maxConcurrentSessions: "1",
        isAvailable: true,
        emergencyContactName: "",
        emergencyContactPhone: "",
      });
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not create operator", "error");
    } finally {
      setCreating(false);
    }
  };

  const columns: Column<SafetyOperator>[] = [
    {
      key: "name",
      header: "Operator",
      render: (o) => (
        <div>
          <p className="font-semibold text-ink">{o.displayName}</p>
          <p className="text-[11px] text-muted">{o.roleTitle ?? "Safety Operator"}</p>
        </div>
      ),
    },
    {
      key: "code",
      header: "Operator ID",
      render: (o) => (
        <span className="font-mono text-xs">{o.operatorCode ?? o.id.slice(0, 8)}</span>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (o) => <span className="font-mono text-xs">{formatPhone(o.phone)}</span>,
    },
    {
      key: "email",
      header: "Email",
      render: (o) => <span className="text-xs text-muted">{o.email ?? "—"}</span>,
    },
    {
      key: "city",
      header: "City",
      render: (o) => o.city ?? "—",
    },
    {
      key: "shift",
      header: "Shift",
      render: (o) => o.shift?.replaceAll("_", " ") ?? "—",
    },
    {
      key: "status",
      header: "Status",
      render: (o) => <OperatorStatusBadge status={o.operatorStatus} />,
    },
    {
      key: "available",
      header: "Availability",
      render: (o) => (
        <Badge tone={o.isAvailable ? "success" : "neutral"}>
          {o.isAvailable ? "Queue open" : "Unavailable"}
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
            onClick={(e) => e.stopPropagation()}
          >
            {o.activeSessionId.slice(0, 8)}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      key: "today",
      header: "Sessions today",
      render: (o) => (
        <span className="tabular-nums text-sm">{o.sessionsToday ?? "—"}</span>
      ),
    },
    {
      key: "response",
      header: "Avg response",
      render: (o) => (
        <span className="tabular-nums text-sm">
          {o.avgResponseSeconds != null ? `${o.avgResponseSeconds}s` : "—"}
        </span>
      ),
    },
    {
      key: "perf",
      header: "Performance",
      render: (o) => (
        <span className="tabular-nums text-sm font-medium">
          {o.performanceScore != null ? `${o.performanceScore}%` : "—"}
        </span>
      ),
    },
    {
      key: "lastActive",
      header: "Last active",
      render: (o) => (o.lastActiveAt ? formatRelative(o.lastActiveAt) : "—"),
    },
    {
      key: "actions",
      header: "",
      render: (o) => (
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="outline"
            loading={actionId === o.id}
            onClick={() => setMenuId((id) => (id === o.id ? null : o.id))}
          >
            Actions
          </Button>
          {menuId === o.id ? (
            <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-border bg-surface p-1 shadow-[var(--shadow-overlay)]">
              <MenuItem onClick={() => setDetailId(o.id)}>View details</MenuItem>
              {o.operatorStatus !== "AVAILABLE" && o.operatorStatus !== "SUSPENDED" ? (
                <MenuItem
                  onClick={() =>
                    void runAction(
                      o,
                      () =>
                        setSafetyOperatorStatus(o.id, {
                          operatorStatus: "AVAILABLE",
                          supervisorOverride: Boolean(o.activeSessionId),
                          reason: o.activeSessionId
                            ? "Supervisor override to available"
                            : undefined,
                        }),
                      `${o.displayName} set available`,
                    )
                  }
                >
                  Set available
                </MenuItem>
              ) : null}
              {o.operatorStatus !== "OFFLINE" ? (
                <MenuItem
                  onClick={() =>
                    void runAction(
                      o,
                      () =>
                        updateSafetyOperator(o.id, {
                          isAvailable: false,
                          supervisorOverride: Boolean(o.activeSessionId),
                          reason: o.activeSessionId
                            ? "Supervisor override while session active"
                            : undefined,
                        }),
                      `${o.displayName} set offline`,
                    )
                  }
                >
                  Set offline
                </MenuItem>
              ) : null}
              {o.operatorStatus !== "ON_BREAK" ? (
                <MenuItem
                  onClick={() =>
                    void runAction(
                      o,
                      () =>
                        setSafetyOperatorStatus(o.id, {
                          operatorStatus: "ON_BREAK",
                          supervisorOverride: Boolean(o.activeSessionId),
                          reason: o.activeSessionId ? "Break with active session" : undefined,
                        }),
                      `${o.displayName} on break`,
                    )
                  }
                >
                  Start break
                </MenuItem>
              ) : (
                <MenuItem
                  onClick={() =>
                    void runAction(
                      o,
                      () =>
                        setSafetyOperatorStatus(o.id, { operatorStatus: "AVAILABLE" }),
                      `${o.displayName} resumed`,
                    )
                  }
                >
                  End break
                </MenuItem>
              )}
              <MenuItem
                onClick={() => {
                  setShiftTarget(o);
                  setShiftValue(o.shift ?? "FLEXIBLE");
                  setMenuId(null);
                }}
              >
                Assign shift
              </MenuItem>
              {o.operatorStatus === "SUSPENDED" ? (
                <MenuItem
                  onClick={() =>
                    void runAction(
                      o,
                      () => reactivateSafetyOperator(o.id, "Reactivated from roster"),
                      `${o.displayName} reactivated`,
                    )
                  }
                >
                  Reactivate
                </MenuItem>
              ) : (
                <MenuItem
                  danger
                  onClick={() => {
                    setSuspendTarget(o);
                    setSuspendReason("");
                    setMenuId(null);
                  }}
                >
                  Suspend
                </MenuItem>
              )}
              {o.activeSessionId ? (
                <MenuItem
                  onClick={() => {
                    window.location.href = `/safety/live-assistance/${o.activeSessionId}`;
                  }}
                >
                  Open session
                </MenuItem>
              ) : null}
            </div>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operator Management"
        description="Safety Operations workforce — status, capacity, shifts, and Live Assistance eligibility."
        actions={
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted">
              {socketStatus === "connected" ? (
                <Wifi className="h-3.5 w-3.5 text-success" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-warning" />
              )}
              {socketStatus === "connected" ? "Live" : "Polling"}
            </span>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={() => setShowCreate(true)}>
              Add operator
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
          DEMO DATA — roster and metrics are local fixtures until a live admin session is connected.
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-danger-soft/40 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total operators"
          value={String(stats.totalOperators)}
          icon={Users}
          onClick={() => applyKpiFilter("ALL")}
        />
        <KpiCard
          label="Available"
          value={String(stats.availableOperators)}
          icon={UserCheck}
          tone="success"
          onClick={() => applyKpiFilter("AVAILABLE")}
        />
        <KpiCard
          label="Busy"
          value={String(stats.busyOperators)}
          icon={Headphones}
          tone="warning"
          onClick={() => applyKpiFilter("BUSY")}
        />
        <KpiCard
          label="Offline"
          value={String(stats.offlineOperators)}
          icon={UserMinus}
          onClick={() => applyKpiFilter("OFFLINE")}
        />
        <KpiCard
          label="On break"
          value={String(stats.onBreakOperators)}
          icon={Coffee}
          tone="info"
          onClick={() => applyKpiFilter("ON_BREAK")}
        />
        <KpiCard
          label="Training"
          value={String(stats.trainingOperators)}
          icon={Activity}
          tone="info"
          onClick={() => applyKpiFilter("TRAINING")}
        />
        <KpiCard
          label="Suspended"
          value={String(stats.suspendedOperators)}
          icon={ShieldOff}
          tone="danger"
          onClick={() => applyKpiFilter("SUSPENDED")}
        />
        <KpiCard
          label="Active sessions"
          value={String(stats.activeAssistanceSessions)}
          icon={PauseCircle}
          tone="warning"
          onClick={() => applyKpiFilter("ACTIVE_SESSION")}
        />
        <KpiCard
          label="Avg response"
          value={
            stats.avgResponseSeconds != null ? `${stats.avgResponseSeconds}s` : "—"
          }
          hint="Today"
          icon={Activity}
        />
        <KpiCard
          label="Missed requests"
          value={String(stats.missedAssistanceRequests)}
          hint="Today"
          icon={UserX}
          tone={stats.missedAssistanceRequests > 0 ? "danger" : "default"}
        />
      </div>

      <Card>
        <CardHeader
          title="Operators"
          description={
            loading
              ? "Loading…"
              : `${total} operator(s)${statusFilter !== "ALL" ? ` · filter: ${statusFilter}` : ""}`
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search name, phone, ID, email"
                value={search}
                onChange={(e) => {
                  setPage(0);
                  setSearch(e.target.value);
                }}
                className="h-9 w-52"
              />
              <Select
                value={statusFilter}
                onChange={(e) => {
                  setPage(0);
                  setStatusFilter(e.target.value as StatusFilter);
                }}
                className="h-9 w-40"
              >
                <option value="ALL">All statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="BUSY">Busy</option>
                <option value="OFFLINE">Offline</option>
                <option value="ON_BREAK">On break</option>
                <option value="TRAINING">Training</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ACTIVE_SESSION">Active session</option>
              </Select>
              <Select
                value={cityFilter}
                onChange={(e) => {
                  setPage(0);
                  setCityFilter(e.target.value);
                }}
                className="h-9 w-36"
              >
                <option value="">All cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              <Select
                value={shiftFilter}
                onChange={(e) => {
                  setPage(0);
                  setShiftFilter(e.target.value as SafetyOperatorShift | "");
                }}
                className="h-9 w-36"
              >
                <option value="">All shifts</option>
                <option value="MORNING">Morning</option>
                <option value="EVENING">Evening</option>
                <option value="NIGHT">Night</option>
                <option value="FLEXIBLE">Flexible</option>
              </Select>
            </div>
          }
        />
        <CardBody className="p-0">
          {loading && operators.length === 0 ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-muted/20" />
              ))}
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={operators}
              emptyTitle="No operators found"
              emptyDescription="Adjust filters or add an operator linked to an ADMIN user."
              onRowClick={(row) => setDetailId(row.id)}
            />
          )}
          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <p className="text-xs text-muted">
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

      {(stats.byCity.length > 0 || stats.byShift.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader title="By city" description="Workforce distribution" />
            <CardBody className="space-y-2">
              {stats.byCity.length === 0 ? (
                <p className="text-sm text-muted">No city data yet.</p>
              ) : (
                stats.byCity.map((r) => (
                  <div
                    key={r.city}
                    className="flex items-center justify-between rounded-lg bg-muted/10 px-3 py-2 text-sm"
                  >
                    <span>{r.city}</span>
                    <span className="tabular-nums font-medium">{r.count}</span>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="By shift" description="Coverage by shift band" />
            <CardBody className="space-y-2">
              {stats.byShift.length === 0 ? (
                <p className="text-sm text-muted">No shift data yet.</p>
              ) : (
                stats.byShift.map((r) => (
                  <div
                    key={r.shift}
                    className="flex items-center justify-between rounded-lg bg-muted/10 px-3 py-2 text-sm"
                  >
                    <span>{r.shift.replaceAll("_", " ")}</span>
                    <span className="tabular-nums font-medium">{r.count}</span>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      )}

      <OperatorDetailDrawer
        operatorId={detailId}
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
      />

      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create safety operator"
        description="Link an existing ADMIN user. Phone should be Indian mobile / E.164."
        className="max-w-2xl"
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            label="Admin user ID (UUID)"
            value={form.userId}
            onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
            placeholder="00000000-0000-0000-0000-000000000000"
          />
          <Input
            label="Full name"
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder="+9198XXXXXXXX"
          />
          <Input
            label="Email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <Input
            label="City"
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
          />
          <Input
            label="Department"
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
          />
          <Select
            label="Shift"
            value={form.shift}
            onChange={(e) =>
              setForm((f) => ({ ...f, shift: e.target.value as SafetyOperatorShift }))
            }
          >
            <option value="MORNING">Morning</option>
            <option value="EVENING">Evening</option>
            <option value="NIGHT">Night</option>
            <option value="FLEXIBLE">Flexible</option>
          </Select>
          <Input
            label="Max concurrent sessions"
            type="number"
            min={1}
            max={10}
            value={form.maxConcurrentSessions}
            onChange={(e) =>
              setForm((f) => ({ ...f, maxConcurrentSessions: e.target.value }))
            }
          />
          <Input
            label="Emergency contact name"
            value={form.emergencyContactName}
            onChange={(e) =>
              setForm((f) => ({ ...f, emergencyContactName: e.target.value }))
            }
          />
          <Input
            label="Emergency contact phone"
            value={form.emergencyContactPhone}
            onChange={(e) =>
              setForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))
            }
          />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.isAvailable}
            onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))}
          />
          Available for Live Assistance immediately
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setShowCreate(false)}>
            Cancel
          </Button>
          <Button loading={creating} onClick={() => void onCreate()}>
            Create operator
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title="Suspend operator"
        description={
          suspendTarget
            ? `${suspendTarget.displayName} will not receive new assistance requests. Active sessions are not auto-ended.`
            : undefined
        }
      >
        {suspendTarget?.activeSessionId ? (
          <p className="mb-3 rounded-lg border border-amber-200 bg-warning-soft/50 px-3 py-2 text-xs text-warning">
            This operator has an active session. Suspension will use supervisor override and
            must include a documented reason.
          </p>
        ) : null}
        <Input
          label="Reason (required)"
          value={suspendReason}
          onChange={(e) => setSuspendReason(e.target.value)}
          placeholder="Policy violation, investigation, etc."
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setSuspendTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={actionId === suspendTarget?.id}
            onClick={() => {
              if (!suspendTarget) return;
              if (suspendReason.trim().length < 3) {
                push("Suspension reason is required", "error");
                return;
              }
              void runAction(
                suspendTarget,
                () =>
                  suspendSafetyOperator(suspendTarget.id, {
                    reason: suspendReason.trim(),
                    supervisorOverride: Boolean(suspendTarget.activeSessionId),
                  }),
                `${suspendTarget.displayName} suspended`,
              ).then(() => setSuspendTarget(null));
            }}
          >
            Suspend
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(shiftTarget)}
        onClose={() => setShiftTarget(null)}
        title="Assign shift"
        description={shiftTarget ? `Update shift for ${shiftTarget.displayName}` : undefined}
      >
        <Select
          label="Shift"
          value={shiftValue}
          onChange={(e) => setShiftValue(e.target.value as SafetyOperatorShift)}
        >
          <option value="MORNING">Morning</option>
          <option value="EVENING">Evening</option>
          <option value="NIGHT">Night</option>
          <option value="FLEXIBLE">Flexible</option>
        </Select>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setShiftTarget(null)}>
            Cancel
          </Button>
          <Button
            loading={actionId === shiftTarget?.id}
            onClick={() => {
              if (!shiftTarget) return;
              void runAction(
                shiftTarget,
                () => assignSafetyOperatorShift(shiftTarget.id, { shift: shiftValue }),
                `Shift updated for ${shiftTarget.displayName}`,
              ).then(() => setShiftTarget(null));
            }}
          >
            Save shift
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted/20 ${
        danger ? "text-danger" : "text-ink"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
