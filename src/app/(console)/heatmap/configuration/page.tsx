"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  isHeatmapLive,
  listHeatmapConfigurations,
  updateHeatmapConfiguration,
  type HeatmapConfigurationRow,
} from "@/services/heatmap";
import { FlaskConical } from "lucide-react";
import { useEffect, useState } from "react";

export default function HeatmapConfigurationPage() {
  const [rows, setRows] = useState<HeatmapConfigurationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const live = isHeatmapLive();

  useEffect(() => {
    let cancelled = false;
    listHeatmapConfigurations()
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load heatmap configuration.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (row: HeatmapConfigurationRow, patch: Partial<HeatmapConfigurationRow>) => {
    setSavingId(row.id);
    setMessage(null);
    setError(null);
    try {
      const updated = await updateHeatmapConfiguration(row.id, {
        resolution: Number(patch.resolution ?? row.resolution),
        demandWindowSeconds: Number(patch.demandWindowSeconds ?? row.demandWindowSeconds),
        pilotFreshnessSeconds: Number(patch.pilotFreshnessSeconds ?? row.pilotFreshnessSeconds),
        greenThreshold: Number(patch.greenThreshold ?? row.greenThreshold),
        yellowThreshold: Number(patch.yellowThreshold ?? row.yellowThreshold),
        orangeThreshold: Number(patch.orangeThreshold ?? row.orangeThreshold),
        redThreshold: Number(patch.redThreshold ?? row.redThreshold),
        enabled: patch.enabled ?? row.enabled,
      });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      setMessage("Configuration saved. Heatmap intensity remains separate from surge pricing.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="HeatMap Configuration"
        description="H3 resolution, demand window, Pilot GPS freshness, and colour thresholds. Requires OPS/Admin role."
        actions={
          !live ? (
            <Badge tone="warning">
              <FlaskConical className="mr-1 h-3.5 w-3.5" />
              Demo / offline
            </Badge>
          ) : null
        }
      />

      {message ? <p className="text-sm text-success">{message}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {loading ? (
        <Skeleton className="h-48" />
      ) : (
        rows.map((row) => (
          <Card key={row.id}>
            <CardHeader
              title={`${row.cityId}${row.category?.code ? ` · ${row.category.code}` : " · all categories"}`}
              description={`Zone: ${row.zone?.name ?? "city default"} · Updated ${new Date(row.updatedAt).toLocaleString()}`}
              action={<Badge tone={row.enabled ? "success" : "neutral"}>{row.enabled ? "Enabled" : "Disabled"}</Badge>}
            />
            <CardBody>
              <form
                className="grid gap-4 md:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void save(row, {
                    resolution: Number(fd.get("resolution")),
                    demandWindowSeconds: Number(fd.get("demandWindowSeconds")),
                    pilotFreshnessSeconds: Number(fd.get("pilotFreshnessSeconds")),
                    greenThreshold: Number(fd.get("greenThreshold")),
                    yellowThreshold: Number(fd.get("yellowThreshold")),
                    orangeThreshold: Number(fd.get("orangeThreshold")),
                    redThreshold: Number(fd.get("redThreshold")),
                    enabled: fd.get("enabled") === "on",
                  });
                }}
              >
                <Field label="H3 resolution" name="resolution" defaultValue={row.resolution} min={8} max={9} />
                <Field
                  label="Demand window (seconds)"
                  name="demandWindowSeconds"
                  defaultValue={row.demandWindowSeconds}
                  min={60}
                  step={60}
                />
                <Field
                  label="Pilot freshness (seconds)"
                  name="pilotFreshnessSeconds"
                  defaultValue={row.pilotFreshnessSeconds}
                  min={15}
                />
                <Field label="Green ≥" name="greenThreshold" defaultValue={Number(row.greenThreshold)} step={0.1} />
                <Field label="Yellow ≥" name="yellowThreshold" defaultValue={Number(row.yellowThreshold)} step={0.1} />
                <Field label="Orange ≥" name="orangeThreshold" defaultValue={Number(row.orangeThreshold)} step={0.1} />
                <Field label="Red ≥" name="redThreshold" defaultValue={Number(row.redThreshold)} step={0.1} />
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" name="enabled" defaultChecked={row.enabled} />
                  Enabled
                </label>
                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={!live || savingId === row.id}
                    className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {savingId === row.id ? "Saving…" : "Save configuration"}
                  </button>
                </div>
              </form>
            </CardBody>
          </Card>
        ))
      )}

      <p className="text-xs text-muted">
        Changing thresholds does not modify Rate Engine or surge configuration. Customer quotes remain
        independent.
      </p>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  min,
  max,
  step,
}: {
  label: string;
  name: string;
  defaultValue: number;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <input
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-ink"
        type="number"
        name={name}
        defaultValue={defaultValue}
        min={min}
        max={max}
        step={step}
      />
    </label>
  );
}
