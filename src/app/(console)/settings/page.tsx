"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { env } from "@/config/env";
import { useToast } from "@/components/ui/toast";
import { getScheduleSettings, updateScheduleSettings } from "@/services/data";
import { useEffect, useState } from "react";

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

const defaults: ScheduleForm = {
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
  const [supportEmail, setSupportEmail] = useState("support@flyt.app");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [schedule, setSchedule] = useState<ScheduleForm>(defaults);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);

  useEffect(() => {
    void getScheduleSettings().then((data) => {
      if (data) {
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
      setLoadingSchedule(false);
    });
  }, []);

  const saveSchedule = async () => {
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
  };

  return (
    <div>
      <PageHeader title="Settings" description="Platform configuration and integration status." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="General" />
          <CardBody className="space-y-3">
            <Input label="Support email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
            <Input label="Timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            <Button
              onClick={() =>
                push("Settings saved locally. Persist via backend before production use.", "success")
              }
            >
              Save changes
            </Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Integrations" />
          <CardBody className="space-y-3 text-sm">
            <Row label="API base URL" value={env.apiBaseUrl || "Not configured"} status={env.hasBackend ? "connected" : "missing"} />
            <Row label="Demo mode" value={env.demoMode ? "Enabled" : "Disabled"} status={env.demoMode ? "demo" : "live"} />
            <Row label="Auth provider" value="Frontend localStorage session" status="placeholder" />
            <Row label="Payments gateway" value="Not connected" status="missing" />
            <Row
              label="Maps / live tracking"
              value={
                process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
                  ? "Google Maps configured"
                  : "Not connected"
              }
              status={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ? "connected" : "missing"}
            />
            <Row label="Push notifications" value="FCM via backend /devices" status={env.hasBackend ? "connected" : "missing"} />
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Scheduled rides" />
          <CardBody className="space-y-3">
            {loadingSchedule ? (
              <p className="text-sm text-muted">Loading schedule settings…</p>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={schedule.enabled}
                    onChange={(e) => setSchedule((s) => ({ ...s, enabled: e.target.checked }))}
                  />
                  Scheduled rides enabled
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <NumField
                    label="Min lead (min)"
                    value={schedule.minLeadMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, minLeadMinutes: v }))}
                  />
                  <NumField
                    label="Max hours ahead"
                    value={schedule.maxHoursAhead}
                    onChange={(v) => setSchedule((s) => ({ ...s, maxHoursAhead: v }))}
                  />
                  <NumField
                    label="Dispatch lead (min)"
                    value={schedule.dispatchLeadMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, dispatchLeadMinutes: v }))}
                  />
                  <NumField
                    label="Offer timeout (sec)"
                    value={schedule.offerTimeoutSeconds}
                    onChange={(v) => setSchedule((s) => ({ ...s, offerTimeoutSeconds: v }))}
                  />
                  <NumField
                    label="Arrival buffer (min)"
                    value={schedule.arrivalBufferMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, arrivalBufferMinutes: v }))}
                  />
                  <NumField
                    label="Free cancel (min)"
                    value={schedule.freeCancelMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, freeCancelMinutes: v }))}
                  />
                  <NumField
                    label="Pilot prep (min)"
                    value={schedule.pilotPrepMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, pilotPrepMinutes: v }))}
                  />
                  <NumField
                    label="Quote TTL (sec)"
                    value={schedule.quoteTtlSeconds}
                    onChange={(v) => setSchedule((s) => ({ ...s, quoteTtlSeconds: v }))}
                  />
                  <NumField
                    label="Max reschedules"
                    value={schedule.maxReschedules}
                    onChange={(v) => setSchedule((s) => ({ ...s, maxReschedules: v }))}
                  />
                  <NumField
                    label="Reschedule cutoff (min)"
                    value={schedule.rescheduleCutoffMinutes}
                    onChange={(v) => setSchedule((s) => ({ ...s, rescheduleCutoffMinutes: v }))}
                  />
                  <NumField
                    label="Late cancel fee (₹)"
                    value={schedule.lateCancelFee}
                    onChange={(v) => setSchedule((s) => ({ ...s, lateCancelFee: v }))}
                  />
                  <Input
                    label="Reminder offsets (min)"
                    value={schedule.reminderMinutes}
                    onChange={(e) => setSchedule((s) => ({ ...s, reminderMinutes: e.target.value }))}
                  />
                </div>
                <Button onClick={() => void saveSchedule()} disabled={savingSchedule}>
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
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Input
      label={label}
      type="number"
      value={String(value)}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function Row({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status: "connected" | "missing" | "demo" | "placeholder" | "live";
}) {
  const tone =
    status === "connected" || status === "live"
      ? "success"
      : status === "demo" || status === "placeholder"
        ? "warning"
        : "danger";
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-ground px-3 py-2">
      <div>
        <p className="font-medium text-ink">{label}</p>
        <p className="text-xs text-muted">{value}</p>
      </div>
      <Badge tone={tone}>{status}</Badge>
    </div>
  );
}
