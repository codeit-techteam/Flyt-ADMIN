"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { formatInr } from "@/lib/format";
import {
  disableSurgePolicy,
  emergencyDisableSurge,
  enableSurgePolicy,
  getSurgeAnalytics,
  listSurgeHistory,
  listSurgePolicies,
  previewSurgePolicy,
  publishSurgePolicy,
  type SurgeAnalytics,
  type SurgeAuditRow,
  type SurgePolicy,
} from "@/services/surge-pricing";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

export default function SurgePricingPage() {
  const [policies, setPolicies] = useState<SurgePolicy[]>([]);
  const [analytics, setAnalytics] = useState<SurgeAnalytics | null>(null);
  const [history, setHistory] = useState<SurgeAuditRow[]>([]);
  const [previewDemand, setPreviewDemand] = useState(8);
  const [previewSupply, setPreviewSupply] = useState(3);
  const [previewResult, setPreviewResult] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [list, analyticsData, audits] = await Promise.all([
        listSurgePolicies("hyderabad"),
        getSurgeAnalytics("hyderabad"),
        listSurgeHistory(),
      ]);
      setPolicies(list.policies);
      setAnalytics(analyticsData);
      setHistory(audits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load surge pricing");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  async function runAction(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Surge Pricing"
        description="Demand-based fare multipliers configured independently of HeatMap colour. Red cells do not automatically raise fares. Draft policies stay unpublished until business approval."
      />

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Active surge zones</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{analytics?.activeSurgeZones ?? 0}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Avg demand pressure</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {(analytics?.averageDemandPressure ?? 0).toFixed(2)}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Surge-adjusted quotes (24h)</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {analytics?.surgeAdjustedQuoteCount ?? 0}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Published policies</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{analytics?.activePolicies ?? 0}</p>
          </CardBody>
        </Card>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href="/heatmap"
          className="rounded-lg border border-line px-3 py-2 text-sm text-ink hover:bg-ground"
        >
          Open HeatMap (demand layer)
        </Link>
        <button
          type="button"
          disabled={busy}
          className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() =>
            void runAction(() => emergencyDisableSurge("Admin emergency disable from console"))
          }
        >
          Emergency disable surge
        </button>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Policies" />
          <CardBody className="space-y-3">
            {policies.length === 0 ? (
              <p className="text-sm text-muted">No surge policies found.</p>
            ) : (
              policies.map((policy) => (
                <div key={policy.id} className="rounded-lg border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{policy.name}</p>
                      <p className="text-xs text-muted">
                        {policy.cityId} · v{policy.version} · max{" "}
                        {Number(policy.maximumMultiplier).toFixed(2)}x · min demand{" "}
                        {policy.minimumDemand}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={policy.published ? "success" : "warning"}>
                        {policy.published ? "published" : "draft"}
                      </Badge>
                      <Badge tone={policy.enabled ? "success" : "neutral"}>
                        {policy.enabled ? "enabled" : "disabled"}
                      </Badge>
                      {policy.emergencyDisabled ? (
                        <Badge tone="danger">emergency off</Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!policy.published ? (
                      <button
                        type="button"
                        disabled={busy}
                        className="rounded-md bg-ink px-2.5 py-1.5 text-xs font-semibold text-white"
                        onClick={() => void runAction(() => publishSurgePolicy(policy.id))}
                      >
                        Publish
                      </button>
                    ) : null}
                    {policy.enabled ? (
                      <button
                        type="button"
                        disabled={busy}
                        className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold"
                        onClick={() => void runAction(() => disableSurgePolicy(policy.id))}
                      >
                        Disable
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold"
                        onClick={() => void runAction(() => enableSurgePolicy(policy.id))}
                      >
                        Enable
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold"
                      onClick={() =>
                        void runAction(async () => {
                          const result = await previewSurgePolicy(policy.id, {
                            activeDemand: previewDemand,
                            availableSupply: previewSupply,
                          });
                          setPreviewResult(
                            `${result.eligibilityStatus}: ${result.appliedMultiplier.toFixed(2)}x (pressure ${result.demandPressure.toFixed(2)}) — ${result.eligibilityReason}`,
                          );
                        })
                      }
                    >
                      Preview impact
                    </button>
                  </div>
                </div>
              ))
            )}

            <div className="rounded-lg bg-ground p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Preview inputs
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                <label className="flex items-center gap-2">
                  Demand
                  <input
                    type="number"
                    min={0}
                    value={previewDemand}
                    onChange={(e) => setPreviewDemand(Number(e.target.value))}
                    className="w-20 rounded border border-line bg-white px-2 py-1"
                  />
                </label>
                <label className="flex items-center gap-2">
                  Supply
                  <input
                    type="number"
                    min={0}
                    value={previewSupply}
                    onChange={(e) => setPreviewSupply(Number(e.target.value))}
                    className="w-20 rounded border border-line bg-white px-2 py-1"
                  />
                </label>
              </div>
              {previewResult ? (
                <p className="mt-2 text-sm text-ink">{previewResult}</p>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  Simulation only — does not publish or change live fares.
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
                  No active surge multipliers in the last 24h. Demand HeatMap may still show red cells.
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
                          {row.demandPressure.toFixed(2)}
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
                  {history.slice(0, 30).map((row) => (
                    <div key={row.id} className="rounded-lg border border-line px-3 py-2 text-xs">
                      <p className="font-semibold">{row.action}</p>
                      <p className="text-muted">
                        {new Date(row.createdAt).toLocaleString()} · actor {row.actorId.slice(0, 8)}
                        {row.reason ? ` · ${row.reason}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-xs text-muted">
              Example: normal {formatInr(100)} at 1.25x → customer payable {formatInr(125)} before
              discounts. Pilot settlement still follows commission policy — surge is not a pilot
              incentive promise.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
