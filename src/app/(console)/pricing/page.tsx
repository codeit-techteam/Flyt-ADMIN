"use client";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { env } from "@/config/env";
import { FLYT_CITIES, FLYT_CITY_IDS, type FlytCityId } from "@/config/cities";
import { RIDE_CATEGORY_ORDER, rideCategoryLabel } from "@/config/ride-categories";
import { formatDateTime, formatInr, formatRelative } from "@/lib/format";
import { ServiceCataloguePanel } from "@/components/pricing/service-catalogue-panel";
import { getDataMode, listPromos } from "@/services/data";
import {
  createPricingConfiguration,
  duplicatePricingConfiguration,
  getPricingCatalog,
  listPricingConfigurationHistory,
  listPricingConfigurations,
  updatePricingConfiguration,
  type PricingAuditRow,
  type PricingCatalog,
  type PricingConfigRow,
} from "@/services/finance";
import type { PromoCode, VehicleCategory } from "@/types";
import {
  BadgePercent,
  CheckCircle2,
  Copy,
  Layers3,
  Plus,
  RefreshCw,
  Ticket,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

/** Demo fallback when live API is unavailable. */
const demoFares: { category: VehicleCategory; base: number; perKm: number; perMin: number }[] = [
  { category: "auto", base: 25, perKm: 12, perMin: 1.5 },
  { category: "bike", base: 15, perKm: 8, perMin: 1.0 },
  { category: "mini", base: 50, perKm: 14, perMin: 1.8 },
  { category: "sedan", base: 70, perKm: 16, perMin: 2.0 },
  { category: "suv", base: 100, perKm: 20, perMin: 2.4 },
];

type FareDraft = {
  serviceCategoryId: string;
  vehicleCategoryId: string;
  cityId: string;
  zoneId: string;
  baseFare: string;
  perKmRate: string;
  perMinuteRate: string;
  waitingPerMinute: string;
  freeWaitingMinutes: string;
  bookingFee: string;
  nightSurchargePercent: string;
  nightStartMinute: string;
  nightEndMinute: string;
  airportSurcharge: string;
  taxPercent: string;
  minimumFare: string;
  cancellationFee: string;
  commissionPercent: string;
  effectiveFrom: string;
  effectiveTo: string;
  isActive: boolean;
};

function emptyDraft(catalog?: PricingCatalog | null): FareDraft {
  return {
    serviceCategoryId: catalog?.serviceCategories[0]?.id ?? "",
    vehicleCategoryId: catalog?.vehicleCategories[0]?.id ?? "",
    cityId: "hyderabad",
    zoneId: "",
    baseFare: "50",
    perKmRate: "15",
    perMinuteRate: "2",
    waitingPerMinute: "1",
    freeWaitingMinutes: "0",
    bookingFee: "0",
    nightSurchargePercent: "0",
    nightStartMinute: "",
    nightEndMinute: "",
    airportSurcharge: "0",
    taxPercent: "0",
    minimumFare: "50",
    cancellationFee: "20",
    commissionPercent: "20",
    effectiveFrom: "",
    effectiveTo: "",
    isActive: true,
  };
}

function toEditDraft(row: PricingConfigRow): FareDraft {
  return {
    serviceCategoryId: row.serviceCategory?.id ?? row.serviceCategoryId ?? "",
    vehicleCategoryId: row.vehicleCategory?.id ?? row.vehicleCategoryId ?? "",
    cityId: row.cityId ?? "hyderabad",
    zoneId: row.zone?.id ?? row.zoneId ?? "",
    baseFare: String(row.baseFare),
    perKmRate: String(row.perKmRate),
    perMinuteRate: String(row.perMinuteRate),
    waitingPerMinute: String(row.waitingPerMinute),
    freeWaitingMinutes: String(row.freeWaitingMinutes ?? 0),
    bookingFee: String(row.bookingFee ?? 0),
    nightSurchargePercent: String(row.nightSurchargePercent ?? 0),
    nightStartMinute: row.nightStartMinute != null ? String(row.nightStartMinute) : "",
    nightEndMinute: row.nightEndMinute != null ? String(row.nightEndMinute) : "",
    airportSurcharge: String(row.airportSurcharge ?? 0),
    taxPercent: String(row.taxPercent ?? 0),
    minimumFare: String(row.minimumFare),
    cancellationFee: String(row.cancellationFee),
    commissionPercent: String(row.commissionPercent),
    effectiveFrom: row.effectiveFrom ? row.effectiveFrom.slice(0, 16) : "",
    effectiveTo: row.effectiveTo ? row.effectiveTo.slice(0, 16) : "",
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
  const [catalog, setCatalog] = useState<PricingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [editing, setEditing] = useState<PricingConfigRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<FareDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyFor, setHistoryFor] = useState<PricingConfigRow | null>(null);
  const [history, setHistory] = useState<PricingAuditRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const promoRows = await listPromos();
      setPromos(promoRows);
      if (live) {
        const [rows, cat] = await Promise.all([
          listPricingConfigurations({
            q: q || undefined,
            isActive: statusFilter === "active" ? true : statusFilter === "inactive" ? false : undefined,
            vehicleCategoryId: vehicleFilter || undefined,
            cityId: cityFilter || undefined,
            zoneId: zoneFilter || undefined,
            serviceCategoryId: serviceFilter || undefined,
          }),
          getPricingCatalog(),
        ]);
        setConfigs(rows);
        setCatalog(cat);
      } else {
        setConfigs([]);
        setCatalog(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pricing");
    } finally {
      setLoading(false);
    }
  }, [live, q, statusFilter, vehicleFilter, cityFilter, zoneFilter, serviceFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    const active = configs.filter((c) => c.isActive).length;
    const vehicles = new Set(
      configs.map((c) => c.vehicleCategory?.code ?? c.vehicleCategoryId).filter(Boolean),
    ).size;
    const zones = new Set(configs.map((c) => c.zone?.id ?? "all")).size;
    const lastUpdated = configs
      .map((c) => c.updatedAt)
      .filter(Boolean)
      .sort()
      .at(-1);
    return { total: configs.length, active, vehicles, zones, lastUpdated };
  }, [configs]);

  function openCreate() {
    setCreating(true);
    setEditing(null);
    setDraft(emptyDraft(catalog));
  }

  function openEdit(row: PricingConfigRow) {
    setCreating(false);
    setEditing(row);
    setDraft(toEditDraft(row));
  }

  async function openHistory(row: PricingConfigRow) {
    setHistoryFor(row);
    try {
      setHistory(await listPricingConfigurationHistory(row.id));
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load history", "error");
      setHistory([]);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const baseFare = parseNum(draft.baseFare);
    const perKmRate = parseNum(draft.perKmRate);
    const perMinuteRate = parseNum(draft.perMinuteRate);
    const waitingPerMinute = parseNum(draft.waitingPerMinute);
    const freeWaitingMinutes = parseNum(draft.freeWaitingMinutes);
    const bookingFee = parseNum(draft.bookingFee);
    const nightSurchargePercent = parseNum(draft.nightSurchargePercent);
    const airportSurcharge = parseNum(draft.airportSurcharge);
    const taxPercent = parseNum(draft.taxPercent);
    const minimumFare = parseNum(draft.minimumFare);
    const cancellationFee = parseNum(draft.cancellationFee);
    const commissionPercent = parseNum(draft.commissionPercent);
    const nightStartMinute = draft.nightStartMinute.trim() === "" ? null : parseNum(draft.nightStartMinute);
    const nightEndMinute = draft.nightEndMinute.trim() === "" ? null : parseNum(draft.nightEndMinute);
    if (
      baseFare == null ||
      perKmRate == null ||
      perMinuteRate == null ||
      waitingPerMinute == null ||
      freeWaitingMinutes == null ||
      bookingFee == null ||
      nightSurchargePercent == null ||
      airportSurcharge == null ||
      taxPercent == null ||
      minimumFare == null ||
      cancellationFee == null ||
      commissionPercent == null ||
      (draft.nightStartMinute.trim() !== "" && nightStartMinute == null) ||
      (draft.nightEndMinute.trim() !== "" && nightEndMinute == null)
    ) {
      push("All fare fields must be valid numbers.", "error");
      return;
    }
    if (creating && (!draft.serviceCategoryId || !draft.vehicleCategoryId)) {
      push("Select service and vehicle categories.", "error");
      return;
    }

    const effectiveFrom = draft.effectiveFrom
      ? new Date(draft.effectiveFrom).toISOString()
      : undefined;
    const effectiveTo = draft.effectiveTo
      ? new Date(draft.effectiveTo).toISOString()
      : null;

    setSaving(true);
    try {
      if (creating) {
        await createPricingConfiguration({
          serviceCategoryId: draft.serviceCategoryId,
          vehicleCategoryId: draft.vehicleCategoryId,
          cityId: draft.cityId || null,
          zoneId: draft.zoneId || null,
          baseFare,
          perKmRate,
          perMinuteRate,
          waitingPerMinute,
          freeWaitingMinutes,
          bookingFee,
          nightSurchargePercent,
          nightStartMinute,
          nightEndMinute,
          airportSurcharge,
          taxPercent,
          minimumFare,
          cancellationFee,
          commissionPercent,
          isActive: draft.isActive,
          effectiveFrom,
          effectiveTo,
        });
        push("Rate card created. Existing quotes keep their locked fares.", "success");
      } else if (editing) {
        await updatePricingConfiguration(editing.id, {
          baseFare,
          perKmRate,
          perMinuteRate,
          waitingPerMinute,
          freeWaitingMinutes,
          bookingFee,
          nightSurchargePercent,
          nightStartMinute,
          nightEndMinute,
          airportSurcharge,
          taxPercent,
          minimumFare,
          cancellationFee,
          commissionPercent,
          isActive: draft.isActive,
          cityId: draft.cityId || null,
          zoneId: draft.zoneId || null,
          effectiveFrom,
          effectiveTo,
        });
        push("Rate card updated. Historical rides are not recalculated.", "success");
      }
      setCreating(false);
      setEditing(null);
      setDraft(null);
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onDuplicate(row: PricingConfigRow) {
    try {
      await duplicatePricingConfiguration(row.id);
      push("Inactive duplicate created for review.", "success");
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Duplicate failed", "error");
    }
  }

  async function toggleActive(row: PricingConfigRow) {
    try {
      await updatePricingConfiguration(row.id, { isActive: !row.isActive });
      push(row.isActive ? "Rate card deactivated" : "Rate card activated", "success");
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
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
      render: (r) => r.zone?.name ?? r.zone?.code ?? "City-wide",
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
      key: "city",
      header: "City",
      render: (r) => r.cityId ?? "—",
    },
    {
      key: "version",
      header: "Ver",
      render: (r) => <span className="tabular-nums">v{r.version ?? 1}</span>,
    },
    {
      key: "active",
      header: "Status",
      render: (r) => (
        <Badge tone={r.isActive ? "success" : "warning"}>{r.isActive ? "Active" : "Inactive"}</Badge>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      render: (r) => (
        <span className="text-xs text-muted">
          {r.updatedAt ? formatRelative(r.updatedAt) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
            Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void onDuplicate(r)}>
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void toggleActive(r)}>
            {r.isActive ? "Disable" : "Enable"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void openHistory(r)}>
            History
          </Button>
        </div>
      ),
    },
  ];

  const orderedDemo = RIDE_CATEGORY_ORDER.map((id) => demoFares.find((f) => f.category === id)!);
  const dialogOpen = Boolean(draft) && (creating || Boolean(editing));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing & Promotions"
        description="Server-side rate cards are the source of truth for Customer quotes. SHE / Silver are mode overlays — not separate vehicle categories. Surge is managed separately and never follows HeatMap colour."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/pricing/surge">
              <Button variant="secondary" size="sm">
                <BadgePercent className="h-4 w-4" />
                Surge pricing
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {live ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                New rate card
              </Button>
            ) : null}
          </div>
        }
      />

      {live ? <ServiceCataloguePanel onChanged={() => void load()} /> : null}

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Retry
          </button>
        </p>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : live ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Rate cards" value={String(metrics.total)} icon={Ticket} />
          <KpiCard
            label="Active"
            value={String(metrics.active)}
            icon={CheckCircle2}
            tone="success"
          />
          <KpiCard
            label="Vehicle categories"
            value={String(metrics.vehicles)}
            icon={Layers3}
            tone="info"
          />
          <KpiCard
            label="Last updated"
            value={metrics.lastUpdated ? formatRelative(metrics.lastUpdated) : "—"}
            hint={metrics.lastUpdated ? formatDateTime(metrics.lastUpdated) : undefined}
            icon={RefreshCw}
          />
        </div>
      ) : null}

      {!loading && live ? (
        <Card>
          <CardHeader
            title="Rate cards"
            description="Edits are audited. Accepted quotes and completed rides keep their locked fare snapshots."
          />
          <CardBody className="space-y-4">
            <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
              <Input
                placeholder="Search vehicle, service, zone…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} aria-label="City">
                <option value="">All cities</option>
                {FLYT_CITY_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FLYT_CITIES[id].name}
                  </option>
                ))}
              </Select>
              <Select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} aria-label="Zone">
                <option value="">All zones</option>
                {(catalog?.zones ?? [])
                  .filter((z) => !cityFilter || z.cityId === cityFilter)
                  .map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
              </Select>
              <Select value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)}>
                <option value="">All vehicles</option>
                {(catalog?.vehicleCategories ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
              <Select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
                <option value="">All services</option>
                {(catalog?.serviceCategories ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
            {configs.length ? (
              <div className="overflow-x-auto">
                <DataTable columns={columns} rows={configs} />
              </div>
            ) : (
              <EmptyState
                title="No pricing configurations"
                description="Create a rate card or seed PricingConfiguration rows in the backend."
              />
            )}
          </CardBody>
        </Card>
      ) : null}

      {!loading && !live ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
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
        <CardHeader
          title="Active promotions"
          description="Promo codes are managed in CMS. They are listed here for pricing ops visibility."
          action={
            <Link href="/cms">
              <Button size="sm" variant="secondary">
                Manage in CMS
              </Button>
            </Link>
          }
        />
        <CardBody className="space-y-2">
          {promos.length === 0 ? (
            <p className="text-sm text-muted">No promo codes loaded.</p>
          ) : (
            promos.map((promo) => (
              <div
                key={promo.id}
                className="flex items-center justify-between rounded-lg bg-ground px-3 py-2"
              >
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
        open={dialogOpen}
        onClose={() => {
          setCreating(false);
          setEditing(null);
          setDraft(null);
        }}
        title={creating ? "Create rate card" : "Edit rate card"}
        description={
          creating
            ? "New cards become available to the quote engine when active. Existing accepted quotes are never rewritten."
            : editing
              ? `${editing.vehicleCategory?.name ?? "Vehicle"} · ${editing.serviceCategory?.name ?? "Service"}`
              : undefined
        }
        className="max-w-3xl"
      >
        {draft ? (
          <div className="space-y-3">
            {creating ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Service category</label>
                  <Select
                    value={draft.serviceCategoryId}
                    onChange={(e) => setDraft({ ...draft, serviceCategoryId: e.target.value })}
                  >
                    {(catalog?.serviceCategories ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Vehicle category</label>
                  <Select
                    value={draft.vehicleCategoryId}
                    onChange={(e) => setDraft({ ...draft, vehicleCategoryId: e.target.value })}
                  >
                    {(catalog?.vehicleCategories ?? []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.code})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">City</label>
                <Select
                  value={draft.cityId}
                  onChange={(e) => setDraft({ ...draft, cityId: e.target.value })}
                >
                  {FLYT_CITY_IDS.map((id) => (
                    <option key={id} value={id}>
                      {FLYT_CITIES[id as FlytCityId].name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Zone (optional)</label>
                <Select
                  value={draft.zoneId}
                  onChange={(e) => setDraft({ ...draft, zoneId: e.target.value })}
                >
                  <option value="">City-wide / all zones</option>
                  {(catalog?.zones ?? [])
                    .filter((z) => !draft.cityId || z.cityId === draft.cityId)
                    .map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({z.code})
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Fare</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Base fare" value={draft.baseFare} onChange={(e) => setDraft({ ...draft, baseFare: e.target.value })} inputMode="decimal" />
              <Input label="Per km" value={draft.perKmRate} onChange={(e) => setDraft({ ...draft, perKmRate: e.target.value })} inputMode="decimal" />
              <Input label="Per minute" value={draft.perMinuteRate} onChange={(e) => setDraft({ ...draft, perMinuteRate: e.target.value })} inputMode="decimal" />
              <Input label="Minimum fare" value={draft.minimumFare} onChange={(e) => setDraft({ ...draft, minimumFare: e.target.value })} inputMode="decimal" />
              <Input label="Booking fee" value={draft.bookingFee} onChange={(e) => setDraft({ ...draft, bookingFee: e.target.value })} inputMode="decimal" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Waiting & cancellation</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Waiting / min" value={draft.waitingPerMinute} onChange={(e) => setDraft({ ...draft, waitingPerMinute: e.target.value })} inputMode="decimal" />
              <Input label="Free waiting (min)" value={draft.freeWaitingMinutes} onChange={(e) => setDraft({ ...draft, freeWaitingMinutes: e.target.value })} inputMode="numeric" />
              <Input label="Cancellation fee" value={draft.cancellationFee} onChange={(e) => setDraft({ ...draft, cancellationFee: e.target.value })} inputMode="decimal" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Surcharges & tax</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Night surcharge %" value={draft.nightSurchargePercent} onChange={(e) => setDraft({ ...draft, nightSurchargePercent: e.target.value })} inputMode="decimal" />
              <Input label="Night start (min from midnight)" value={draft.nightStartMinute} onChange={(e) => setDraft({ ...draft, nightStartMinute: e.target.value })} inputMode="numeric" />
              <Input label="Night end (min from midnight)" value={draft.nightEndMinute} onChange={(e) => setDraft({ ...draft, nightEndMinute: e.target.value })} inputMode="numeric" />
              <Input label="Airport surcharge" value={draft.airportSurcharge} onChange={(e) => setDraft({ ...draft, airportSurcharge: e.target.value })} inputMode="decimal" />
              <Input label="Tax %" value={draft.taxPercent} onChange={(e) => setDraft({ ...draft, taxPercent: e.target.value })} inputMode="decimal" />
              <Input label="Commission %" value={draft.commissionPercent} onChange={(e) => setDraft({ ...draft, commissionPercent: e.target.value })} inputMode="decimal" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Effective window</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Effective from" type="datetime-local" value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
              <Input label="Effective to" type="datetime-local" value={draft.effectiveTo} onChange={(e) => setDraft({ ...draft, effectiveTo: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
              />
              Active (available to quote engine)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                  setDraft(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={() => void saveDraft()} loading={saving}>
                {creating ? "Create" : "Save"}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(historyFor)}
        onClose={() => setHistoryFor(null)}
        title="Rate card history"
        description={
          historyFor
            ? `${historyFor.vehicleCategory?.name ?? "Vehicle"} · ${historyFor.serviceCategory?.name ?? "Service"}`
            : undefined
        }
        className="max-w-lg"
      >
        <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
          {history.length === 0 ? (
            <li className="text-muted">No audit entries yet.</li>
          ) : (
            history.map((h) => (
              <li key={h.id} className="rounded-lg border border-border p-2">
                <p className="font-medium">{h.action.replaceAll("_", " ")}</p>
                <p className="text-xs text-muted">
                  {h.actor?.admin
                    ? [h.actor.admin.firstName, h.actor.admin.lastName].filter(Boolean).join(" ")
                    : h.actor?.phone ?? "Admin"}{" "}
                  · {formatDateTime(h.createdAt)}
                </p>
              </li>
            ))
          )}
        </ul>
      </Dialog>
    </div>
  );
}
