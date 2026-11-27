"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { FLYT_CITIES, FLYT_CITY_IDS, type FlytCityId } from "@/config/cities";
import {
  ADMIN_SOCKET_EVENTS,
  getAdminSocketStatus,
  onAdminSocketStatus,
  subscribeAdminEvents,
  subscribeAdminSurge,
  type AdminSocketStatus,
} from "@/lib/admin-socket";
import { formatDateTime, formatInr, formatRelative } from "@/lib/format";
import { SurgeLiveMap } from "@/components/pricing/SurgeLiveMap";
import { getSession } from "@/lib/auth";
import {
  createSurgePolicy,
  disableSurgePolicy,
  emergencyDisableSurge,
  emergencyEnableSurge,
  enableSurgePolicy,
  getSurgeAnalytics,
  listSurgeHistory,
  listSurgePolicies,
  previewSurgePolicy,
  publishSurgePolicy,
  updateSurgePolicy,
  type SurgeAnalytics,
  type SurgeAuditRow,
  type SurgePolicy,
} from "@/services/surge-pricing";
import {
  Activity,
  AlertTriangle,
  Gauge,
  Plus,
  RefreshCw,
  ShieldOff,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

export default function SurgePricingPage() {
  const { push } = useToast();
  const [cityId, setCityId] = useState<FlytCityId>("hyderabad");
  const [policies, setPolicies] = useState<SurgePolicy[]>([]);
  const [analytics, setAnalytics] = useState<SurgeAnalytics | null>(null);
  const [history, setHistory] = useState<SurgeAuditRow[]>([]);
  const [previewDemand, setPreviewDemand] = useState(8);
  const [previewSupply, setPreviewSupply] = useState(3);
  const [previewResult, setPreviewResult] = useState<string>("");
  const [previewFare, setPreviewFare] = useState("150");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>(getAdminSocketStatus());
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createMaxMult, setCreateMaxMult] = useState("1.5");
  const [createMinDemand, setCreateMinDemand] = useState("2");
  const [createMinSupply, setCreateMinSupply] = useState("0");
  const [createEntry, setCreateEntry] = useState("0.5");
  const [createExit, setCreateExit] = useState("0.35");
  const [createPriority, setCreatePriority] = useState("100");
  const [editPolicy, setEditPolicy] = useState<SurgePolicy | null>(null);
  const [editName, setEditName] = useState("");
  const [editMaxMult, setEditMaxMult] = useState("1.5");
  const [editMinDemand, setEditMinDemand] = useState("2");
  const [editMinSupply, setEditMinSupply] = useState("0");
  const [editEntry, setEditEntry] = useState("0.5");
  const [editExit, setEditExit] = useState("0.35");
  const [editPriority, setEditPriority] = useState("100");
  const [emergencyReason, setEmergencyReason] = useState("");
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const session = getSession();
  const canManagePricing = Boolean(
    session && !["viewer", "support"].includes(String(session.role)),
  );
  const [confirm, setConfirm] = useState<null | {
    title: string;
    description: string;
    action: () => Promise<void>;
  }>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [list, analyticsData, audits] = await Promise.all([
        listSurgePolicies(cityId),
        getSurgeAnalytics(cityId),
        listSurgeHistory(),
      ]);
      setPolicies(list.policies);
      setAnalytics(analyticsData);
      setHistory(audits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load surge pricing");
    }
  }, [cityId]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => onAdminSocketStatus(setSocketStatus), []);

  useEffect(() => subscribeAdminSurge(cityId), [cityId]);

  useEffect(() => {
    return subscribeAdminEvents(
      [
        ADMIN_SOCKET_EVENTS.pricingSurgeUpdated,
        ADMIN_SOCKET_EVENTS.pricingSurgeConfigChanged,
        ADMIN_SOCKET_EVENTS.pricingSurgeDisabled,
      ],
      () => {
        void refresh();
      },
    );
  }, [refresh]);

  async function runAction(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (success) push(success, "success");
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Action failed";
      setError(msg);
      push(msg, "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const highestMultiplier = useMemo(() => {
    const fromLive = Math.max(
      1,
      ...(analytics?.latest.map((r) => Number(r.appliedMultiplier) || 1) ?? [1]),
    );
    const fromPolicy = Math.max(
      1,
      ...policies.filter((p) => p.published && p.enabled).map((p) => Number(p.maximumMultiplier) || 1),
    );
    return Math.max(fromLive, fromPolicy === 1 ? fromLive : fromPolicy);
  }, [analytics, policies]);

  const emergencyActive = policies.some((p) => p.emergencyDisabled);

  async function createPolicy() {
    if (createName.trim().length < 2) {
      push("Policy name is required", "error");
      return;
    }
    const max = Number(createMaxMult);
    const minDemand = Number(createMinDemand);
    if (!Number.isFinite(max) || max < 1 || max > 5) {
      push("Maximum multiplier must be between 1.0 and 5.0", "error");
      return;
    }
    await runAction(
      () =>
        createSurgePolicy({
          name: createName.trim(),
          cityId,
          maximumMultiplier: max,
          minimumDemand: Number.isFinite(minDemand) ? minDemand : 2,
          minimumSupply: Number(createMinSupply) || 0,
          entryPressure: Number(createEntry) || 0.5,
          exitPressure: Number(createExit) || 0.35,
          priority: Number(createPriority) || 100,
          published: false,
          enabled: false,
        }),
      "Draft surge policy created — unpublished until you publish",
    );
    setCreateOpen(false);
    setCreateName("");
  }

  function openEdit(policy: SurgePolicy) {
    setEditPolicy(policy);
    setEditName(policy.name);
    setEditMaxMult(String(policy.maximumMultiplier));
    setEditMinDemand(String(policy.minimumDemand));
    setEditMinSupply(String((policy as { minimumSupply?: number }).minimumSupply ?? 0));
    setEditEntry(String(policy.entryPressure));
    setEditExit(String(policy.exitPressure));
    setEditPriority(String(policy.priority));
  }

  async function saveEdit() {
    if (!editPolicy) return;
    const max = Number(editMaxMult);
    if (!Number.isFinite(max) || max < 1 || max > 5) {
      push("Maximum multiplier must be between 1.0 and 5.0", "error");
      return;
    }
    await runAction(
      () =>
        updateSurgePolicy(editPolicy.id, {
          name: editName.trim() || editPolicy.name,
          maximumMultiplier: max,
          minimumDemand: Number(editMinDemand) || 0,
          minimumSupply: Number(editMinSupply) || 0,
          entryPressure: Number(editEntry) || 0.5,
          exitPressure: Number(editExit) || 0.35,
          priority: Number(editPriority) || 100,
        }),
      "Draft policy updated (does not change live fares until published & enabled)",
    );
    setEditPolicy(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Surge Pricing"
        description="Demand-based fare multipliers configured independently of HeatMap colour. Red cells do not automatically raise fares. Draft policies stay unpublished until approval."
        actions={
          <div className="flex flex-wrap gap-2">
            <Select
              value={cityId}
              onChange={(e) => setCityId(e.target.value as FlytCityId)}
              aria-label="City"
            >
              {FLYT_CITY_IDS.map((id) => (
                <option key={id} value={id}>
                  {FLYT_CITIES[id].name}
                </option>
              ))}
            </Select>
            <Button variant="secondary" size="sm" onClick={() => void refresh()} disabled={busy}>
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManagePricing ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                New draft policy
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          {socketStatus === "connected" ? (
            <Wifi className="h-3.5 w-3.5 text-success" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
          Live updates {socketStatus === "connected" ? "on" : "off"}
        </span>
        <span>{FLYT_CITIES[cityId].name}</span>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void refresh()}>
            Retry
          </button>
        </p>
      ) : null}

      {emergencyActive ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-800">
            <span className="inline-flex items-center gap-2 font-medium">
              <ShieldOff className="h-4 w-4" />
              Emergency surge disable is active — multipliers forced to 1.0x.
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: "Re-enable surge?",
                  description: "Published policies may apply multipliers again where demand thresholds are met.",
                  action: () => runAction(() => emergencyEnableSurge({ cityId }), "Surge emergency disable cleared"),
                })
              }
            >
              Clear emergency disable
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Active surge zones"
          value={String(analytics?.activeSurgeZones ?? 0)}
          icon={Zap}
          tone="warning"
        />
        <KpiCard
          label="Avg demand pressure"
          value={(analytics?.averageDemandPressure ?? 0).toFixed(2)}
          icon={Gauge}
          tone="info"
        />
        <KpiCard
          label="Surge-adjusted quotes (24h)"
          value={String(analytics?.surgeAdjustedQuoteCount ?? 0)}
          icon={Activity}
        />
        <KpiCard
          label="Highest multiplier"
          value={`${highestMultiplier.toFixed(2)}x`}
          hint={`${analytics?.activePolicies ?? 0} published policies`}
          icon={AlertTriangle}
          tone={highestMultiplier > 1 ? "danger" : "default"}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/heatmap">
          <Button variant="secondary" size="sm">
            Open HeatMap (demand layer)
          </Button>
        </Link>
        <Link href="/pricing">
          <Button variant="secondary" size="sm">
            Rate cards
          </Button>
        </Link>
        {canManagePricing ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            className="border-red-200 text-red-700"
            onClick={() => {
              setEmergencyReason("");
              setEmergencyOpen(true);
            }}
          >
            <ShieldOff className="h-4 w-4" />
            Emergency disable
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader
          title="Live surge map"
          description="Selectable layers for demand, supply, pressure, and published surge multipliers. HeatMap colour is not fare."
        />
        <CardBody>
          <SurgeLiveMap cityId={cityId} />
        </CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Policies" description="Draft → Publish → Enable. Drafts never affect Customer fares." />
          <CardBody className="space-y-3">
            {policies.length === 0 ? (
              <p className="text-sm text-muted">No surge policies for this city.</p>
            ) : (
              policies.map((policy) => (
                <div key={policy.id} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{policy.name}</p>
                      <p className="text-xs text-muted">
                        {policy.cityId} · v{policy.version} · max{" "}
                        {Number(policy.maximumMultiplier).toFixed(2)}x · min demand{" "}
                        {policy.minimumDemand}
                      </p>
                      <p className="text-xs text-muted">
                        Updated {formatRelative(policy.updatedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={policy.published ? "success" : "warning"}>
                        {policy.published ? "published" : "draft"}
                      </Badge>
                      <Badge tone={policy.enabled ? "success" : "neutral"}>
                        {policy.enabled ? "enabled" : "disabled"}
                      </Badge>
                      {policy.emergencyDisabled ? <Badge tone="danger">emergency off</Badge> : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!policy.published ? (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setConfirm({
                            title: "Publish policy?",
                            description:
                              "Publishing enables the policy for live quotes when demand thresholds are met.",
                            action: () =>
                              runAction(() => publishSurgePolicy(policy.id), "Policy published"),
                          })
                        }
                      >
                        Publish
                      </Button>
                    ) : null}
                    {policy.enabled ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void runAction(() => disableSurgePolicy(policy.id), "Policy disabled")
                        }
                      >
                        Disable
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy || !policy.published}
                        onClick={() =>
                          void runAction(() => enableSurgePolicy(policy.id), "Policy enabled")
                        }
                      >
                        Enable
                      </Button>
                    )}
                    {canManagePricing ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => openEdit(policy)}>
                        Edit
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          const result = await previewSurgePolicy(policy.id, {
                            activeDemand: previewDemand,
                            availableSupply: previewSupply,
                          });
                          const base = Number(previewFare) || 0;
                          const est = base * result.appliedMultiplier;
                          setPreviewResult(
                            `Simulation — No live pricing changes will be applied. ${result.eligibilityStatus}: ${result.appliedMultiplier.toFixed(2)}x · pressure ${result.demandPressure.toFixed(2)} · fare ${formatInr(base)} → ${formatInr(est)} (+${formatInr(est - base)}). ${result.eligibilityReason}`,
                          );
                        })
                      }
                    >
                      Preview impact
                    </Button>
                  </div>
                </div>
              ))
            )}

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                Simulation — no live pricing changes will be applied
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                <label className="flex items-center gap-2">
                  Demand
                  <input
                    type="number"
                    min={0}
                    value={previewDemand}
                    onChange={(e) => setPreviewDemand(Number(e.target.value))}
                    className="w-20 rounded border border-border bg-surface px-2 py-1"
                  />
                </label>
                <label className="flex items-center gap-2">
                  Supply
                  <input
                    type="number"
                    min={0}
                    value={previewSupply}
                    onChange={(e) => setPreviewSupply(Number(e.target.value))}
                    className="w-20 rounded border border-border bg-surface px-2 py-1"
                  />
                </label>
                <label className="flex items-center gap-2">
                  Sample fare ₹
                  <input
                    type="number"
                    min={0}
                    value={previewFare}
                    onChange={(e) => setPreviewFare(e.target.value)}
                    className="w-24 rounded border border-border bg-surface px-2 py-1"
                  />
                </label>
              </div>
              {previewResult ? (
                <p className="mt-2 text-sm text-ink">{previewResult}</p>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  Pressure = demand ÷ eligible supply. HeatMap colour is not used.
                </p>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Live multipliers & audit" />
          <CardBody className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Latest surge cells
              </p>
              {(analytics?.latest.length ?? 0) === 0 ? (
                <p className="text-sm text-muted">
                  No active surge multipliers in the last 24h. Demand HeatMap may still show red cells
                  without changing fares.
                </p>
              ) : (
                <div className="space-y-2">
                  {analytics!.latest.slice(0, 8).map((row) => (
                    <div
                      key={`${row.h3CellId}-${row.calculatedAt}`}
                      className="flex items-center justify-between rounded-lg bg-ground px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-mono text-xs">{row.h3CellId}</p>
                        <p className="text-xs text-muted">
                          D{row.activeDemand}/S{row.availableSupply} · pressure{" "}
                          {row.demandPressure.toFixed(2)} · {row.eligibilityStatus}
                        </p>
                      </div>
                      <p className="font-semibold tabular-nums">
                        {row.appliedMultiplier.toFixed(2)}x
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Audit history
              </p>
              {history.length === 0 ? (
                <p className="text-sm text-muted">No pricing audit events yet.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {history.slice(0, 40).map((row) => (
                    <div key={row.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                      <p className="font-semibold">{row.action}</p>
                      <p className="text-muted">
                        {formatDateTime(row.createdAt)} · actor {row.actorId.slice(0, 8)}
                        {row.reason ? ` · ${row.reason}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-xs text-muted">
              Accepted quotes keep their locked multiplier. Surge is not a Pilot incentive promise —
              settlement follows commission policy.
            </p>
          </CardBody>
        </Card>
      </div>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create draft surge policy"
        description={`${FLYT_CITIES[cityId].name} · unpublished until you publish.`}
      >
        <div className="space-y-3">
          <Input
            label="Policy name"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder="Evening peak — city default"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Maximum multiplier" value={createMaxMult} onChange={(e) => setCreateMaxMult(e.target.value)} inputMode="decimal" />
            <Input label="Minimum demand" value={createMinDemand} onChange={(e) => setCreateMinDemand(e.target.value)} inputMode="numeric" />
            <Input label="Minimum supply" value={createMinSupply} onChange={(e) => setCreateMinSupply(e.target.value)} inputMode="numeric" />
            <Input label="Priority" value={createPriority} onChange={(e) => setCreatePriority(e.target.value)} inputMode="numeric" />
            <Input label="Entry pressure" value={createEntry} onChange={(e) => setCreateEntry(e.target.value)} inputMode="decimal" />
            <Input label="Exit pressure" value={createExit} onChange={(e) => setCreateExit(e.target.value)} inputMode="decimal" />
          </div>
          <p className="text-xs text-muted">
            Drafts never affect Customer fares. Publish then enable to go live. Threshold bands default from backend.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void createPolicy()}>
              Create draft
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(editPolicy)}
        onClose={() => setEditPolicy(null)}
        title="Edit surge policy"
        description="Simulation-safe: unpublished drafts never change live quotes. Published policies version on save."
        className="max-w-lg"
      >
        <div className="space-y-3">
          <Input label="Policy name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Maximum multiplier" value={editMaxMult} onChange={(e) => setEditMaxMult(e.target.value)} inputMode="decimal" />
            <Input label="Minimum demand" value={editMinDemand} onChange={(e) => setEditMinDemand(e.target.value)} inputMode="numeric" />
            <Input label="Minimum supply" value={editMinSupply} onChange={(e) => setEditMinSupply(e.target.value)} inputMode="numeric" />
            <Input label="Priority" value={editPriority} onChange={(e) => setEditPriority(e.target.value)} inputMode="numeric" />
            <Input label="Entry pressure" value={editEntry} onChange={(e) => setEditEntry(e.target.value)} inputMode="decimal" />
            <Input label="Exit pressure" value={editExit} onChange={(e) => setEditExit(e.target.value)} inputMode="decimal" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditPolicy(null)}>Cancel</Button>
            <Button disabled={busy} onClick={() => void saveEdit()}>Save</Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        title="Emergency disable surge?"
        description={`Scope: ${FLYT_CITIES[cityId].name} (city). Policies are preserved. Base fares still apply. Global disable uses empty city only via API.`}
      >
        <div className="space-y-3">
          <Input
            label="Reason (required)"
            value={emergencyReason}
            onChange={(e) => setEmergencyReason(e.target.value)}
            placeholder="Ops incident — temporary fare freeze"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEmergencyOpen(false)}>Cancel</Button>
            <Button
              disabled={busy || emergencyReason.trim().length < 3}
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                void runAction(
                  () =>
                    emergencyDisableSurge({
                      reason: emergencyReason.trim(),
                      cityId,
                    }),
                  "Surge emergency-disabled for city",
                );
                setEmergencyOpen(false);
              }}
            >
              Disable surge
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ""}
        description={confirm?.description}
        onClose={() => setConfirm(null)}
      >
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              if (confirm) void confirm.action();
            }}
          >
            Confirm
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
