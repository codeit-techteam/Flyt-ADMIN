"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-client";
import {
  ADMIN_SOCKET_EVENTS,
  subscribeAdminEvents,
  subscribeAdminHeatmap,
} from "@/lib/admin-socket";
import {
  DEMAND_WINDOW_PRESETS,
  FRESHNESS_PRESETS,
  HEATMAP_FIELD_LABELS,
  buildHeatmapPatch,
  classifyReferencePressure,
  formatPatchValue,
  patchIsImpactful,
  resolutionDescription,
  validateHeatmapDraft,
  type HeatmapDraftField,
} from "@/lib/heatmap-config-form";
import { opsCityQueryValue, useOpsCity } from "@/lib/ops-city-context";
import {
  getHeatmapConfigHistory,
  getHeatmapConfigView,
  isHeatmapLive,
  listHeatmapZones,
  listServiceCategories,
  previewHeatmapConfig,
  resetHeatmapConfigScope,
  rollbackHeatmapConfig,
  saveHeatmapConfig,
  type HeatmapConfigHistoryItem,
  type HeatmapConfigScopeName,
  type HeatmapConfigValues,
  type HeatmapConfigView,
  type HeatmapIntensity,
  type HeatmapZone,
  type ServiceCategoryOption,
} from "@/services/heatmap";
import { FlaskConical, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

const SCOPES: Array<{ id: HeatmapConfigScopeName; label: string }> = [
  { id: "GLOBAL", label: "Global Default" },
  { id: "CITY", label: "City" },
  { id: "ZONE", label: "Zone" },
  { id: "CATEGORY", label: "Ride Category" },
];

const FARE_WARNING =
  "HeatMap configuration controls demand visualization and operational insights. It does not directly change customer fares or surge pricing.";

export default function HeatmapConfigurationPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading configuration…</p>}>
      <HeatmapConfigurationInner />
    </Suspense>
  );
}

function HeatmapConfigurationInner() {
  const { cityId: opsCity, cities } = useOpsCity();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { push: toast } = useToast();
  const live = isHeatmapLive();

  const scope = (searchParams.get("scope") as HeatmapConfigScopeName | null) ??
    (searchParams.get("cityId") ? "CITY" : "GLOBAL");
  const cityId =
    searchParams.get("cityId") ?? opsCityQueryValue(opsCity) ?? cities[0]?.id ?? "";
  const zoneId = searchParams.get("zoneId") ?? "";
  const categoryId = searchParams.get("categoryId") ?? "";

  const [view, setView] = useState<HeatmapConfigView | null>(null);
  const [draft, setDraft] = useState<HeatmapConfigValues | null>(null);
  const [zones, setZones] = useState<HeatmapZone[]>([]);
  const [categories, setCategories] = useState<ServiceCategoryOption[]>([]);
  const [history, setHistory] = useState<HeatmapConfigHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">("idle");
  const [conflict, setConflict] = useState(false);
  const [cleared, setCleared] = useState<Set<HeatmapDraftField>>(new Set());
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [previewSupply, setPreviewSupply] = useState<HeatmapConfigView["supply"]>(null);

  const patch = useMemo(() => {
    if (!draft || !view) return {};
    const next = buildHeatmapPatch(draft, normalizeValues(view.effective), normalizeValues(view.inherited));
    const inherited = normalizeValues(view.inherited);
    for (const field of cleared) {
      const draftValue = draft[field];
      const inheritedValue = inherited[field];
      const same =
        typeof draftValue === "number" && typeof inheritedValue === "number"
          ? Math.abs(draftValue - inheritedValue) < 1e-6
          : draftValue === inheritedValue;
      if (same && view.fields[field]?.overriddenHere) next[field] = null;
    }
    return next;
  }, [draft, view, cleared]);
  const dirty = Object.keys(patch).length > 0;
  const validationError = draft ? validateHeatmapDraft(draft) : null;
  const readOnly = !live || view?.access === "read";

  const replaceQuery = (patchQuery: Record<string, string | null>) => {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patchQuery)) {
      if (!value) sp.delete(key);
      else sp.set(key, value);
    }
    const next = `/heatmap/configuration?${sp.toString()}`;
    if (dirty) {
      setPendingQuery(next);
      return;
    }
    router.replace(next);
  };

  useEffect(() => {
    let cancelled = false;
    listServiceCategories()
      .then((rows) => {
        if (!cancelled) setCategories(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cityId || !live) {
      setZones([]);
      return;
    }
    let cancelled = false;
    listHeatmapZones(cityId)
      .then((rows) => {
        if (!cancelled) setZones(rows);
      })
      .catch(() => {
        if (!cancelled) setZones([]);
      });
    return () => {
      cancelled = true;
    };
  }, [cityId, live]);

  useEffect(() => {
    if (scope !== "GLOBAL" && !cityId) return;
    if (scope === "ZONE" && !zoneId) {
      setLoading(false);
      setView(null);
      setError("Select a zone to edit its override.");
      return;
    }
    if (scope === "CATEGORY" && !categoryId) {
      setLoading(false);
      setView(null);
      setError("Select a ride category to edit its override.");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const request = {
      scope,
      cityId: scope === "GLOBAL" ? null : cityId,
      zoneId: scope === "ZONE" || (scope === "CATEGORY" && zoneId) ? zoneId : null,
      categoryId: scope === "CATEGORY" ? categoryId : null,
    };
    Promise.all([getHeatmapConfigView(request), getHeatmapConfigHistory(request)])
      .then(([next, audit]) => {
        if (cancelled) return;
        if (!next) {
          setView(null);
          setDraft(null);
          setHistory([]);
          setError(null);
          return;
        }
        const values = normalizeValues(next.effective);
        setView({ ...next, effective: values, inherited: normalizeValues(next.inherited) });
        setDraft(values);
        setHistory(audit.items);
        setConflict(false);
        setCleared(new Set());
        setSaveState("idle");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load heatmap configuration.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scope, cityId, zoneId, categoryId, reloadToken, live]);

  useEffect(() => {
    if (!live || !cityId) return undefined;
    const unsubscribe = subscribeAdminHeatmap(cityId, categoryId || null);
    const unsubEvents = subscribeAdminEvents(
      [ADMIN_SOCKET_EVENTS.heatmapConfigUpdate, "heatmap:config.updated"],
      (payload) => {
        const data = payload as { cityId?: string | null; version?: number };
        if (data.cityId && data.cityId !== cityId && scope !== "GLOBAL") return;
        if (dirty) setConflict(true);
        else setReloadToken((token) => token + 1);
      },
    );
    return () => {
      unsubscribe();
      unsubEvents();
    };
  }, [cityId, categoryId, dirty, live, scope]);

  useEffect(() => {
    if (!live || !draft || !cityId || scope === "GLOBAL") {
      setPreviewSupply(null);
      return undefined;
    }
    const handle = window.setTimeout(() => {
      previewHeatmapConfig({
        cityId,
        resolution: draft.resolution,
        demandWindowSeconds: draft.demandWindowSeconds,
        pilotFreshnessSeconds: draft.pilotFreshnessSeconds,
        greenThreshold: draft.greenThreshold,
        yellowThreshold: draft.yellowThreshold,
        orangeThreshold: draft.orangeThreshold,
        redThreshold: draft.redThreshold,
      })
        .then((preview) => setPreviewSupply(preview.supply))
        .catch(() => setPreviewSupply(null));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [draft, cityId, live, scope]);

  const save = async () => {
    if (!draft || !view || saving || readOnly) return;
    const message = validateHeatmapDraft(draft);
    if (message) {
      toast(message, "error");
      return;
    }
    if (!Object.keys(patch).length) {
      toast("No configuration changes to save", "error");
      return;
    }
    setSaving(true);
    setSaveState("idle");
    try {
      const updated = await saveHeatmapConfig({
        scope,
        cityId: scope === "GLOBAL" ? null : cityId,
        zoneId: scope === "ZONE" || (scope === "CATEGORY" && zoneId) ? zoneId : null,
        categoryId: scope === "CATEGORY" ? categoryId : null,
        expectedVersion: view.version,
        patch,
      });
      const values = normalizeValues(updated.effective);
      setView({ ...updated, effective: values, inherited: normalizeValues(updated.inherited) });
      setDraft(values);
      setCleared(new Set());
      setConfirmSave(false);
      setSaveState("saved");
      setConflict(false);
      toast("Configuration saved. Heatmap intensity remains separate from surge pricing.", "success");
      const audit = await getHeatmapConfigHistory({
        scope,
        cityId: scope === "GLOBAL" ? null : cityId,
        zoneId: scope === "ZONE" || (scope === "CATEGORY" && zoneId) ? zoneId : null,
        categoryId: scope === "CATEGORY" ? categoryId : null,
      });
      setHistory(audit.items);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Save failed";
      setSaveState("error");
      if (e instanceof ApiError && (e.status === 409 || e.code === "CONFLICT")) setConflict(true);
      toast(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const resetScope = async () => {
    if (!view?.recordId || saving || readOnly) return;
    setSaving(true);
    try {
      const updated = await resetHeatmapConfigScope({
        scope,
        cityId: scope === "GLOBAL" ? null : cityId,
        zoneId: scope === "ZONE" || (scope === "CATEGORY" && zoneId) ? zoneId : null,
        categoryId: scope === "CATEGORY" ? categoryId : null,
        expectedVersion: view.version,
      });
      const values = normalizeValues(updated.effective);
      setView({ ...updated, effective: values, inherited: normalizeValues(updated.inherited) });
      setDraft(values);
      setCleared(new Set());
      setConfirmReset(false);
      toast("Scope reset to inherited configuration.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Reset failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const restore = async (item: HeatmapConfigHistoryItem) => {
    if (!view || readOnly || saving) return;
    setSaving(true);
    try {
      const updated = await rollbackHeatmapConfig({
        scope,
        cityId: scope === "GLOBAL" ? null : cityId,
        zoneId: scope === "ZONE" || (scope === "CATEGORY" && zoneId) ? zoneId : null,
        categoryId: scope === "CATEGORY" ? categoryId : null,
        auditId: item.id,
        expectedVersion: view.version,
      });
      const values = normalizeValues(updated.effective);
      setView({ ...updated, effective: values, inherited: normalizeValues(updated.inherited) });
      setDraft(values);
      toast(`Restored configuration as version ${updated.version ?? ""}.`, "success");
      setReloadToken((token) => token + 1);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Restore failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const fieldState = (name: HeatmapDraftField) => view?.fields[name];
  const clearField = (name: HeatmapDraftField) => {
    if (!draft || !view) return;
    resetField(setDraft, draft, view, name, (fieldName) =>
      setCleared((current) => new Set(current).add(fieldName)),
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="HeatMap Configuration"
        description="City, zone, and category demand intelligence for the live heatmap. Changes are stored in PostgreSQL and applied without a restart."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!live ? (
              <Badge tone="warning">
                <FlaskConical className="mr-1 h-3.5 w-3.5" />
                Backend not connected
              </Badge>
            ) : null}
            <Badge tone={view?.enabled === false ? "warning" : "success"}>
              {view ? (view.enabled ? "Enabled" : "Disabled") : "Not loaded"}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadToken((token) => token + 1)}
              disabled={loading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Link href={`/heatmap?cityId=${encodeURIComponent(cityId)}`} className="text-sm underline">
              Live HeatMap
            </Link>
          </div>
        }
      />

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SCOPES.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={scope === item.id ? "primary" : "outline"}
                onClick={() =>
                  replaceQuery({
                    scope: item.id,
                    cityId: item.id === "GLOBAL" ? null : cityId,
                    zoneId: item.id === "ZONE" || item.id === "CATEGORY" ? zoneId || null : null,
                    categoryId: item.id === "CATEGORY" ? categoryId || null : null,
                  })
                }
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {scope !== "GLOBAL" ? (
              <Select
                label="City"
                value={cityId}
                onChange={(e) =>
                  replaceQuery({ cityId: e.target.value, zoneId: null, categoryId: scope === "CATEGORY" ? categoryId : null })
                }
              >
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </Select>
            ) : null}
            {scope === "ZONE" || scope === "CATEGORY" ? (
              <Select
                label={scope === "CATEGORY" ? "Zone (optional)" : "Zone"}
                value={zoneId}
                onChange={(e) => replaceQuery({ zoneId: e.target.value || null })}
              >
                {scope === "CATEGORY" ? <option value="">City-wide category</option> : null}
                {zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </Select>
            ) : null}
            {scope === "CATEGORY" ? (
              <Select
                label="Ride category"
                value={categoryId}
                onChange={(e) => replaceQuery({ categoryId: e.target.value || null })}
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name} ({category.code})
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
          {view ? (
            <p className="text-sm text-muted">
              {view.breadcrumb.map((crumb) => crumb.label).join(" → ")}
              {view.updatedAt ? ` · Updated ${new Date(view.updatedAt).toLocaleString()}` : ""}
              {view.updatedBy ? ` · ${view.updatedBy}` : ""}
              {view.version != null ? ` · Version ${view.version}` : " · No saved override"}
            </p>
          ) : null}
        </CardBody>
      </Card>

      <div className="rounded-lg border border-border bg-flyt-purple-soft/40 px-4 py-3 text-sm text-ink">
        {FARE_WARNING}
      </div>

      {conflict ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
          <p>Another admin changed this configuration. Reload the latest version before saving.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setReloadToken((token) => token + 1)}>
            Reload latest
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!live ? (
        <p className="text-sm text-muted">
          HeatMap configuration is stored in PostgreSQL. Connect an admin session to the backend to load and edit it.
          Offline mode does not show sample operational values.
        </p>
      ) : null}

      {loading ? (
        <Skeleton className="h-64" />
      ) : draft && view ? (
        <>
          <Card>
            <CardHeader
              title="Spatial aggregation"
              description={resolutionDescription(draft.resolution)}
            />
            <CardBody className="grid gap-4 md:grid-cols-2">
              <Select
                label="H3 resolution"
                value={String(draft.resolution)}
                disabled={readOnly}
                onChange={(e) => setDraft({ ...draft, resolution: Number(e.target.value) })}
              >
                <option value="8">8 — city cells, about 0.74 km²</option>
                <option value="9">9 — neighbourhood cells, about 0.11 km²</option>
              </Select>
              <InheritanceNote field={fieldState("resolution")} onReset={() => clearField("resolution")} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Demand processing"
              description="How long recent unfulfilled ride demand stays in the live heatmap."
            />
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {DEMAND_WINDOW_PRESETS.map((seconds) => (
                  <Button
                    key={seconds}
                    type="button"
                    size="sm"
                    variant={draft.demandWindowSeconds === seconds ? "primary" : "outline"}
                    disabled={readOnly}
                    onClick={() => setDraft({ ...draft, demandWindowSeconds: seconds })}
                  >
                    {seconds}s
                  </Button>
                ))}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  label="Demand window (seconds)"
                  type="number"
                  min={30}
                  max={3600}
                  step={1}
                  value={draft.demandWindowSeconds}
                  disabled={readOnly}
                  onChange={(e) => setDraft({ ...draft, demandWindowSeconds: Number(e.target.value) })}
                />
                <InheritanceNote
                  field={fieldState("demandWindowSeconds")}
                  onReset={() => clearField("demandWindowSeconds")}
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Pilot supply detection"
              description="A Pilot is eligible supply only when GPS is newer than this threshold. Online status alone is not enough."
            />
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {FRESHNESS_PRESETS.map((seconds) => (
                  <Button
                    key={seconds}
                    type="button"
                    size="sm"
                    variant={draft.pilotFreshnessSeconds === seconds ? "primary" : "outline"}
                    disabled={readOnly}
                    onClick={() => setDraft({ ...draft, pilotFreshnessSeconds: seconds })}
                  >
                    {seconds}s
                  </Button>
                ))}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  label="Pilot GPS freshness (seconds)"
                  type="number"
                  min={10}
                  max={600}
                  step={1}
                  value={draft.pilotFreshnessSeconds}
                  disabled={readOnly}
                  onChange={(e) => setDraft({ ...draft, pilotFreshnessSeconds: Number(e.target.value) })}
                />
                <InheritanceNote
                  field={fieldState("pilotFreshnessSeconds")}
                  onReset={() => clearField("pilotFreshnessSeconds")}
                />
              </div>
              <FreshnessCounts
                saved={view.supply}
                preview={previewSupply}
                draftSeconds={draft.pilotFreshnessSeconds}
                savedSeconds={Number(view.effective.pilotFreshnessSeconds)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Demand pressure thresholds"
              description="Pressure is active demand divided by eligible Pilot supply. These colours do not change fares."
            />
            <CardBody className="space-y-4">
              <ThresholdBar draft={draft} />
              <div className="grid gap-4 md:grid-cols-4">
                <ThresholdInput
                  label="Green ≥"
                  value={draft.greenThreshold}
                  disabled={readOnly}
                  onChange={(greenThreshold) => setDraft({ ...draft, greenThreshold })}
                />
                <ThresholdInput
                  label="Yellow ≥"
                  value={draft.yellowThreshold}
                  disabled={readOnly}
                  onChange={(yellowThreshold) => setDraft({ ...draft, yellowThreshold })}
                />
                <ThresholdInput
                  label="Orange ≥"
                  value={draft.orangeThreshold}
                  disabled={readOnly}
                  onChange={(orangeThreshold) => setDraft({ ...draft, orangeThreshold })}
                />
                <ThresholdInput
                  label="Red ≥"
                  value={draft.redThreshold}
                  disabled={readOnly}
                  onChange={(redThreshold) => setDraft({ ...draft, redThreshold })}
                />
              </div>
              <div className="grid gap-2 text-xs text-muted md:grid-cols-4">
                <InheritanceNote field={fieldState("greenThreshold")} onReset={() => clearField("greenThreshold")} />
                <InheritanceNote field={fieldState("yellowThreshold")} onReset={() => clearField("yellowThreshold")} />
                <InheritanceNote field={fieldState("orangeThreshold")} onReset={() => clearField("orangeThreshold")} />
                <InheritanceNote field={fieldState("redThreshold")} onReset={() => clearField("redThreshold")} />
              </div>
              <p className="text-xs text-muted">
                Pressure above 0 stays green until it reaches yellow. Grey means demand and supply are both zero.
                Live cells can also stay in a colour briefly because of hysteresis. The rows below are reference
                pressures, not live demand.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted">
                      <th className="py-2 pr-3 font-medium">Reference pressure</th>
                      <th className="py-2 font-medium">Colour</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[0, draft.greenThreshold, draft.yellowThreshold, draft.orangeThreshold, draft.redThreshold].map(
                      (pressure) => (
                        <tr key={pressure} className="border-b last:border-0">
                          <td className="py-2 pr-3">{pressure}</td>
                          <td className="py-2">
                            <Badge tone={toneFor(classifyReferencePressure(pressure, draft))}>
                              {classifyReferencePressure(pressure, draft)}
                            </Badge>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Smoothing"
              description="Existing heatmap smoothing. This does not change dispatch ranking."
            />
            <CardBody className="grid gap-4 md:grid-cols-3">
              <Input
                label="EMA alpha"
                type="number"
                min={0.05}
                max={1}
                step={0.05}
                value={draft.emaAlpha}
                disabled={readOnly}
                onChange={(e) => setDraft({ ...draft, emaAlpha: Number(e.target.value) })}
              />
              <Input
                label="Hysteresis margin"
                type="number"
                min={0}
                step={0.05}
                value={draft.hysteresisMargin}
                disabled={readOnly}
                onChange={(e) => setDraft({ ...draft, hysteresisMargin: Number(e.target.value) })}
              />
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-ink">Zero-supply intensity</span>
                <select
                  className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm"
                  value={draft.zeroSupplyIntensity}
                  disabled={readOnly}
                  onChange={(e) =>
                    setDraft({ ...draft, zeroSupplyIntensity: e.target.value as HeatmapIntensity })
                  }
                >
                  {(["GREY", "GREEN", "YELLOW", "ORANGE", "RED"] as const).map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status and scope" description={view.disabledBehavior} />
            <CardBody className="grid gap-3 text-sm md:grid-cols-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  disabled={readOnly}
                  onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                />
                Enabled for this scope
              </label>
              <p>Effective: {view.enabled ? "Enabled" : "Disabled"}</p>
              <p>Scope: {view.scopeKey}</p>
              <p>Version: {view.version ?? "Inherited only"}</p>
              <InheritanceNote field={fieldState("enabled")} onReset={() => clearField("enabled")} />
            </CardBody>
          </Card>

          {validationError ? <p className="text-sm text-danger">{validationError}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={readOnly || saving || !dirty || Boolean(validationError) || conflict}
              loading={saving}
              onClick={() => setConfirmSave(true)}
            >
              Save configuration
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!dirty || saving}
              onClick={() => {
                setDraft(normalizeValues(view.effective));
                setCleared(new Set());
              }}
            >
              Cancel changes
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={readOnly || saving || !view.recordId}
              onClick={() => setConfirmReset(true)}
            >
              Reset scope to inherited
            </Button>
            <span className="text-xs text-muted">
              {saveState === "saved"
                ? "Saved"
                : dirty
                  ? "Unsaved changes"
                  : saveState === "error"
                    ? "Save failed — your edits are still here"
                    : "No unsaved changes"}
            </span>
          </div>

          <Card>
            <CardHeader
              title="Configuration history"
              description="Each save adds a version. Restore writes a new version and leaves history intact."
            />
            <CardBody>
              {history.length === 0 ? (
                <p className="text-sm text-muted">No saved changes for this scope yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted">
                        <th className="py-2 pr-3 font-medium">When</th>
                        <th className="py-2 pr-3 font-medium">Version</th>
                        <th className="py-2 pr-3 font-medium">Admin</th>
                        <th className="py-2 pr-3 font-medium">Fields</th>
                        <th className="py-2 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="py-2 pr-3">{new Date(item.createdAt).toLocaleString()}</td>
                          <td className="py-2 pr-3">{item.version ?? "—"}</td>
                          <td className="py-2 pr-3">{item.updatedBy}</td>
                          <td className="py-2 pr-3">{item.changedFields.join(", ") || "—"}</td>
                          <td className="py-2 text-right">
                            {item.restorable ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={readOnly || saving}
                                onClick={() => void restore(item)}
                              >
                                Restore
                              </Button>
                            ) : (
                              <span className="text-xs text-muted">Reset entry</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </>
      ) : null}

      <Dialog
        open={confirmSave}
        title="Save heatmap configuration"
        description={view?.breadcrumb.map((crumb) => crumb.label).join(" → ")}
        onClose={() => setConfirmSave(false)}
      >
        <div className="space-y-3 text-sm">
          <p>{FARE_WARNING}</p>
          {patchIsImpactful(patch) ? (
            <p>
              This changes how the live heatmap aggregates or colours demand
              {scope !== "GLOBAL" && "resolution" in patch
                ? ". A resolution override stores cells separately from the parent resolution."
                : "."}
            </p>
          ) : null}
          <ul className="space-y-1">
            {Object.entries(patch).map(([key, value]) => (
              <li key={key}>
                {HEATMAP_FIELD_LABELS[key as HeatmapDraftField] ?? key}:{" "}
                {formatPatchValue(key as HeatmapDraftField, value)}
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmSave(false)}>
              Back
            </Button>
            <Button type="button" loading={saving} onClick={() => void save()}>
              Confirm save
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={confirmReset}
        title="Reset this scope"
        description="Clears every override on this scope. Parent configuration stays in place."
        onClose={() => setConfirmReset(false)}
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setConfirmReset(false)}>
            Back
          </Button>
          <Button type="button" loading={saving} onClick={() => void resetScope()}>
            Reset scope
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(pendingQuery)}
        title="Discard unsaved changes?"
        description="Switching scope drops edits that have not been saved."
        onClose={() => setPendingQuery(null)}
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setPendingQuery(null)}>
            Keep editing
          </Button>
          <Button
            type="button"
            onClick={() => {
              const next = pendingQuery;
              setPendingQuery(null);
              if (next) router.replace(next);
            }}
          >
            Discard and switch
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function normalizeValues(values: HeatmapConfigValues): HeatmapConfigValues {
  return {
    resolution: Number(values.resolution),
    demandWindowSeconds: Number(values.demandWindowSeconds),
    pilotFreshnessSeconds: Number(values.pilotFreshnessSeconds),
    greenThreshold: Number(values.greenThreshold),
    yellowThreshold: Number(values.yellowThreshold),
    orangeThreshold: Number(values.orangeThreshold),
    redThreshold: Number(values.redThreshold),
    zeroSupplyIntensity: values.zeroSupplyIntensity,
    emaAlpha: Number(values.emaAlpha),
    hysteresisMargin: Number(values.hysteresisMargin),
    broadcastIntervalMs: Number(values.broadcastIntervalMs),
    snapshotIntervalSeconds: Number(values.snapshotIntervalSeconds),
    enabled: Boolean(values.enabled),
  };
}

function resetField(
  setDraft: (value: HeatmapConfigValues) => void,
  draft: HeatmapConfigValues,
  view: HeatmapConfigView,
  field: HeatmapDraftField,
  markCleared: (field: HeatmapDraftField) => void,
) {
  const inherited = normalizeValues(view.inherited);
  markCleared(field);
  setDraft({ ...draft, [field]: inherited[field] });
}

function InheritanceNote({
  field,
  onReset,
}: {
  field?: {
    sourceLabel: string;
    overriddenHere: boolean;
    matchesParent?: boolean;
    value: number | boolean | string;
  };
  onReset: () => void;
}) {
  if (!field) return null;
  return (
    <div className="text-xs text-muted">
      <p>
        Effective {String(field.value)} ·{" "}
        {field.overriddenHere
          ? field.matchesParent
            ? "Stored on this scope, same as inherited"
            : "Override on this scope"
          : `Inherited from ${field.sourceLabel}`}
      </p>
      {field.overriddenHere ? (
        <button type="button" className="mt-1 underline" onClick={onReset}>
          Reset to inherited
        </button>
      ) : null}
    </div>
  );
}

function ThresholdInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <Input
      label={label}
      type="number"
      min={0}
      step={0.1}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function ThresholdBar({ draft }: { draft: HeatmapConfigValues }) {
  const max = Math.max(draft.redThreshold * 1.15, 1);
  const pct = (value: number) => `${Math.min(100, Math.max(0, (value / max) * 100))}%`;
  const gradient = `linear-gradient(90deg, #22c55e 0%, #22c55e ${pct(draft.yellowThreshold)}, #eab308 ${pct(draft.yellowThreshold)}, #eab308 ${pct(draft.orangeThreshold)}, #f97316 ${pct(draft.orangeThreshold)}, #f97316 ${pct(draft.redThreshold)}, #ef4444 ${pct(draft.redThreshold)}, #ef4444 100%)`;
  return (
    <div>
      <div className="h-3 rounded-full" style={{ background: gradient }} />
      <div className="mt-2 flex justify-between text-[11px] text-muted">
        <span>0 Green</span>
        <span>{draft.yellowThreshold} Yellow</span>
        <span>{draft.orangeThreshold} Orange</span>
        <span>{draft.redThreshold} Red</span>
      </div>
    </div>
  );
}

function FreshnessCounts({
  saved,
  preview,
  draftSeconds,
  savedSeconds,
}: {
  saved: HeatmapConfigView["supply"];
  preview: HeatmapConfigView["supply"];
  draftSeconds: number;
  savedSeconds: number;
}) {
  const counts = draftSeconds === savedSeconds ? saved : preview ?? saved;
  if (!counts) {
    return <p className="text-xs text-muted">Fresh and stale GPS counts appear when a city is selected and Pilot cells exist.</p>;
  }
  return (
    <p className="text-sm text-ink">
      Pilot cells with GPS inside {counts.freshnessSeconds}s: {counts.fresh} fresh, {counts.stale} stale.
      {draftSeconds !== savedSeconds ? " Preview uses the unsaved threshold and stored timestamps." : ""}
    </p>
  );
}

function toneFor(intensity: HeatmapIntensity): "success" | "warning" | "danger" | "neutral" {
  if (intensity === "GREEN") return "success";
  if (intensity === "YELLOW" || intensity === "ORANGE") return "warning";
  if (intensity === "RED") return "danger";
  return "neutral";
}
