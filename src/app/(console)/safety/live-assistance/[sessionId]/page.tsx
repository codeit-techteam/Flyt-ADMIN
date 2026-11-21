"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DetailField, DetailGrid } from "@/components/pilots/detail-field";
import { LiveLocationPanel } from "@/components/pilots/live-location-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_STATUS_LABEL,
  addAssistanceNote,
  endAssistanceSession,
  escalateAssistanceSession,
  getAssistancePilotLocation,
  getSafetyAssistanceSession,
  retryAssistanceCall,
  sessionCustomerName,
  sessionPilotName,
} from "@/services/safety-assistance";
import type {
  PilotLiveLocation,
  SafetyAssistanceSession,
  SafetyAssistanceStatus,
  SafetyPilotLocationResult,
} from "@/types";
import {
  AlertTriangle,
  ArrowLeft,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

function statusTone(status: SafetyAssistanceStatus): BadgeTone {
  switch (status) {
    case "CONNECTED":
    case "MONITORING":
      return "success";
    case "ESCALATED":
      return "danger";
    case "REQUESTED":
    case "QUEUED":
      return "warning";
    case "CALL_INITIATED":
    case "ASSIGNED":
      return "info";
    case "FAILED":
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

function callStatusLabel(session: SafetyAssistanceSession): string {
  if (session.call?.status) return session.call.status.replaceAll("_", " ");
  if (session.status === "CONNECTED" || session.status === "MONITORING") return "CONNECTED";
  if (session.status === "CALL_INITIATED") return "RINGING / INITIATED";
  return "Not connected";
}

function toPilotLiveLocation(result: SafetyPilotLocationResult): PilotLiveLocation | null {
  if (!result.location) return null;
  return {
    latitude: result.location.latitude,
    longitude: result.location.longitude,
    label: result.stale ? "Last known pilot location" : "Pilot location",
    updatedAt: result.location.timestamp,
  };
}

export default function AssistanceSessionWorkspacePage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { push } = useToast();
  const [session, setSession] = useState<SafetyAssistanceSession | null>(null);
  const [pilotLoc, setPilotLoc] = useState<SafetyPilotLocationResult | null>(null);
  const [note, setNote] = useState("");
  const [escalateNotes, setEscalateNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await getSafetyAssistanceSession(params.sessionId);
      setSession(s);
      if (s && !["COMPLETED", "CANCELLED", "FAILED"].includes(s.status)) {
        try {
          const loc = await getAssistancePilotLocation(params.sessionId);
          setPilotLoc(loc);
        } catch {
          setPilotLoc(null);
        }
      } else {
        setPilotLoc(null);
      }
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to load session", "error");
    } finally {
      setLoading(false);
    }
  }, [params.sessionId, push]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 12_000);
    return () => clearInterval(timer);
  }, [load]);

  const runAction = async (key: string, action: () => Promise<unknown>, successMsg: string) => {
    setBusy(key);
    try {
      await action();
      push(successMsg, "success");
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusy(null);
    }
  };

  if (loading && !session) {
    return <p className="text-sm text-muted">Loading assistance session…</p>;
  }

  if (!session) {
    return (
      <div className="space-y-4">
        <PageHeader title="Session not found" />
        <Link href="/safety/live-assistance">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to queue
          </Button>
        </Link>
      </div>
    );
  }

  const closed = ["COMPLETED", "CANCELLED", "FAILED"].includes(session.status);
  const callConnected =
    session.call?.status === "CONNECTED" ||
    session.status === "CONNECTED" ||
    session.status === "MONITORING";
  const vehicle = session.pilot?.vehicle;
  const liveLocation = pilotLoc ? toPilotLiveLocation(pilotLoc) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Assistance · ${session.ride?.rideNumber ?? session.id.slice(0, 8)}`}
        description="Operator workspace — customer context, pilot location, and call controls."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={!!busy}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Link href="/safety/live-assistance">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Queue
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(session.status)}>
          {SAFETY_ASSISTANCE_STATUS_LABEL[session.status]}
        </Badge>
        <Badge tone={callConnected ? "success" : "neutral"}>
          Call: {callStatusLabel(session)}
        </Badge>
        {session.call ? (
          <Badge tone={session.call.isProductionVoice ? "success" : "warning"}>
            Voice: {session.call.provider}
            {session.call.isProductionVoice ? "" : " (mock)"}
          </Badge>
        ) : null}
        {session.closedReason ? (
          <Badge tone="neutral">Closed: {session.closedReason.replaceAll("_", " ")}</Badge>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        {/* Left — context */}
        <div className="space-y-4 xl:col-span-3">
          <Card>
            <CardHeader title="Customer" />
            <CardBody>
              <DetailGrid>
                <DetailField label="Name" value={sessionCustomerName(session)} />
                <DetailField
                  label="Phone"
                  value={session.customer?.phone ? formatPhone(session.customer.phone) : "—"}
                  mono
                />
              </DetailGrid>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Ride" />
            <CardBody className="space-y-3">
              <DetailGrid>
                <DetailField label="Ride #" value={session.ride?.rideNumber ?? "—"} mono />
                <DetailField label="Status" value={session.ride?.status ?? "—"} />
                <DetailField label="Mode" value={session.ride?.mode ?? "—"} />
                <DetailField label="Requested" value={formatRelative(session.requestedAt)} />
              </DetailGrid>
              <DetailField label="Pickup" value={session.ride?.pickupAddress ?? "—"} />
              <DetailField label="Drop" value={session.ride?.dropAddress ?? "—"} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pilot" />
            <CardBody className="space-y-3">
              <DetailGrid>
                <DetailField label="Name" value={sessionPilotName(session)} />
                <DetailField
                  label="Phone"
                  value={session.pilot?.phone ? formatPhone(session.pilot.phone) : "—"}
                  mono
                />
              </DetailGrid>
              <DetailField
                label="Vehicle"
                value={
                  vehicle
                    ? [vehicle.make, vehicle.model, vehicle.color].filter(Boolean).join(" · ") ||
                      "—"
                    : "—"
                }
              />
              <DetailField label="Plate" value={vehicle?.plateNumber ?? "—"} mono />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Call" />
            <CardBody>
              <DetailGrid>
                <DetailField label="Status" value={callStatusLabel(session)} />
                <DetailField
                  label="Connected at"
                  value={
                    session.callConnectedAt || session.call?.connectedAt
                      ? formatDateTime(
                          (session.callConnectedAt ?? session.call?.connectedAt) as string,
                        )
                      : "—"
                  }
                />
                <DetailField
                  label="Duration"
                  value={
                    session.call?.durationSeconds != null
                      ? `${Math.round(session.call.durationSeconds / 60)} min`
                      : "—"
                  }
                />
                <DetailField
                  label="Operator"
                  value={session.operator?.displayName ?? "Unassigned"}
                />
              </DetailGrid>
              {session.call?.failureReason ? (
                <p className="mt-3 text-xs text-danger">{session.call.failureReason}</p>
              ) : null}
            </CardBody>
          </Card>
        </div>

        {/* Center — map / location */}
        <div className="xl:col-span-5">
          <Card className="h-full">
            <CardHeader
              title="Pilot location"
              description="From pilot-location API — no fabricated GPS movement."
            />
            <CardBody className="space-y-3">
              {pilotLoc?.stale ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-warning-soft/60 px-3 py-2 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Location may be stale
                    {pilotLoc.lastUpdatedAt
                      ? ` (updated ${formatRelative(pilotLoc.lastUpdatedAt)})`
                      : ""}
                    . Treat as last known, not live.
                  </span>
                </div>
              ) : null}
              <LiveLocationPanel
                location={liveLocation}
                availability={liveLocation && !pilotLoc?.stale ? "online" : "offline"}
              />
              {liveLocation ? (
                <p className="font-mono text-[11px] text-muted">
                  {liveLocation.latitude.toFixed(5)}, {liveLocation.longitude.toFixed(5)}
                  {pilotLoc?.location?.accuracy != null
                    ? ` · ±${Math.round(pilotLoc.location.accuracy)}m`
                    : ""}
                </p>
              ) : (
                <p className="text-xs text-muted">
                  No pilot coordinates available for this session.
                </p>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right — controls */}
        <div className="space-y-4 xl:col-span-4">
          <Card>
            <CardHeader title="Call controls" />
            <CardBody className="space-y-3">
              <Button
                className="w-full"
                variant="secondary"
                disabled={closed || busy === "retry"}
                loading={busy === "retry"}
                onClick={() =>
                  void runAction(
                    "retry",
                    () => retryAssistanceCall(session.id),
                    "Call retry requested",
                  )
                }
              >
                <PhoneCall className="h-4 w-4" />
                Retry call
              </Button>
              <Button
                className="w-full"
                variant="danger"
                disabled={closed || busy === "end"}
                loading={busy === "end"}
                onClick={() =>
                  void runAction(
                    "end",
                    async () => {
                      await endAssistanceSession(session.id);
                      router.push("/safety/live-assistance");
                    },
                    "Session ended",
                  )
                }
              >
                <PhoneOff className="h-4 w-4" />
                End session
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Operator notes" />
            <CardBody className="space-y-3">
              <Input
                label="Add note"
                placeholder="What did the customer report?"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={closed}
              />
              <Button
                className="w-full"
                variant="outline"
                disabled={closed || !note.trim() || busy === "note"}
                loading={busy === "note"}
                onClick={() =>
                  void runAction(
                    "note",
                    async () => {
                      await addAssistanceNote(session.id, note.trim());
                      setNote("");
                    },
                    "Note saved",
                  )
                }
              >
                Save note
              </Button>
            </CardBody>
          </Card>

          <Card className="border-red-200">
            <CardHeader
              title="Escalate to SOS"
              description="Creates / escalates a critical safety incident."
            />
            <CardBody className="space-y-3">
              <Input
                label="Escalation notes (optional)"
                placeholder="Reason for SOS escalation"
                value={escalateNotes}
                onChange={(e) => setEscalateNotes(e.target.value)}
                disabled={closed || session.status === "ESCALATED"}
              />
              <Button
                className="w-full"
                variant="danger"
                disabled={closed || session.status === "ESCALATED" || busy === "escalate"}
                loading={busy === "escalate"}
                onClick={() =>
                  void runAction(
                    "escalate",
                    async () => {
                      await escalateAssistanceSession(
                        session.id,
                        escalateNotes.trim() || undefined,
                      );
                      router.push("/safety");
                    },
                    "Escalated to SOS",
                  )
                }
              >
                <ShieldAlert className="h-4 w-4" />
                Escalate to SOS
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
