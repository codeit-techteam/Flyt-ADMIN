"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DetailField, DetailGrid } from "@/components/pilots/detail-field";
import { LiveLocationPanel } from "@/components/pilots/live-location-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_PRIORITY_LABEL,
  SAFETY_ASSISTANCE_STATUS_LABEL,
  addAssistanceNote,
  endAssistanceSession,
  escalateAssistanceSession,
  getAssistancePilotLocation,
  getAssistanceTimeline,
  getSafetyAssistanceSession,
  listSafetyOperators,
  reassignAssistanceSession,
  retryAssistanceCall,
  sessionCustomerName,
  sessionPilotName,
  updateAssistancePriority,
} from "@/services/safety-assistance";
import type {
  PilotLiveLocation,
  SafetyAssistanceEvent,
  SafetyAssistancePriority,
  SafetyAssistanceSession,
  SafetyAssistanceStatus,
  SafetyOperator,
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

function priorityTone(priority: SafetyAssistancePriority): BadgeTone {
  switch (priority) {
    case "CRITICAL":
      return "danger";
    case "HIGH":
      return "warning";
    case "MEDIUM":
      return "info";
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

function eventLabel(eventType: string): string {
  return eventType.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export default function AssistanceSessionWorkspacePage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { push } = useToast();
  const [session, setSession] = useState<SafetyAssistanceSession | null>(null);
  const [pilotLoc, setPilotLoc] = useState<SafetyPilotLocationResult | null>(null);
  const [timeline, setTimeline] = useState<SafetyAssistanceEvent[]>([]);
  const [operators, setOperators] = useState<SafetyOperator[]>([]);
  const [note, setNote] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [escalateNotes, setEscalateNotes] = useState("");
  const [reassignTo, setReassignTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    try {
      const [s, events, ops] = await Promise.all([
        getSafetyAssistanceSession(params.sessionId),
        getAssistanceTimeline(params.sessionId),
        listSafetyOperators(),
      ]);
      setSession(s);
      setTimeline(events);
      setOperators(ops.operators.filter((o) => o.isAvailable && o.operatorStatus === "AVAILABLE"));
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
  }, [load]);

  useEffect(() => {
    const intervalMs = socketConnected ? 25_000 : 10_000;
    const timer = setInterval(() => void load({ quiet: true }), intervalMs);
    return () => clearInterval(timer);
  }, [load, socketConnected]);

  useEffect(() => {
    let unsubEvents: (() => void) | undefined;
    let unsubStatus: (() => void) | undefined;
    void import("@/lib/admin-socket").then(
      ({
        ADMIN_SOCKET_EVENTS,
        connectAdminSocket,
        onAdminSocketStatus,
        subscribeAdminEvents,
      }) => {
        connectAdminSocket();
        unsubStatus = onAdminSocketStatus((s) => setSocketConnected(s === "connected"));
        unsubEvents = subscribeAdminEvents(
          [
            ADMIN_SOCKET_EVENTS.safetyRequest,
            ADMIN_SOCKET_EVENTS.safetySession,
            ADMIN_SOCKET_EVENTS.safetyCall,
            ADMIN_SOCKET_EVENTS.safetyPilot,
          ],
          (payload) => {
            const data = payload as { sessionId?: string } | null;
            if (!data?.sessionId || data.sessionId === params.sessionId) {
              void load({ quiet: true });
            }
          },
        );
      },
    );
    return () => {
      unsubEvents?.();
      unsubStatus?.();
    };
  }, [load, params.sessionId]);

  const runAction = async (key: string, action: () => Promise<unknown>, successMsg: string) => {
    setBusy(key);
    try {
      await action();
      push(successMsg, "success");
      await load({ quiet: true });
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
        description="Operator workspace — customer context, pilot location, timeline, and safety actions."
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
        <Badge tone={priorityTone(session.priority)}>
          {SAFETY_ASSISTANCE_PRIORITY_LABEL[session.priority]}
        </Badge>
        <Badge tone={callConnected ? "success" : "neutral"}>
          Call: {callStatusLabel(session)}
        </Badge>
        {session.call ? (
          <Badge tone={session.call.isProductionVoice ? "success" : "warning"}>
            Voice: {session.call.provider}
            {session.call.isProductionVoice ? "" : " (not production)"}
          </Badge>
        ) : null}
        <Badge tone={socketConnected ? "success" : "warning"}>
          {socketConnected ? "Live updates" : "Polling"}
        </Badge>
        {session.closedReason ? (
          <Badge tone="neutral">Closed: {session.closedReason.replaceAll("_", " ")}</Badge>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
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
                <DetailField label="Customer ID" value={session.customerId.slice(0, 8)} mono />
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
              <Link
                href={`/rides/${session.rideId}`}
                className="text-xs font-semibold text-flyt-purple hover:underline"
              >
                Open ride details
              </Link>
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
        </div>

        <div className="space-y-4 xl:col-span-5">
          <Card className="h-full">
            <CardHeader
              title="Live map"
              description="Pilot GPS from backend — never fabricated movement."
            />
            <CardBody className="space-y-3">
              {pilotLoc?.stale ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-warning-soft/60 px-3 py-2 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Last location update
                    {pilotLoc.lastUpdatedAt
                      ? `: ${formatRelative(pilotLoc.lastUpdatedAt)}`
                      : " unavailable"}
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
              <p className="text-[11px] text-muted">
                Customer live GPS is not streamed on assistance sessions; ride pickup is the
                known customer point until a dedicated customer location feed is enabled.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Session timeline" description="Backend audit events only." />
            <CardBody>
              {timeline.length === 0 ? (
                <p className="text-xs text-muted">No timeline events yet.</p>
              ) : (
                <ol className="space-y-2">
                  {timeline.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex gap-3 border-l-2 border-flyt-purple/20 pl-3 text-xs"
                    >
                      <span className="shrink-0 font-mono text-muted">
                        {formatDateTime(ev.createdAt)}
                      </span>
                      <span className="font-medium text-ink">{eventLabel(ev.eventType)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <Card>
            <CardHeader title="Call controls" />
            <CardBody className="space-y-3">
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
                  label="Operator"
                  value={session.operator?.displayName ?? "Unassigned"}
                />
              </DetailGrid>
              {session.call?.failureReason ? (
                <p className="text-xs text-danger">{session.call.failureReason}</p>
              ) : null}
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
              <Input
                label="Resolution reason (required to end)"
                placeholder="Why is assistance being closed?"
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                disabled={closed}
              />
              <Button
                className="w-full"
                variant="danger"
                disabled={closed || !resolutionNotes.trim() || busy === "end"}
                loading={busy === "end"}
                onClick={() =>
                  void runAction(
                    "end",
                    async () => {
                      await endAssistanceSession(session.id, resolutionNotes.trim());
                      router.push("/safety/live-assistance");
                    },
                    "Session ended",
                  )
                }
              >
                <PhoneOff className="h-4 w-4" />
                Resolve & end session
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Priority & reassignment" />
            <CardBody className="space-y-3">
              <Select
                aria-label="Session priority"
                value={session.priority}
                disabled={closed || busy === "priority"}
                onChange={(e) => {
                  const priority = e.target.value as SafetyAssistancePriority;
                  void runAction(
                    "priority",
                    () => updateAssistancePriority(session.id, priority),
                    "Priority updated",
                  );
                }}
              >
                {(["CRITICAL", "HIGH", "MEDIUM", "NORMAL"] as SafetyAssistancePriority[]).map(
                  (p) => (
                    <option key={p} value={p}>
                      {SAFETY_ASSISTANCE_PRIORITY_LABEL[p]}
                    </option>
                  ),
                )}
              </Select>
              <Select
                aria-label="Reassign operator"
                value={reassignTo}
                disabled={closed || callConnected || busy === "reassign"}
                onChange={(e) => setReassignTo(e.target.value)}
              >
                <option value="">Select available operator…</option>
                {operators.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.displayName}
                  </option>
                ))}
              </Select>
              <Button
                className="w-full"
                variant="outline"
                disabled={closed || callConnected || !reassignTo || busy === "reassign"}
                loading={busy === "reassign"}
                onClick={() =>
                  void runAction(
                    "reassign",
                    () => reassignAssistanceSession(session.id, reassignTo),
                    "Session reassigned",
                  )
                }
              >
                Reassign operator
              </Button>
              {callConnected ? (
                <p className="text-[11px] text-muted">
                  Reassign is blocked while a call is connected.
                </p>
              ) : null}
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
              description="Creates or links a critical safety incident. Does not fake emergency contact calls."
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
                onClick={() => {
                  if (
                    !window.confirm(
                      "Escalate this assistance session to SOS? A safety incident will be created or linked.",
                    )
                  ) {
                    return;
                  }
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
                  );
                }}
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
