"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { env } from "@/config/env";
import { RIDE_CATEGORY_ORDER, rideCategoryLabel } from "@/config/ride-categories";
import { formatDateTime, formatInr } from "@/lib/format";
import { getDataMode, listPromos } from "@/services/data";
import {
  listPricingConfigurations,
  updatePricingConfiguration,
  type PricingConfigRow,
} from "@/services/finance";
import type { PromoCode, VehicleCategory } from "@/types";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

/** Demo fallback when live API is unavailable. */
const demoFares: { category: VehicleCategory; base: number; perKm: number; perMin: number }[] = [
  { category: "auto", base: 25, perKm: 12, perMin: 1.5 },
  { category: "bike", base: 15, perKm: 8, perMin: 1.0 },
  { category: "mini", base: 50, perKm: 14, perMin: 1.8 },
  { category: "sedan", base: 70, perKm: 16, perMin: 2.0 },
  { category: "suv", base: 100, perKm: 20, perMin: 2.4 },
];

type EditDraft = {
  baseFare: string;
  perKmRate: string;
  perMinuteRate: string;
  waitingPerMinute: string;
  minimumFare: string;
  cancellationFee: string;
  commissionPercent: string;
  isActive: boolean;
};

function toDraft(row: PricingConfigRow): EditDraft {
  return {
    baseFare: String(row.baseFare),
    perKmRate: String(row.perKmRate),
    perMinuteRate: String(row.perMinuteRate),
    waitingPerMinute: String(row.waitingPerMinute),
    minimumFare: String(row.minimumFare),
    cancellationFee: String(row.cancellationFee),
    commissionPercent: String(row.commissionPercent),
    isActive: row.isActive,
  };
}

function parseNum(value: string): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export default function PricingPage() {
  const { push } = useToast();
  const live = getDataMode() === "live" && !env.demoMode;
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [configs, setConfigs] = useState<PricingConfigRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PricingConfigRow | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const promoRows = await listPromos();
      setPromos(promoRows);
      if (live) {
        setConfigs(await listPricingConfigurations());
      } else {
        setConfigs([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pricing");
    } finally {
      setLoading(false);
    }
  }, [live]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(row: PricingConfigRow) {
    setEditing(row);
    setDraft(toDraft(row));
  }

  async function saveEdit() {
    if (!editing || !draft) return;
    const baseFare = parseNum(draft.baseFare);
    const perKmRate = parseNum(draft.perKmRate);
    const perMinuteRate = parseNum(draft.perMinuteRate);
    const waitingPerMinute = parseNum(draft.waitingPerMinute);
    const minimumFare = parseNum(draft.minimumFare);
    const cancellationFee = parseNum(draft.cancellationFee);
    const commissionPercent = parseNum(draft.commissionPercent);
    if (
      baseFare == null ||
      perKmRate == null ||
      perMinuteRate == null ||
      waitingPerMinute == null ||
      minimumFare == null ||
      cancellationFee == null ||
      commissionPercent == null
    ) {
      push("All fare fields must be valid numbers.", "error");
      return;
    }
    setSaving(true);
    try {
      await updatePricingConfiguration(editing.id, {
        baseFare,
        perKmRate,
        perMinuteRate,
        waitingPerMinute,
        minimumFare,
        cancellationFee,
        commissionPercent,
        isActive: draft.isActive,
      });
      push("Pricing configuration updated.", "success");
      setEditing(null);
      setDraft(null);
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  const columns: Column<PricingConfigRow>[] = [
    {
      key: "vehicle",
      header: "Vehicle",
      render: (r) => r.vehicleCategory?.name ?? r.vehicleCategory?.code ?? "—",
    },
    {
      key: "service",
      header: "Service",
      render: (r) => r.serviceCategory?.name ?? r.serviceCategory?.code ?? "—",
    },
    {
      key: "zone",
      header: "Zone",
      render: (r) => r.zone?.name ?? r.zone?.code ?? "All",
    },
    {
      key: "base",
      header: "Base",
      render: (r) => <span className="tabular-nums">{formatInr(r.baseFare)}</span>,
    },
    {
      key: "km",
      header: "/km",
      render: (r) => <span className="tabular-nums">{formatInr(r.perKmRate)}</span>,
    },
    {
      key: "min",
      header: "/min",
      render: (r) => <span className="tabular-nums">{formatInr(r.perMinuteRate)}</span>,
    },
    {
      key: "minFare",
      header: "Minimum",
      render: (r) => <span className="tabular-nums">{formatInr(r.minimumFare)}</span>,
    },
    {
      key: "comm",
      header: "Commission",
      render: (r) => <span className="tabular-nums">{r.commissionPercent}%</span>,
    },
    {
      key: "active",
      header: "Status",
      render: (r) => (
        <Badge tone={r.isActive ? "success" : "warning"}>{r.isActive ? "Active" : "Inactive"}</Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
          Edit
        </Button>
      ),
    },
  ];

  const orderedDemo = RIDE_CATEGORY_ORDER.map((id) => demoFares.find((f) => f.category === id)!);

  return (
    <div>
      <PageHeader
        title="Pricing & Promotions"
        description={
          live
            ? "Base fare cards from PricingConfiguration. Edits are audited. SHE / Silver are modes with policy overlays — not separate fare categories. Surge is configured separately."
            : "Demo fare cards. Connect the live API to edit PricingConfiguration rows."
        }
        actions={
          <Link
            href="/pricing/surge"
            className="inline-flex rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white"
          >
            Manage surge pricing
          </Link>
        }
      />

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="mb-4 grid gap-4 md:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : null}

      {!loading && live ? (
        configs.length ? (
          <Card className="mb-4">
            <CardHeader title="Rate cards" />
            <DataTable columns={columns} rows={configs} />
          </Card>
        ) : (
          <EmptyState
            title="No pricing configurations"
            description="Seed PricingConfiguration rows in the backend to manage base fares here."
          />
        )
      ) : null}

      {!loading && !live ? (
        <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {orderedDemo.map((fare) => (
            <Card key={fare.category}>
              <CardBody>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {rideCategoryLabel(fare.category)}
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums">{formatInr(fare.base)}</p>
                <p className="mt-1 text-xs text-muted">Base fare (demo)</p>
                <p className="mt-3 text-sm text-ink">
                  {formatInr(fare.perKm)}/km · {formatInr(fare.perMin)}/min
                </p>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader title="Active promotions" />
        <CardBody className="space-y-2">
          {promos.length === 0 ? (
            <p className="text-sm text-muted">No promo codes loaded (demo list until promo admin API exists).</p>
          ) : (
            promos.map((promo) => (
              <div key={promo.id} className="flex items-center justify-between rounded-lg bg-ground px-3 py-2">
                <div>
                  <p className="font-mono text-sm font-semibold">{promo.code}</p>
                  <p className="text-xs text-muted">
                    {promo.discountType === "flat"
                      ? `${formatInr(promo.discountValue)} off`
                      : `${promo.discountValue}% off`}
                  </p>
                </div>
                <Badge tone={promo.status === "active" ? "success" : "warning"}>{promo.status}</Badge>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <Dialog
        open={!!editing && !!draft}
        onClose={() => {
          setEditing(null);
          setDraft(null);
        }}
        title="Edit rate card"
        description={
          editing
            ? `${editing.vehicleCategory?.name ?? "Vehicle"} · ${editing.serviceCategory?.name ?? "Service"}${
                editing.updatedAt ? ` · updated ${formatDateTime(editing.updatedAt)}` : ""
              }`
            : undefined
        }
        className="max-w-xl"
      >
        {draft ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Base fare"
                value={draft.baseFare}
                onChange={(e) => setDraft({ ...draft, baseFare: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Per km"
                value={draft.perKmRate}
                onChange={(e) => setDraft({ ...draft, perKmRate: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Per minute"
                value={draft.perMinuteRate}
                onChange={(e) => setDraft({ ...draft, perMinuteRate: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Waiting / min"
                value={draft.waitingPerMinute}
                onChange={(e) => setDraft({ ...draft, waitingPerMinute: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Minimum fare"
                value={draft.minimumFare}
                onChange={(e) => setDraft({ ...draft, minimumFare: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Cancellation fee"
                value={draft.cancellationFee}
                onChange={(e) => setDraft({ ...draft, cancellationFee: e.target.value })}
                inputMode="decimal"
              />
              <Input
                label="Commission %"
                value={draft.commissionPercent}
                onChange={(e) => setDraft({ ...draft, commissionPercent: e.target.value })}
                inputMode="decimal"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
              />
              Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(null);
                  setDraft(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={() => void saveEdit()} loading={saving}>
                Save
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
