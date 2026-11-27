"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ZonePolygonEditor, type GeoJsonPolygon } from "@/components/service-areas/ZonePolygonEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { ALL_CITIES_ID } from "@/config/cities";
import { env } from "@/config/env";
import { useOpsCity } from "@/lib/ops-city-context";
import { formatInr } from "@/lib/format";
import { ApiError } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import {
  activateServiceAreaCity,
  activateServiceAreaZone,
  createServiceAreaCity,
  createServiceAreaZone,
  deactivateServiceAreaCity,
  deactivateServiceAreaZone,
  downloadTextFile,
  exportServiceAreasConfigCsv,
  fetchConfigurationWarnings,
  fetchServiceAreaAuditLogs,
  fetchServiceAreasOverview,
  fetchServiceAreaZones,
  resumeServiceAreaZone,
  suspendServiceAreaCity,
  suspendServiceAreaZone,
  type ConfigWarning,
  type ServiceAreasOverview,
  type ServiceAreaZone,
  type ServiceZoneStatus,
} from "@/services/service-areas-admin";
import {
  getServiceAreaOverview,
  listZoneRows,
  type ZoneListRow,
} from "@/services/service-areas";
import {
  AlertTriangle,
  Bike,
  Car,
  FlaskConical,
  MapPinned,
  Plus,
  RefreshCw,
  Download,
  Shield,
  Sparkles,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const ZONE_STATUS_TONE: Record<string, "success" | "warning" | "neutral" | "danger" | "info"> = {
  ACTIVE: "success",
  INACTIVE: "neutral",
  COMING_SOON: "info",
  TEMPORARILY_SUSPENDED: "warning",
  MAINTENANCE: "warning",
  active: "success",
  paused: "warning",
  planned: "neutral",
};

function cityStatusTone(status: string) {
  if (status === "ACTIVE") return "success" as const;
  if (status === "TEMPORARILY_SUSPENDED") return "warning" as const;
  if (status === "COMING_SOON") return "info" as const;
  return "neutral" as const;
}

export default function ServiceAreasPage() {
  const { cityId, label: cityLabel } = useOpsCity();
  const { push } = useToast();
  const live = getDataMode() === "live" && !env.demoMode;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<ServiceAreasOverview | null>(null);
  const [zones, setZones] = useState<ServiceAreaZone[]>([]);
  const [demoRows, setDemoRows] = useState<ZoneListRow[]>([]);
  const [isDemo, setIsDemo] = useState(!live);
  const [warnings, setWarnings] = useState<ConfigWarning[]>([]);
  const [audit, setAudit] = useState<
    Array<{ id: string; action: string; entityType: string; createdAt: string }>
  >([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<ServiceZoneStatus | "">("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [cityDialogOpen, setCityDialogOpen] = useState(false);
  const [zoneDialogOpen, setZoneDialogOpen] = useState(false);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => Promise<unknown>;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const [cityForm, setCityForm] = useState({
    code: "",
    name: "",
    state: "",
    latitude: "17.385",
    longitude: "78.4867",
    radiusKm: "60",
  });
  const [zoneForm, setZoneForm] = useState<{
    code: string;
    name: string;
    cityId: string;
    description: string;
  }>({
    code: "",
    name: "",
    cityId: cityId === ALL_CITIES_ID ? "hyderabad" : String(cityId),
    description: "",
  });
  const [draftPolygon, setDraftPolygon] = useState<GeoJsonPolygon | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!live) {
        const [, zoneList] = await Promise.all([
          getServiceAreaOverview({ cityId }),
          listZoneRows({ cityId, preset: "today" }),
        ]);
        setIsDemo(true);
        setOverview(null);
        setDemoRows(zoneList.rows);
        setZones([]);
        setWarnings([]);
        setAudit([]);
        return;
      }

      const selectedCity = cityId === ALL_CITIES_ID ? undefined : cityId;
      const [ov, zoneList, validation, logs] = await Promise.all([
        fetchServiceAreasOverview(),
        fetchServiceAreaZones({
          cityId: selectedCity,
          status: statusFilter || undefined,
          search: q.trim() || undefined,
          page,
          limit: 24,
        }),
        fetchConfigurationWarnings().catch(() => ({ warnings: [] as ConfigWarning[] })),
        fetchServiceAreaAuditLogs(1, 8).catch(() => ({ items: [] })),
      ]);
      setIsDemo(false);
      setOverview(ov);
      setZones(zoneList.items);
      setTotalPages(zoneList.pagination.totalPages);
      setWarnings(validation.warnings ?? []);
      setAudit(
        logs.items.map((i) => ({
          id: i.id,
          action: i.action,
          entityType: i.entityType,
          createdAt: i.createdAt,
        })),
      );
      setDemoRows([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load service areas");
    } finally {
      setLoading(false);
    }
  }, [live, cityId, statusFilter, q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (cityId !== ALL_CITIES_ID) {
      setZoneForm((f) => ({ ...f, cityId: String(cityId) }));
    }
  }, [cityId]);

  const filteredDemo = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return demoRows;
    return demoRows.filter(
      (r) => r.name.toLowerCase().includes(needle) || String(r.id).includes(needle),
    );
  }, [demoRows, q]);

  const totals = overview?.totals;
  const selectedCityMeta = overview?.cities.find((c) => c.id === cityId);

  async function runConfirm(action: () => Promise<unknown>) {
    setSaving(true);
    try {
      await action();
      push("Updated", "success");
      setConfirm(null);
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Action failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateCity() {
    setSaving(true);
    try {
      await createServiceAreaCity({
        code: cityForm.code.trim().toUpperCase(),
        name: cityForm.name.trim(),
        state: cityForm.state.trim(),
        latitude: Number(cityForm.latitude),
        longitude: Number(cityForm.longitude),
        radiusKm: Number(cityForm.radiusKm),
        status: "COMING_SOON",
      });
      push("City created", "success");
      setCityDialogOpen(false);
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Could not create city", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateZone() {
    setSaving(true);
    try {
      await createServiceAreaZone({
        code: zoneForm.code.trim().toUpperCase(),
        name: zoneForm.name.trim(),
        cityId: zoneForm.cityId,
        description: zoneForm.description.trim() || undefined,
        status: "COMING_SOON",
        boundaryGeoJson: draftPolygon ?? undefined,
      });
      push("Zone created", "success");
      setZoneDialogOpen(false);
      setDraftPolygon(null);
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Could not create zone", "error");
    } finally {
      setSaving(false);
    }
  }

  function handleExport() {
    if (!overview) {
      push("Nothing to export", "info");
      return;
    }
    const csv = exportServiceAreasConfigCsv(overview.cities, zones);
    downloadTextFile(`flyt-service-areas-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    push("Configuration exported", "success");
  }

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted" aria-label="Breadcrumb">
        <span>Admin</span>
        <span aria-hidden>/</span>
        <span className="font-medium text-ink">Service Areas</span>
      </nav>

      <PageHeader
        title="Service Areas"
        description="Manage FLYT operating cities, geographic service coverage, operational zones, vehicle categories, service availability, and zone-level policies."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button size="sm" variant="outline" onClick={handleExport} disabled={!live}>
              <Download className="h-3.5 w-3.5" />
              Export Configuration
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!live}
              onClick={() => setCityDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add City
            </Button>
            <Button size="sm" disabled={!live} onClick={() => setZoneDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Zone
            </Button>
          </div>
        }
      />

      {isDemo ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
          <FlaskConical className="h-3.5 w-3.5 shrink-0" />
          DEMO DATA — connect the live API to manage cities, zones, and polygons.
        </div>
      ) : null}

      {error ? (
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <p className="text-sm text-danger">{error}</p>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          {totals ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
              <Metric label="Cities" value={String(totals.cities)} />
              <Metric label="Active cities" value={String(totals.activeCities)} />
              <Metric label="Zones" value={String(totals.zones)} />
              <Metric label="Active zones" value={String(totals.activeZones)} />
              <Metric label="Accepting rides" value={String(totals.acceptingRides)} />
              <Metric label="Suspended" value={String(totals.temporarilySuspended)} />
            </div>
          ) : null}

          <Card className="ring-1 ring-flyt-purple/20">
            <CardHeader
              title={
                cityId === ALL_CITIES_ID
                  ? "All configured cities"
                  : selectedCityMeta
                    ? `${selectedCityMeta.name}, ${selectedCityMeta.state}, ${selectedCityMeta.country}`
                    : cityLabel
              }
              description={
                selectedCityMeta
                  ? `Timezone ${selectedCityMeta.timezone} · ${selectedCityMeta.currency} · radius ${selectedCityMeta.radiusKm} km`
                  : "Ops filter drives the zone list below"
              }
              action={
                selectedCityMeta ? (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Badge tone={cityStatusTone(selectedCityMeta.status)}>
                      {selectedCityMeta.status.replaceAll("_", " ")}
                    </Badge>
                    {live ? (
                      <>
                        {selectedCityMeta.status !== "ACTIVE" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setConfirm({
                                title: "Activate city?",
                                description:
                                  "Requires at least one active zone and eligible vehicle categories. Active rides are unaffected.",
                                action: () => activateServiceAreaCity(selectedCityMeta.id),
                              })
                            }
                          >
                            Activate
                          </Button>
                        ) : null}
                        {selectedCityMeta.status === "ACTIVE" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setConfirm({
                                title: "Suspend city?",
                                description:
                                  "New bookings will be blocked. Operation fails if active rides exist.",
                                action: () =>
                                  suspendServiceAreaCity(
                                    selectedCityMeta.id,
                                    "Suspended from Service Areas console",
                                  ),
                              })
                            }
                          >
                            Suspend
                          </Button>
                        ) : null}
                        {selectedCityMeta.status !== "INACTIVE" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setConfirm({
                                title: "Deactivate city?",
                                description:
                                  "City will stop accepting service. Blocked if active rides remain.",
                                action: () =>
                                  deactivateServiceAreaCity(
                                    selectedCityMeta.id,
                                    "Deactivated from Service Areas console",
                                  ),
                              })
                            }
                          >
                            Deactivate
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ) : (
                  <Badge tone="success">Active</Badge>
                )
              }
            />
            <CardBody className="flex flex-wrap gap-2">
              <Link href="#zone-performance">
                <Button size="sm">
                  <Settings2 className="h-3.5 w-3.5" />
                  Manage zones
                </Button>
              </Link>
              <Link href="/analytics">
                <Button size="sm" variant="outline">
                  Zone reports
                </Button>
              </Link>
              <Link href="/live-operations">
                <Button size="sm" variant="outline">
                  Live Operations
                </Button>
              </Link>
              <Link href="/heatmap">
                <Button size="sm" variant="outline">
                  Live HeatMap
                </Button>
              </Link>
            </CardBody>
          </Card>

          {warnings.length > 0 ? (
            <Card>
              <CardHeader
                title="Configuration warnings"
                description={`${warnings.filter((w) => w.severity === "error").length} errors · ${warnings.length} total`}
              />
              <CardBody className="space-y-2">
                {warnings.slice(0, 8).map((w) => (
                  <div
                    key={`${w.code}-${w.zoneId ?? w.cityId ?? w.description}`}
                    className="flex items-start gap-2 rounded-xl border border-border px-3 py-2.5"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        w.severity === "error" ? "text-danger" : "text-warning"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{w.description}</p>
                      <p className="text-xs text-muted">{w.recommendedAction}</p>
                    </div>
                    {w.fixPath ? (
                      <Link href={w.fixPath} className="text-xs font-semibold text-flyt-purple">
                        Fix
                      </Link>
                    ) : null}
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}

          <section className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader
                title="Vehicle categories"
                description="Canonical categories from the backend VehicleCategory table."
              />
              <CardBody className="space-y-3">
                {(overview?.vehicleCategories ?? []).map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-ground/40 px-3 py-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-flyt-purple-soft text-flyt-purple">
                        {cat.code.toLowerCase().includes("bike") ? (
                          <Bike className="h-4 w-4" />
                        ) : (
                          <Car className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink">{cat.name}</p>
                        <p className="font-mono text-[11px] text-muted">{cat.code}</p>
                        <p className="mt-1 text-[11px] text-muted">Capacity {cat.capacity}</p>
                      </div>
                    </div>
                    <Badge tone={cat.isActive ? "success" : "neutral"}>
                      {cat.isActive ? "Enabled" : "Disabled"}
                    </Badge>
                  </div>
                ))}
                {!overview?.vehicleCategories?.length ? (
                  <p className="text-sm text-muted">
                    {isDemo
                      ? "Demo mode shows static categories on the legacy view."
                      : "No vehicle categories returned."}
                  </p>
                ) : null}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Supported modes & policies"
                description="Rider experience and Pilot dispatch preferences — eligibility is backend-enforced."
              />
              <CardBody className="space-y-3">
                {(overview?.modes ?? []).map((mode) => (
                  <div
                    key={mode.id}
                    className="rounded-xl border border-border bg-ground/40 px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {mode.id === "SHE" ? (
                          <Shield className="h-4 w-4 text-flyt-purple" />
                        ) : mode.id === "SILVER" ? (
                          <Sparkles className="h-4 w-4 text-flyt-purple" />
                        ) : (
                          <MapPinned className="h-4 w-4 text-flyt-purple" />
                        )}
                        <p className="text-sm font-semibold text-ink">{mode.label}</p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        {mode.customerSupported ? <Badge tone="brand">Customer</Badge> : null}
                        {mode.pilotDispatchSupported ? (
                          <Badge tone="info">Pilot dispatch</Badge>
                        ) : (
                          <Badge tone="neutral">No Pilot dispatch</Badge>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">{mode.description}</p>
                  </div>
                ))}
              </CardBody>
            </Card>
          </section>

          <section id="zone-performance" className="scroll-mt-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-ink">Operational zones</h2>
                <p className="mt-1 text-sm text-muted">
                  {live
                    ? `${zones.length} zones loaded · server-side pagination`
                    : `${filteredDemo.length} demo zones`}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-end lg:w-auto">
                <label className="block w-full sm:w-56">
                  <span className="mb-1 block text-xs font-semibold text-muted">Search</span>
                  <input
                    value={q}
                    onChange={(e) => {
                      setPage(1);
                      setQ(e.target.value);
                    }}
                    placeholder="Zone name or code…"
                    className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none transition focus:border-flyt-purple focus:ring-2 focus:ring-flyt-purple/15"
                  />
                </label>
                {live ? (
                  <label className="block w-full sm:w-44">
                    <span className="mb-1 block text-xs font-semibold text-muted">Status</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setPage(1);
                        setStatusFilter(e.target.value as ServiceZoneStatus | "");
                      }}
                      className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                    >
                      <option value="">All</option>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="COMING_SOON">Coming soon</option>
                      <option value="TEMPORARILY_SUSPENDED">Suspended</option>
                      <option value="MAINTENANCE">Maintenance</option>
                    </select>
                  </label>
                ) : null}
              </div>
            </div>

            {live ? (
              zones.length === 0 ? (
                <Card>
                  <CardBody>
                    <p className="text-sm text-muted">
                      {cityId === ALL_CITIES_ID
                        ? "Select a city in the ops filter, or create the first zone."
                        : "No zones configured for this selection yet."}
                    </p>
                  </CardBody>
                </Card>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-ground/60 text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Zone</th>
                        <th className="px-3 py-2.5 font-semibold">City</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-3 py-2.5 font-semibold">Availability</th>
                        <th className="px-3 py-2.5 font-semibold">Active rides</th>
                        <th className="px-3 py-2.5 font-semibold">Updated</th>
                        <th className="px-3 py-2.5 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zones.map((zone) => (
                        <tr key={zone.id} className="border-t border-border">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-ink">{zone.name}</p>
                            <p className="font-mono text-[11px] text-muted">{zone.code}</p>
                          </td>
                          <td className="px-3 py-2.5 text-muted">{zone.city}</td>
                          <td className="px-3 py-2.5">
                            <Badge tone={ZONE_STATUS_TONE[zone.status] ?? "neutral"}>
                              {zone.status.replaceAll("_", " ")}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-muted">
                            {zone.acceptingBookings ? "Accepting" : "Paused"}
                            {!zone.hasGeometry ? " · no polygon" : ""}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">{zone.activeRides ?? 0}</td>
                          <td className="px-3 py-2.5 text-xs text-muted">
                            {new Date(zone.updatedAt).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              <Link href={`/service-areas/zones/${zone.id}`}>
                                <Button size="sm" variant="outline">
                                  View
                                </Button>
                              </Link>
                              {zone.status !== "ACTIVE" ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setConfirm({
                                      title: `Activate ${zone.name}?`,
                                      description: "Requires a saved polygon boundary.",
                                      action: () => activateServiceAreaZone(zone.id),
                                    })
                                  }
                                >
                                  Enable
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setConfirm({
                                      title: `Suspend ${zone.name}?`,
                                      description: "Stops new bookings in this zone.",
                                      action: () =>
                                        suspendServiceAreaZone(zone.id, "Suspended from console"),
                                    })
                                  }
                                >
                                  Suspend
                                </Button>
                              )}
                              {zone.status === "TEMPORARILY_SUSPENDED" ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setConfirm({
                                      title: `Resume ${zone.name}?`,
                                      description: "Zone will accept bookings again if city is active.",
                                      action: () => resumeServiceAreaZone(zone.id),
                                    })
                                  }
                                >
                                  Resume
                                </Button>
                              ) : null}
                              {zone.status === "ACTIVE" ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setConfirm({
                                      title: `Disable ${zone.name}?`,
                                      description: "Blocked if active rides exist.",
                                      action: () => deactivateServiceAreaZone(zone.id),
                                    })
                                  }
                                >
                                  Disable
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredDemo.length === 0 ? (
              <Card>
                <CardBody>
                  <p className="text-sm text-muted">No demo zones for this selection.</p>
                </CardBody>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filteredDemo.map((zone) => (
                  <Card key={zone.id}>
                    <CardBody className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">{zone.name}</p>
                          <p className="font-mono text-[11px] text-muted">{zone.id}</p>
                        </div>
                        <Badge tone={ZONE_STATUS_TONE[zone.status] ?? "neutral"}>
                          {zone.status}
                        </Badge>
                      </div>
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <Stat label="Online" value={String(zone.onlinePilots)} />
                        <Stat label="Rides" value={zone.totalRides.toLocaleString("en-IN")} />
                        <Stat
                          label="GBV"
                          value={formatInr(zone.grossBookingValueInr)}
                          className="col-span-2"
                        />
                      </dl>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}

            {live && totalPages > 1 ? (
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted">
                  Page {page} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </section>

          {audit.length > 0 ? (
            <Card>
              <CardHeader title="Recent configuration activity" description="Service area audit trail" />
              <CardBody className="space-y-2">
                {audit.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-ink">{row.action.replaceAll("_", " ")}</p>
                      <p className="text-xs text-muted">{row.entityType}</p>
                    </div>
                    <p className="text-xs text-muted">
                      {new Date(row.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}
        </>
      )}

      <Dialog
        open={cityDialogOpen}
        onClose={() => setCityDialogOpen(false)}
        title="Add city"
        description="Creates an OperatingCity record. Activate only after zones and categories are ready."
        className="max-w-xl"
      >
        <div className="space-y-3">
          <Input
            label="Code"
            value={cityForm.code}
            onChange={(e) => setCityForm({ ...cityForm, code: e.target.value })}
            placeholder="HYD"
          />
          <Input
            label="Name"
            value={cityForm.name}
            onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })}
            placeholder="Hyderabad"
          />
          <Input
            label="State"
            value={cityForm.state}
            onChange={(e) => setCityForm({ ...cityForm, state: e.target.value })}
            placeholder="Telangana"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              value={cityForm.latitude}
              onChange={(e) => setCityForm({ ...cityForm, latitude: e.target.value })}
            />
            <Input
              label="Longitude"
              value={cityForm.longitude}
              onChange={(e) => setCityForm({ ...cityForm, longitude: e.target.value })}
            />
          </div>
          <Input
            label="Radius (km)"
            value={cityForm.radiusKm}
            onChange={(e) => setCityForm({ ...cityForm, radiusKm: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCityDialogOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void handleCreateCity()}>
              {saving ? "Saving…" : "Create city"}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={zoneDialogOpen}
        onClose={() => setZoneDialogOpen(false)}
        title="Add zone"
        description="Create an operational zone. Draw a polygon now or add geometry later."
        className="max-w-3xl"
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code"
              value={zoneForm.code}
              onChange={(e) => setZoneForm({ ...zoneForm, code: e.target.value })}
              placeholder="HYD_HITEC"
            />
            <Input
              label="Name"
              value={zoneForm.name}
              onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
              placeholder="HITEC City"
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">City</span>
            <select
              className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
              value={zoneForm.cityId}
              onChange={(e) => setZoneForm({ ...zoneForm, cityId: e.target.value })}
            >
              {(overview?.cities ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Description"
            value={zoneForm.description}
            onChange={(e) => setZoneForm({ ...zoneForm, description: e.target.value })}
          />
          <ZonePolygonEditor
            initial={draftPolygon}
            center={
              overview?.cities.find((c) => c.id === zoneForm.cityId)
                ? {
                    lat: overview.cities.find((c) => c.id === zoneForm.cityId)!.latitude,
                    lng: overview.cities.find((c) => c.id === zoneForm.cityId)!.longitude,
                  }
                : undefined
            }
            onChange={setDraftPolygon}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setZoneDialogOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void handleCreateZone()}>
              {saving ? "Saving…" : "Create zone"}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        description={confirm?.description}
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={() => confirm && void runConfirm(confirm.action)}
          >
            {saving ? "Working…" : "Confirm"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-ground/50 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}
