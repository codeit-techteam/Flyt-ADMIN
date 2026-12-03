"use client";

import { AzureStatusTrack } from "@/components/layout/azure-status-track";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { hasPermission } from "@/lib/permissions";
import { getScheduleSettings, updateScheduleSettings } from "@/services/data";
import {
  getIntegrationHealth,
  type IntegrationHealthItem,
  type IntegrationStatus,
} from "@/services/integrations";
import {
  getPlatformSettings,
  updatePlatformSettings,
  type PlatformSettings,
} from "@/services/platform-settings";
import { useEffect, useMemo, useState } from "react";

type ScheduleForm = {
  enabled: boolean;
  minLeadMinutes: number;
  maxHoursAhead: number;
  dispatchLeadMinutes: number;
  offerTimeoutSeconds: number;
  arrivalBufferMinutes: number;
  freeCancelMinutes: number;
  pilotPrepMinutes: number;
  quoteTtlSeconds: number;
  reminderMinutes: string;
  maxReschedules: number;
  rescheduleCutoffMinutes: number;
  lateCancelFee: number;
};

const scheduleDefaults: ScheduleForm = {
  enabled: true,
  minLeadMinutes: 30,
  maxHoursAhead: 24,
  dispatchLeadMinutes: 15,
  offerTimeoutSeconds: 90,
  arrivalBufferMinutes: 5,
  freeCancelMinutes: 60,
  pilotPrepMinutes: 15,
  quoteTtlSeconds: 900,
  reminderMinutes: "60,30,15",
  maxReschedules: 3,
  rescheduleCutoffMinutes: 30,
  lateCancelFee: 50,
};

export default function SettingsPage() {
  const { push } = useToast();
  const canReadSettings = hasPermission("settings:read");
  const canWriteSettings = hasPermission("settings:write");
  const canWriteSchedule = hasPermission("settings:schedule:write");
  const canReadIntegrations = hasPermission("integrations:read");

  const [general, setGeneral] = useState<PlatformSettings | null>(null);
  const [generalBaseline, setGeneralBaseline] = useState<PlatformSettings | null>(null);
  const [loadingGeneral, setLoadingGeneral] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [schedule, setSchedule] = useState<ScheduleForm>(scheduleDefaults);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationHealthItem[]>([]);
  const [integrationsOverall, setIntegrationsOverall] = useState<IntegrationStatus | null>(null);
  const [integrationsChecked, setIntegrationsChecked] = useState<string | null>(null);
  const [loadingIntegrations, setLoadingIntegrations] = useState(true);
  const [integrationsError, setIntegrationsError] = useState<string | null>(null);

  const generalDirty = useMemo(
    () => general && generalBaseline && JSON.stringify(general) !== JSON.stringify(generalBaseline),
    [general, generalBaseline],
  );

  useEffect(() => {
    void loadGeneral();
    void loadSchedule();
    void loadIntegrations();
  }, []);

  async function loadGeneral() {
    setLoadingGeneral(true);
    setGeneralError(null);
    try {
      const data = await getPlatformSettings();
      setGeneral(data);
      setGeneralBaseline(data);
    } catch (err) {
      setGeneralError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoadingGeneral(false);
    }
  }

  async function loadSchedule() {
    setLoadingSchedule(true);
    setScheduleError(null);
    try {
      const data = await getScheduleSettings();
      if (!data) {
        setScheduleError("Could not load schedule settings from backend.");
      } else {
        setSchedule({
          enabled: Boolean(data.enabled ?? true),
          minLeadMinutes: Number(data.minLeadMinutes ?? 30),
          maxHoursAhead: Number(data.maxHoursAhead ?? 24),
          dispatchLeadMinutes: Number(data.dispatchLeadMinutes ?? 15),
          offerTimeoutSeconds: Number(data.offerTimeoutSeconds ?? 90),
          arrivalBufferMinutes: Number(data.arrivalBufferMinutes ?? 5),
          freeCancelMinutes: Number(data.freeCancelMinutes ?? 60),
          pilotPrepMinutes: Number(data.pilotPrepMinutes ?? 15),
          quoteTtlSeconds: Number(data.quoteTtlSeconds ?? 900),
          reminderMinutes: Array.isArray(data.reminderMinutes)
            ? (data.reminderMinutes as number[]).join(",")
            : "60,30,15",
          maxReschedules: Number(data.maxReschedules ?? 3),
          rescheduleCutoffMinutes: Number(data.rescheduleCutoffMinutes ?? 30),
          lateCancelFee: Number(data.lateCancelFee ?? 50),
        });
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Failed to load schedule settings");
    } finally {
      setLoadingSchedule(false);
    }
  }

  async function loadIntegrations() {
    setLoadingIntegrations(true);
    setIntegrationsError(null);
    try {
      const data = await getIntegrationHealth();
      setIntegrations(data.items ?? []);
      setIntegrationsOverall(data.overall);
      setIntegrationsChecked(data.lastChecked);
    } catch (err) {
      setIntegrationsError(err instanceof Error ? err.message : "Failed to load integration health");
      setIntegrations([]);
    } finally {
      setLoadingIntegrations(false);
    }
  }

  async function saveGeneral() {
    if (!general || !canWriteSettings) return;
    if (general.maintenanceMode && !window.confirm("Enable maintenance mode?")) return;
    setSavingGeneral(true);
    try {
      const saved = await updatePlatformSettings(general);
      setGeneral(saved);
      setGeneralBaseline(saved);
      push("General settings saved.", "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to save settings", "error");
    } finally {
      setSavingGeneral(false);
    }
  }

  async function saveSchedule() {
    if (!canWriteSchedule) return;
    if (schedule.maxHoursAhead * 60 <= schedule.minLeadMinutes) {
      push("Max hours ahead must exceed minimum lead time.", "error");
      return;
    }
    setSavingSchedule(true);
    try {
      const reminderMinutes = schedule.reminderMinutes
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      const saved = await updateScheduleSettings({
        ...schedule,
        reminderMinutes,
      });
      if (!saved) {
        push("Backend not connected — schedule settings not persisted.", "error");
      } else {
        push("Scheduled ride settings saved.", "success");
      }
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to save settings", "error");
    } finally {
      setSavingSchedule(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Platform configuration and integration health." />
      {/* Azure platform track: Backend / DB / Storage / Redis / Queues (live /health). */}
      <AzureStatusTrack variant="full" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="General" />
          <CardBody className="space-y-3">
            {!canReadSettings ? (
              <p className="text-sm text-danger">You do not have permission to view settings.</p>
            ) : loadingGeneral ? (
              <Skeleton className="h-40 w-full rounded-xl" />
            ) : generalError ? (
              <div className="space-y-2">
                <p className="text-sm text-danger">{generalError}</p>
                <Button size="sm" variant="ghost" onClick={() => void loadGeneral()}>
                  Retry
                </Button>
              </div>
            ) : general ? (
              <>
                <Input
                  label="Platform name"
                  value={general.platformName}
                  disabled={!canWriteSettings}
                  onChange={(e) => setGeneral({ ...general, platformName: e.target.value })}
                />
                <Input
                  label="Support email"
                  value={general.supportEmail}
                  disabled={!canWriteSettings}
                  onChange={(e) => setGeneral({ ...general, supportEmail: e.target.value })}
                />
                <Input
                  label="Support phone"
                  value={general.supportPhone}
                  disabled={!canWriteSettings}
                  onChange={(e) => setGeneral({ ...general, supportPhone: e.target.value })}
                />
                <Input
                  label="Default timezone"
                  value={general.defaultTimezone}
                  disabled={!canWriteSettings}
                  onChange={(e) => setGeneral({ ...general, defaultTimezone: e.target.value })}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Default country"
                    value={general.defaultCountry}
                    disabled={!canWriteSettings}
                    onChange={(e) => setGeneral({ ...general, defaultCountry: e.target.value })}
                  />
                  <Input
                    label="Default currency"
                    value={general.defaultCurrency}
                    disabled={!canWriteSettings}
                    onChange={(e) => setGeneral({ ...general, defaultCurrency: e.target.value })}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={general.maintenanceMode}
                    disabled={!canWriteSettings}
                    onChange={(e) => setGeneral({ ...general, maintenanceMode: e.target.checked })}
                  />
                  Maintenance mode
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={general.customerSupportAvailability.is24x7}
                    disabled={!canWriteSettings}
                    onChange={(e) =>
                      setGeneral({
                        ...general,
                        customerSupportAvailability: {
                          ...general.customerSupportAvailability,
                          is24x7: e.target.checked,
                        },
                      })
                    }
                  />
                  Customer support 24×7
                </label>
                {!general.customerSupportAvailability.is24x7 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Support start"
                      value={general.customerSupportAvailability.startTime}
                      disabled={!canWriteSettings}
                      onChange={(e) =>
                        setGeneral({
                          ...general,
                          customerSupportAvailability: {
                            ...general.customerSupportAvailability,
                            startTime: e.target.value,
                          },
                        })
                      }
                    />
                    <Input
                      label="Support end"
                      value={general.customerSupportAvailability.endTime}
                      disabled={!canWriteSettings}
                      onChange={(e) =>
                        setGeneral({
                          ...general,
                          customerSupportAvailability: {
                            ...general.customerSupportAvailability,
                            endTime: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <Button
                    onClick={() => void saveGeneral()}
                    disabled={!canWriteSettings || !generalDirty || savingGeneral}
                  >
                    {savingGeneral ? "Saving…" : "Save general settings"}
                  </Button>
                  {generalDirty ? (
                    <Button
                      variant="ghost"
                      onClick={() => generalBaseline && setGeneral(generalBaseline)}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Integrations"
            action={
              canReadIntegrations ? (
                <Button size="sm" variant="ghost" onClick={() => void loadIntegrations()}>
                  Refresh
                </Button>
              ) : null
            }
          />
          <CardBody className="space-y-3 text-sm">
            {!canReadIntegrations ? (
              <p className="text-danger">You do not have permission to view integration health.</p>
            ) : loadingIntegrations ? (
              <Skeleton className="h-40 w-full rounded-xl" />
            ) : integrationsError ? (
              <div className="space-y-2">
                <p className="text-danger">{integrationsError}</p>
                <Button size="sm" variant="ghost" onClick={() => void loadIntegrations()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                {integrationsOverall ? (
                  <div className="flex items-center justify-between rounded-lg bg-ground px-3 py-2">
                    <div>
                      <p className="font-medium text-ink">Overall</p>
                      <p className="text-xs text-muted">
                        Last checked {integrationsChecked ? new Date(integrationsChecked).toLocaleString() : "—"}
                      </p>
                    </div>
                    <StatusBadge status={integrationsOverall} />
                  </div>
                ) : null}
                {integrations.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-lg bg-ground px-3 py-2"
                  >
                    <div>
                      <p className="font-medium text-ink">{item.name}</p>
                      <p className="text-xs text-muted">{item.message}</p>
                      {item.provider ? (
                        <p className="text-xs text-muted">Provider: {item.provider}</p>
                      ) : null}
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </>
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Scheduled rides" />
          <CardBody className="space-y-3">
            {loadingSchedule ? (
              <p className="text-sm text-muted">Loading schedule settings…</p>
            ) : scheduleError ? (
              <div className="space-y-2">
                <p className="text-sm text-danger">{scheduleError}</p>
                <Button size="sm" variant="ghost" onClick={() => void loadSchedule()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={schedule.enabled}
                    disabled={!canWriteSchedule}
                    onChange={(e) => setSchedule((s) => ({ ...s, enabled: e.target.checked }))}
                  />
                  Scheduled rides enabled
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <NumField label="Min lead (min)" value={schedule.minLeadMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, minLeadMinutes: v }))} />
                  <NumField label="Max hours ahead" value={schedule.maxHoursAhead} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, maxHoursAhead: v }))} />
                  <NumField label="Dispatch lead (min)" value={schedule.dispatchLeadMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, dispatchLeadMinutes: v }))} />
                  <NumField label="Offer timeout (sec)" value={schedule.offerTimeoutSeconds} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, offerTimeoutSeconds: v }))} />
                  <NumField label="Arrival buffer (min)" value={schedule.arrivalBufferMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, arrivalBufferMinutes: v }))} />
                  <NumField label="Free cancel (min)" value={schedule.freeCancelMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, freeCancelMinutes: v }))} />
                  <NumField label="Pilot prep (min)" value={schedule.pilotPrepMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, pilotPrepMinutes: v }))} />
                  <NumField label="Quote TTL (sec)" value={schedule.quoteTtlSeconds} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, quoteTtlSeconds: v }))} />
                  <NumField label="Max reschedules" value={schedule.maxReschedules} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, maxReschedules: v }))} />
                  <NumField label="Reschedule cutoff (min)" value={schedule.rescheduleCutoffMinutes} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, rescheduleCutoffMinutes: v }))} />
                  <NumField label="Late cancel fee (₹)" value={schedule.lateCancelFee} disabled={!canWriteSchedule} onChange={(v) => setSchedule((s) => ({ ...s, lateCancelFee: v }))} />
                  <Input
                    label="Reminder offsets (min)"
                    value={schedule.reminderMinutes}
                    disabled={!canWriteSchedule}
                    onChange={(e) => setSchedule((s) => ({ ...s, reminderMinutes: e.target.value }))}
                  />
                </div>
                <Button onClick={() => void saveSchedule()} disabled={!canWriteSchedule || savingSchedule}>
                  {savingSchedule ? "Saving…" : "Save schedule settings"}
                </Button>
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      label={label}
      type="number"
      value={String(value)}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function StatusBadge({ status }: { status: IntegrationStatus }) {
  const tone =
    status === "connected"
      ? "success"
      : status === "degraded" || status === "unknown"
        ? "warning"
        : status === "not_configured"
          ? "neutral"
          : "danger";
  return <Badge tone={tone}>{status.replaceAll("_", " ")}</Badge>;
}
