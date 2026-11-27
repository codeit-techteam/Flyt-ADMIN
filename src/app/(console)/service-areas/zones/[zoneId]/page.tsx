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
import { ApiError } from "@/lib/api-client";
import { formatInr } from "@/lib/format";
import {
  activateServiceAreaZone,
  deactivateServiceAreaZone,
  deleteServiceAreaZone,
  duplicateServiceAreaZone,
  fetchServiceAreaZone,
  fetchZonePerformance,
  resumeServiceAreaZone,
  suspendServiceAreaZone,
  updateServiceAreaZone,
  updateZoneAvailability,
  updateZoneGeometry,
  type ServiceAreaZone,
} from "@/services/service-areas-admin";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

const TABS = [
  "Overview",
  "Map & Boundaries",
  "Service Availability",
  "Vehicle Categories",
  "Ride Modes",
  "Operating Hours",
  "Performance",
] as const;

type Tab = (typeof TABS)[number];

function asPolygon(value: unknown): GeoJsonPolygon | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as { type?: string; coordinates?: number[][][] };
  if (obj.type !== "Polygon" || !Array.isArray(obj.coordinates)) return null;
  return { type: "Polygon", coordinates: obj.coordinates };
}

export default function ServiceAreaZoneDetailPage() {
  const params = useParams<{ zoneId: string }>();
  const zoneId = params.zoneId;
  const { push } = useToast();

  const [tab, setTab] = useState<Tab>("Overview");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zone, setZone] = useState<ServiceAreaZone | null>(null);
  const [performance, setPerformance] = useState<Awaited<
    ReturnType<typeof fetchZonePerformance>
  > | null>(null);
  const [draftPolygon, setDraftPolygon] = useState<GeoJsonPolygon | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [hoursJson, setHoursJson] = useState("{\n  \"intervals\": []\n}");
  const [categoriesText, setCategoriesText] = useState("");
  const [modesText, setModesText] = useState("STANDARD,SHE,SILVER");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [z, perf] = await Promise.all([
        fetchServiceAreaZone(zoneId),
        fetchZonePerformance(zoneId).catch(() => null),
      ]);
      setZone(z);
      setPerformance(perf);
      setDraftPolygon(asPolygon(z.boundaryGeoJson));
      setEditName(z.name);
      setEditDescription(z.description ?? "");
      setHoursJson(
        z.operatingHours
          ? JSON.stringify(z.operatingHours, null, 2)
          : '{\n  "intervals": []\n}',
      );
      setCategoriesText((z.supportedCategories ?? []).join(","));
      setModesText((z.supportedModes ?? ["STANDARD", "SHE", "SILVER"]).join(","));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load zone");
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    void load();
  }, [load]);

  const center = useMemo(() => {
    if (zone?.centerLat != null && zone.centerLng != null) {
      return { lat: zone.centerLat, lng: zone.centerLng };
    }
    return undefined;
  }, [zone]);

  async function saveOverview() {
    if (!zone) return;
    setSaving(true);
    try {
      await updateServiceAreaZone(zone.id, {
        name: editName.trim(),
        description: editDescription.trim() || null,
      });
      push("Zone updated", "success");
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveGeometry() {
    if (!zone || !draftPolygon) {
      push("Draw a polygon before saving", "error");
      return;
    }
    setSaving(true);
    try {
      await updateZoneGeometry(zone.id, draftPolygon);
      push("Boundary saved", "success");
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Geometry save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveAvailability(patch: Record<string, unknown>) {
    if (!zone) return;
    setSaving(true);
    try {
      await updateZoneAvailability(zone.id, patch);
      push("Availability updated", "success");
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Availability update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveHoursAndPolicies() {
    if (!zone) return;
    setSaving(true);
    try {
      let operatingHours: unknown = null;
      try {
        operatingHours = JSON.parse(hoursJson);
      } catch {
        push("Operating hours must be valid JSON", "error");
        setSaving(false);
        return;
      }
      const supportedCategories = categoriesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const supportedModes = modesText
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      await updateServiceAreaZone(zone.id, {
        operatingHours,
        supportedCategories: supportedCategories.length ? supportedCategories : null,
        supportedModes: supportedModes.length ? supportedModes : null,
      });
      push("Zone configuration saved", "success");
      await load();
    } catch (err) {
      push(err instanceof ApiError ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !zone) {
    return (
      <Card>
        <CardBody className="flex items-center justify-between gap-3">
          <p className="text-sm text-danger">{error ?? "Zone not found"}</p>
          <div className="flex gap-2">
            <Link href="/service-areas">
              <Button size="sm" variant="outline">
                Back
              </Button>
            </Link>
            <Button size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted" aria-label="Breadcrumb">
        <Link href="/service-areas" className="hover:text-ink">
          Service Areas
        </Link>
        <span aria-hidden>/</span>
        <span className="font-medium text-ink">{zone.name}</span>
      </nav>

      <PageHeader
        title={zone.name}
        description={`${zone.code} · ${zone.city}${zone.areaSqKm != null ? ` · ${zone.areaSqKm.toFixed(1)} km²` : ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge
              tone={
                zone.status === "ACTIVE"
                  ? "success"
                  : zone.status === "TEMPORARILY_SUSPENDED"
                    ? "warning"
                    : "neutral"
              }
            >
              {zone.status.replaceAll("_", " ")}
            </Badge>
            {zone.status !== "ACTIVE" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void activateServiceAreaZone(zone.id).then(load)}
              >
                Activate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() =>
                  void suspendServiceAreaZone(zone.id, "Suspended from zone detail").then(load)
                }
              >
                Suspend
              </Button>
            )}
            {zone.status === "TEMPORARILY_SUSPENDED" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void resumeServiceAreaZone(zone.id).then(load)}
              >
                Resume
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() =>
                void duplicateServiceAreaZone(zone.id)
                  .then((z) => {
                    push("Zone duplicated", "success");
                    window.location.href = `/service-areas/zones/${z.id}`;
                  })
                  .catch((err) =>
                    push(err instanceof ApiError ? err.message : "Duplicate failed", "error"),
                  )
              }
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1 border-b border-border pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === t
                ? "bg-flyt-purple-soft text-flyt-purple"
                : "text-muted hover:bg-ground hover:text-ink"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" ? (
        <Card>
          <CardHeader title="Overview" description="Core zone metadata" />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Active rides" value={String(zone.activeRides ?? 0)} />
              <Metric label="Searching" value={String(zone.searchingRides ?? 0)} />
              <Metric label="Completed today" value={String(zone.completedRidesToday ?? 0)} />
              <Metric
                label="Geometry"
                value={zone.hasGeometry ? "Configured" : "Missing"}
              />
            </div>
            <Input label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Input
              label="Description"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button disabled={saving} onClick={() => void saveOverview()}>
                Save overview
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {tab === "Map & Boundaries" ? (
        <Card>
          <CardHeader
            title="Map & boundaries"
            description="Draw or edit the PostGIS-backed zone polygon"
          />
          <CardBody className="space-y-3">
            <ZonePolygonEditor
              initial={draftPolygon}
              center={center}
              onChange={setDraftPolygon}
            />
            <div className="flex justify-end gap-2">
              <Button disabled={saving} onClick={() => void saveGeometry()}>
                Save boundary
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {tab === "Service Availability" ? (
        <Card>
          <CardHeader title="Service availability" description="Booking and dispatch controls" />
          <CardBody className="space-y-3">
            <ToggleRow
              label="Accepting customer bookings"
              checked={zone.acceptingBookings}
              onChange={(v) => void saveAvailability({ acceptingBookings: v })}
            />
            <ToggleRow
              label="Dispatch enabled"
              checked={zone.dispatchEnabled}
              onChange={(v) => void saveAvailability({ dispatchEnabled: v })}
            />
            <ToggleRow
              label="Scheduled rides enabled"
              checked={zone.scheduledRidesEnabled}
              onChange={(v) => void saveAvailability({ scheduledRidesEnabled: v })}
            />
            {zone.restrictionReason ? (
              <p className="rounded-xl border border-amber-200 bg-warning-soft px-3 py-2 text-sm text-warning">
                Restriction: {zone.restrictionReason}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void deactivateServiceAreaZone(zone.id).then(load)}
              >
                Disable zone
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() =>
                  void saveAvailability({
                    restrictionReason: "Temporary ops restriction",
                    restrictionStartsAt: new Date().toISOString(),
                    restrictionEndsAt: new Date(Date.now() + 4 * 3600_000).toISOString(),
                    acceptingBookings: false,
                  })
                }
              >
                4h temporary restriction
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {tab === "Vehicle Categories" || tab === "Ride Modes" || tab === "Operating Hours" ? (
        <Card>
          <CardHeader
            title="Categories, modes & hours"
            description="Leave categories empty to inherit city defaults. Modes should include STANDARD."
          />
          <CardBody className="space-y-3">
            <Input
              label="Supported category codes (comma-separated)"
              value={categoriesText}
              onChange={(e) => setCategoriesText(e.target.value)}
              placeholder="AUTO,BIKE,CAB_MINI"
            />
            <Input
              label="Supported modes (comma-separated)"
              value={modesText}
              onChange={(e) => setModesText(e.target.value)}
              placeholder="STANDARD,SHE,SILVER"
            />
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">
                Operating hours JSON
              </span>
              <textarea
                value={hoursJson}
                onChange={(e) => setHoursJson(e.target.value)}
                rows={10}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-flyt-purple focus:ring-2 focus:ring-flyt-purple/15"
              />
            </label>
            <div className="flex justify-end">
              <Button disabled={saving} onClick={() => void saveHoursAndPolicies()}>
                Save configuration
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {tab === "Performance" ? (
        <Card>
          <CardHeader title="Zone performance" description="Live metrics from ride data" />
          <CardBody>
            {!performance ? (
              <p className="text-sm text-muted">Performance data unavailable.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Metric label="Total rides" value={String(performance.totalRides)} />
                <Metric label="Completed" value={String(performance.completedRides)} />
                <Metric label="Cancelled" value={String(performance.cancelledRides)} />
                <Metric label="Active" value={String(performance.activeRides)} />
                <Metric label="Searching" value={String(performance.searchingRides)} />
                <Metric
                  label="Completion rate"
                  value={
                    performance.completionRate == null
                      ? "—"
                      : `${Math.round(performance.completionRate * 100)}%`
                  }
                />
                <Metric
                  label="Cancellation rate"
                  value={
                    performance.cancellationRate == null
                      ? "—"
                      : `${Math.round(performance.cancellationRate * 100)}%`
                  }
                />
                <Metric
                  label="Gross booking"
                  value={formatInr(performance.grossBookingValue)}
                />
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <Link href={`/analytics/zones/${zone.id}`}>
                <Button size="sm" variant="outline">
                  Open analytics report
                </Button>
              </Link>
              <Link href="/live-operations">
                <Button size="sm" variant="outline">
                  Live Operations
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      ) : null}

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete zone?"
        description="Only allowed when there are no active rides and no pricing/surge references."
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void deleteServiceAreaZone(zone.id)
                .then(() => {
                  push("Zone deleted", "success");
                  window.location.href = "/service-areas";
                })
                .catch((err) => {
                  push(err instanceof ApiError ? err.message : "Delete failed", "error");
                  setSaving(false);
                });
            }}
          >
            Delete permanently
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

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5">
      <p className="text-sm font-medium text-ink">{label}</p>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition ${
          checked ? "bg-flyt-purple" : "bg-border"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
            checked ? "left-5" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}
