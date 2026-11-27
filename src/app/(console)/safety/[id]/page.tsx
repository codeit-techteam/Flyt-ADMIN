"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DetailField, DetailGrid } from "@/components/pilots/detail-field";
import { LocationGoogleMap } from "@/components/maps/LocationGoogleMap";
import {
  LocationProjectionMap,
  type MapPinPoint,
} from "@/components/pilots/live-location-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { isAdminMapsConfigured } from "@/config/maps";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SOS_SEVERITY_LABEL,
  SOS_STATUS_LABEL,
  TERMINAL_SOS_STATUSES,
  acknowledgeSosIncident,
  addSosNote,
  asNumber,
  assignSosResponder,
  cancelSosResponder,
  escalateSosIncident,
  expandSosSearch,
  getSosIncident,
  listEligibleSosResponders,
  listSosResponders,
  markSosFalseAlarm,
  personName,
  reassignSosResponder,
  reopenSosIncident,
  resolveSosIncident,
  verifySosAssistance,
} from "@/services/sos";
import type {
  SosEligibleRespondersResult,
  SosIncidentDetail,
  SosLiveSeverity,
  SosLiveStatus,
  SosResponder,
} from "@/types";
import { ResponderStatusBadge } from "@/components/safety/responder-status-badge";
import { ArrowLeft, ExternalLink, Phone, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function statusTone(status: SosLiveStatus): BadgeTone {
  switch (status) {
    case "RESOLVED":
    case "CLOSED":
      return "success";
    case "EMERGENCY_HANDOVER":
    case "NO_RESPONDER_AVAILABLE":
    case "FAILED":
    case "TRIGGERED":
      return "danger";
    case "RESPONDER_EN_ROUTE":
    case "ASSISTANCE_ACTIVE":
    case "RESPONDER_ACCEPTED":
      return "info";
    case "RESPONDER_SEARCHING":
    case "FALSE_ALARM_REVIEW":
      return "warning";
    default:
      return "neutral";
  }
}

function severityTone(severity: SosLiveSeverity): BadgeTone {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "danger";
    case "MEDIUM":
      return "warning";
    default:
      return "neutral";
  }
}

function offerPilotName(offer: SosIncidentDetail["offers"][number]): string {
  return personName(offer.pilot) !== "—"
    ? personName(offer.pilot)
    : offer.pilotId.slice(0, 8);
}

export default function SosIncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const { push } = useToast();
  const [incident, setIncident] = useState<SosIncidentDetail | null>(null);
  const [responders, setResponders] = useState<SosResponder[]>([]);
  const [eligible, setEligible] = useState<SosEligibleRespondersResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [escalateNotes, setEscalateNotes] = useState("");
  const [externalRef, setExternalRef] = useState("");
  const [resolveReason, setResolveReason] = useState("");
  const [assignPilotId, setAssignPilotId] = useState("");
  const [showAllResponders, setShowAllResponders] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [detail, responderRes, eligibleRes] = await Promise.all([
        getSosIncident(params.id),
        listSosResponders({ paged: true, status: "ALL", limit: 100 }),
        listEligibleSosResponders(params.id).catch(() => null),
      ]);
      setIncident(detail);
      setResponders(responderRes.responders);
      setEligible(eligibleRes);
      if (detail?.assignment?.pilotId) {
        setAssignPilotId(detail.assignment.pilotId);
      }
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to load incident", "error");
    } finally {
      setLoading(false);
    }
  }, [params.id, push]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 12_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    void import("@/lib/admin-socket").then(
      ({ ADMIN_SOCKET_EVENTS, connectAdminSocket, subscribeAdminEvents }) => {
        connectAdminSocket();
        unsub = subscribeAdminEvents(
          [
            ADMIN_SOCKET_EVENTS.sosAlert,
            ADMIN_SOCKET_EVENTS.sosUpdate,
            ADMIN_SOCKET_EVENTS.sosLocation,
            ADMIN_SOCKET_EVENTS.sosResponder,
          ],
          (payload) => {
            const data = payload as { incidentId?: string; id?: string } | null;
            const id = data?.incidentId ?? data?.id;
            if (!id || id === params.id) void load();
          },
        );
      },
    );
    return () => unsub?.();
  }, [load, params.id]);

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

  const assignedName = useMemo(() => {
    if (!incident?.assignment) return null;
    const fromOffer = incident.offers.find((o) => o.pilotId === incident.assignment?.pilotId);
    if (fromOffer) return offerPilotName(fromOffer);
    const fromRoster = responders.find((r) => r.pilotId === incident.assignment?.pilotId);
    return fromRoster ? personName(fromRoster.pilot) : incident.assignment.pilotId.slice(0, 8);
  }, [incident, responders]);

  const mapPins: MapPinPoint[] = useMemo(() => {
    if (!incident) return [];
    const pins: MapPinPoint[] = [];
    if (incident.lastLatitude != null && incident.lastLongitude != null) {
      pins.push({
        latitude: incident.lastLatitude,
        longitude: incident.lastLongitude,
        label: incident.locationStale ? "Incident (stale)" : "Incident (live)",
        tone: "danger",
        live: !incident.locationStale,
      });
    } else if (incident.triggerLatitude != null && incident.triggerLongitude != null) {
      pins.push({
        latitude: incident.triggerLatitude,
        longitude: incident.triggerLongitude,
        label: "Trigger",
        tone: "danger",
      });
    }
    if (incident.ride) {
      pins.push({
        latitude: incident.ride.pickupLat,
        longitude: incident.ride.pickupLng,
        label: "Pickup",
        tone: "primary",
      });
      pins.push({
        latitude: incident.ride.dropLat,
        longitude: incident.ride.dropLng,
        label: "Drop",
        tone: "muted",
      });
    }
    if (incident.responderLocation) {
      const stale = incident.responderLocation.freshnessSeconds > 120;
      pins.push({
        latitude: incident.responderLocation.latitude,
        longitude: incident.responderLocation.longitude,
        label: stale ? "Responder (stale)" : "Responder",
        tone: "primary",
        live: !stale,
      });
    }
    return pins;
  }, [incident]);

  const mapsExternalUrl = useMemo(() => {
    if (!incident?.lastLatitude || !incident?.lastLongitude) return null;
    return `https://www.google.com/maps?q=${incident.lastLatitude},${incident.lastLongitude}`;
  }, [incident]);

  const trail = useMemo(() => {
    if (!incident) return [];
    return [...incident.locationHistory]
      .reverse()
      .map((p) => ({ latitude: p.latitude, longitude: p.longitude }));
  }, [incident]);

  if (loading && !incident) {
    return <p className="text-sm text-muted">Loading SOS incident…</p>;
  }

  if (!incident) {
    return (
      <div className="space-y-4">
        <PageHeader title="Incident not found" />
        <Link href="/safety">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to queue
          </Button>
        </Link>
      </div>
    );
  }

  const closed = TERMINAL_SOS_STATUSES.includes(incident.status);
  const hasAssignment = Boolean(incident.assignment);

  return (
    <div className="space-y-4">
      <PageHeader
        title={incident.incidentNumber}
        description={`${incident.incidentType.replaceAll("_", " ")} · ${incident.triggeredByRole}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={!!busy}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Link href="/safety">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Queue
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(incident.status)}>{SOS_STATUS_LABEL[incident.status]}</Badge>
        <Badge tone={severityTone(incident.severity)}>
          {SOS_SEVERITY_LABEL[incident.severity]}
        </Badge>
        {incident.ageLabel ? <Badge tone="neutral">Age {incident.ageLabel}</Badge> : null}
        {incident.responseTimeLabel ? (
          <Badge tone="info">Response {incident.responseTimeLabel}</Badge>
        ) : null}
        {incident.city ? <Badge tone="neutral">{incident.city}</Badge> : null}
        {incident.needsIntervention ? <Badge tone="danger">Needs intervention</Badge> : null}
        {incident.acknowledgedAt ? (
          <Badge tone="info">Acknowledged {formatRelative(incident.acknowledgedAt)}</Badge>
        ) : (
          <Badge tone="danger">Not acknowledged</Badge>
        )}
        {incident.locationStale ? <Badge tone="warning">Location stale</Badge> : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-3">
          <Card>
            <CardHeader title="Parties" />
            <CardBody className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Customer</p>
                <p className="font-medium text-ink">{personName(incident.customer)}</p>
                {incident.customer?.phone ? (
                  <a
                    href={`tel:${incident.customer.phone}`}
                    className="mt-1 inline-flex items-center gap-1 text-xs text-flyt-purple hover:underline"
                  >
                    <Phone className="h-3 w-3" />
                    {formatPhone(incident.customer.phone)}
                  </a>
                ) : null}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Pilot</p>
                <p className="font-medium text-ink">{personName(incident.pilot)}</p>
                {incident.pilot?.phone ? (
                  <a
                    href={`tel:${incident.pilot.phone}`}
                    className="mt-1 inline-flex items-center gap-1 text-xs text-flyt-purple hover:underline"
                  >
                    <Phone className="h-3 w-3" />
                    {formatPhone(incident.pilot.phone)}
                  </a>
                ) : null}
              </div>
              {incident.rideId ? (
                <p className="text-xs text-muted">
                  Ride:{" "}
                  <Link
                    href={`/rides/${incident.rideId}`}
                    className="font-mono text-flyt-purple hover:underline"
                  >
                    {incident.rideId.slice(0, 8)}
                  </Link>
                </p>
              ) : null}
            </CardBody>
          </Card>

          <Card className="border-red-200">
            <CardHeader
              title="Emergency services"
              description="FLYT does not dispatch police. Operators may call 112 and log the reference."
            />
            <CardBody className="space-y-3">
              <a href="tel:112">
                <Button variant="outline" className="w-full border-danger text-danger" size="sm">
                  <Phone className="h-4 w-4" />
                  Call 112
                </Button>
              </a>
              <Input
                label="Escalation notes"
                value={escalateNotes}
                onChange={(e) => setEscalateNotes(e.target.value)}
                placeholder="What did you report?"
                disabled={closed || !!busy}
              />
              <Input
                label="External reference (optional)"
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
                placeholder="112 / PCR reference"
                disabled={closed || !!busy}
              />
              <Button
                className="w-full"
                variant="secondary"
                disabled={closed || !!busy}
                onClick={() =>
                  void runAction(
                    "escalate",
                    () =>
                      escalateSosIncident(incident.id, {
                        notes: escalateNotes || undefined,
                        externalReference: externalRef || undefined,
                      }),
                    "Marked as emergency handover — call 112 if not already done",
                  )
                }
              >
                <ShieldAlert className="h-4 w-4" />
                Record 112 / handover
              </Button>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <Card className="border-red-200">
            <CardHeader title="Location" />
            <CardBody className="space-y-3">
              <DetailGrid>
                <DetailField
                  label="Freshness"
                  value={
                    incident.lastLocationAt
                      ? `${incident.locationStale ? "Stale · " : ""}${formatRelative(incident.lastLocationAt)}`
                      : "No fix"
                  }
                />
                <DetailField
                  label="Last fix"
                  value={
                    incident.lastLocationAt ? formatDateTime(incident.lastLocationAt) : "—"
                  }
                />
                <DetailField
                  label="Coordinates"
                  value={
                    incident.lastLatitude != null && incident.lastLongitude != null
                      ? `${incident.lastLatitude.toFixed(5)}, ${incident.lastLongitude.toFixed(5)}`
                      : "—"
                  }
                />
                <DetailField label="Triggered" value={formatDateTime(incident.createdAt)} />
              </DetailGrid>
              {isAdminMapsConfigured() && mapPins.length > 0 ? (
                <div className="space-y-2">
                  <LocationGoogleMap
                    pins={mapPins.map((p) => ({
                      latitude: p.latitude,
                      longitude: p.longitude,
                      label: p.label,
                    }))}
                    trail={trail}
                    height={280}
                  />
                  {incident.locationStale ? (
                    <p className="text-xs text-warning">
                      GPS stale — last known position shown; treat as not live.
                    </p>
                  ) : (
                    <p className="text-xs text-muted">
                      Live / recent position · updates via socket + 12s poll
                    </p>
                  )}
                </div>
              ) : (
                <LocationProjectionMap
                  pins={mapPins}
                  trail={trail}
                  footer={
                    mapPins[0] ? (
                      <>
                        <p className="truncate text-sm font-semibold text-ink">
                          {incident.locationStale
                            ? "Last known position"
                            : "Live / recent position"}
                        </p>
                        <p className="font-mono text-[11px] text-muted">
                          {mapPins[0].latitude.toFixed(5)}, {mapPins[0].longitude.toFixed(5)}
                        </p>
                      </>
                    ) : undefined
                  }
                />
              )}
              <div className="flex flex-wrap gap-3">
                {mapsExternalUrl ? (
                  <a
                    href={mapsExternalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-flyt-purple hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open in Google Maps
                  </a>
                ) : null}
                {incident.locationShareUrl ? (
                  <a
                    href={incident.locationShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-flyt-purple hover:underline"
                  >
                    Public share link
                  </a>
                ) : null}
              </div>
              {incident.ride ? (
                <DetailGrid>
                  <DetailField label="Pickup" value={incident.ride.pickupAddress ?? "—"} />
                  <DetailField label="Drop" value={incident.ride.dropAddress ?? "—"} />
                </DetailGrid>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Event timeline" />
            <CardBody>
              {(incident.events?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted">No events yet.</p>
              ) : (
                <ol className="space-y-3 text-sm">
                  {[...(incident.events ?? [])].reverse().map((ev) => (
                    <li key={ev.id} className="border-l-2 border-border pl-3">
                      <p className="font-medium text-ink">
                        {ev.eventType.replaceAll("_", " ")}
                        {ev.actorRole ? (
                          <span className="ml-2 text-xs font-normal text-muted">
                            · {ev.actorRole}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted">{formatDateTime(ev.createdAt)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Notifications log" />
            <CardBody className="space-y-2">
              {incident.notifications.length === 0 ? (
                <p className="text-sm text-muted">No notifications recorded.</p>
              ) : (
                incident.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {n.notificationType.replaceAll("_", " ")}
                      </span>
                      <Badge tone={n.deliveryStatus === "DELIVERED" ? "success" : "neutral"}>
                        {n.deliveryStatus}
                      </Badge>
                      <span className="text-muted">{n.channel}</span>
                    </div>
                    <p className="mt-1 text-muted">{formatDateTime(n.createdAt)}</p>
                    {n.failureReason ? (
                      <p className="mt-1 text-danger">{n.failureReason}</p>
                    ) : null}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <Card>
            <CardHeader title="Admin actions" />
            <CardBody className="flex flex-col gap-2">
              <Button
                disabled={closed || !!busy || Boolean(incident.acknowledgedAt)}
                onClick={() =>
                  void runAction(
                    "ack",
                    () => acknowledgeSosIncident(incident.id),
                    "Incident acknowledged",
                  )
                }
              >
                Acknowledge
              </Button>
              <Button
                variant="outline"
                disabled={closed || !!busy}
                onClick={() =>
                  void runAction(
                    "expand",
                    () => expandSosSearch(incident.id),
                    "Search expanded — new offers may go out",
                  )
                }
              >
                Expand search
              </Button>
              <Button
                variant="outline"
                disabled={closed || !!busy || !hasAssignment}
                onClick={() =>
                  void runAction(
                    "verify",
                    () => verifySosAssistance(incident.id),
                    "Assistance verified — compensation estimate created",
                  )
                }
              >
                Verify assistance
              </Button>
              <div className="my-1 border-t border-border" />
              <Input
                label="Operator note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note…"
                disabled={closed || !!busy}
              />
              <Button
                variant="secondary"
                disabled={closed || !!busy || !note.trim()}
                onClick={() =>
                  void runAction(
                    "note",
                    async () => {
                      await addSosNote(incident.id, note.trim());
                      setNote("");
                    },
                    "Note added",
                  )
                }
              >
                Add note
              </Button>
              <div className="my-1 border-t border-border" />
              <Input
                label="Resolve reason"
                value={resolveReason}
                onChange={(e) => setResolveReason(e.target.value)}
                placeholder="Optional reason"
                disabled={closed || !!busy}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  disabled={closed || !!busy}
                  onClick={() =>
                    void runAction(
                      "resolve",
                      () =>
                        resolveSosIncident(incident.id, {
                          reason: resolveReason || undefined,
                        }),
                      "Incident resolved",
                    )
                  }
                >
                  Resolve
                </Button>
                <Button
                  variant="outline"
                  disabled={closed || !!busy}
                  onClick={() =>
                    void runAction(
                      "close",
                      () =>
                        resolveSosIncident(incident.id, {
                          reason: resolveReason || undefined,
                          close: true,
                        }),
                      "Incident closed",
                    )
                  }
                >
                  Resolve & close
                </Button>
              </div>
              <Button
                variant="outline"
                disabled={closed || !!busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      "Mark this incident as a false alarm? This closes the case.",
                    )
                  ) {
                    return;
                  }
                  void runAction(
                    "false-alarm",
                    () =>
                      markSosFalseAlarm(
                        incident.id,
                        resolveReason || "Marked false alarm by operator",
                      ),
                    "Marked as false alarm",
                  );
                }}
              >
                Mark false alarm
              </Button>
              {closed ? (
                <Button
                  variant="secondary"
                  disabled={!!busy}
                  onClick={() => {
                    if (!window.confirm("Reopen this incident for further action?")) return;
                    void runAction(
                      "reopen",
                      () =>
                        reopenSosIncident(
                          incident.id,
                          resolveReason || "Reopened by operator",
                        ),
                      "Incident reopened",
                    );
                  }}
                >
                  Reopen incident
                </Button>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Responder assignment"
              description={
                hasAssignment
                  ? `${assignedName ?? "Assigned"} · ${incident.assignment?.status}`
                  : "No responder assigned"
              }
            />
            <CardBody className="space-y-3">
              {incident.offers.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Offers ({incident.offers.length})
                  </p>
                  {incident.offers.slice(0, 8).map((offer) => (
                    <div
                      key={offer.id}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-ink">{offerPilotName(offer)}</p>
                        <p className="text-muted">
                          {asNumber(offer.distanceMeters) != null
                            ? `${Math.round(asNumber(offer.distanceMeters)!)} m`
                            : "—"}
                          {offer.estimatedEtaSeconds
                            ? ` · ETA ${Math.round(offer.estimatedEtaSeconds / 60)}m`
                            : ""}
                        </p>
                      </div>
                      <Badge
                        tone={
                          offer.offerStatus === "ACCEPTED"
                            ? "success"
                            : offer.offerStatus === "PENDING"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {offer.offerStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : null}

              {eligible && eligible.eligible.length === 0 ? (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-900">
                  <p className="font-semibold">
                    {eligible.unavailableSummary.reason ??
                      "No eligible responders currently available"}
                  </p>
                  <p>
                    Opted-in {eligible.unavailableSummary.optedIn} · online{" "}
                    {eligible.unavailableSummary.online} · fresh GPS{" "}
                    {eligible.unavailableSummary.freshGps} · busy{" "}
                    {eligible.unavailableSummary.busy} · outside radius{" "}
                    {eligible.unavailableSummary.outsideRadius}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={closed || !!busy}
                      onClick={() =>
                        void runAction(
                          "expand",
                          () => expandSosSearch(incident.id),
                          "Search radius expanded",
                        )
                      }
                    >
                      Expand search
                    </Button>
                    <Link href="/safety/responders">
                      <Button size="sm" variant="ghost">
                        Investigate responders
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : null}

              {eligible && eligible.eligible.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Eligible nearby ({eligible.eligible.length})
                  </p>
                  {eligible.eligible.slice(0, 6).map((r) => (
                    <button
                      key={r.pilotId}
                      type="button"
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                        assignPilotId === r.pilotId
                          ? "border-flyt-purple bg-flyt-purple-soft/40"
                          : "border-border hover:bg-muted/10"
                      }`}
                      onClick={() => setAssignPilotId(r.pilotId)}
                      disabled={closed || !!busy}
                    >
                      <div>
                        <p className="font-medium text-ink">{personName(r.pilot)}</p>
                        <p className="text-muted">
                          {r.distanceMeters != null ? `${r.distanceMeters} m` : "—"}
                          {r.estimatedEtaSeconds
                            ? ` · ETA ${Math.round(r.estimatedEtaSeconds / 60)}m`
                            : ""}
                          {r.locationFresh === false ? " · stale GPS" : ""}
                        </p>
                      </div>
                      <ResponderStatusBadge status={r.opsStatus} />
                    </button>
                  ))}
                </div>
              ) : null}

              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={showAllResponders}
                  onChange={(e) => setShowAllResponders(e.target.checked)}
                />
                Show all opted-in responders (including ineligible)
              </label>

              <Select
                label="Responder"
                value={assignPilotId}
                onChange={(e) => setAssignPilotId(e.target.value)}
                disabled={closed || !!busy}
              >
                <option value="">Select responder…</option>
                {(showAllResponders ? responders : eligible?.eligible ?? responders.filter((r) => r.assignable !== false)).map(
                  (r) => (
                    <option key={r.pilotId} value={r.pilotId} disabled={r.assignable === false && !showAllResponders}>
                      {personName(r.pilot)}
                      {r.opsStatus ? ` · ${r.opsStatus}` : ` · ${r.pilot.availability}`}
                      {r.distanceMeters != null ? ` · ${r.distanceMeters}m` : ""}
                      {asNumber(r.reliabilityScore) != null
                        ? ` · score ${asNumber(r.reliabilityScore)!.toFixed(0)}`
                        : ""}
                      {r.assignable === false ? " (not assignable)" : ""}
                    </option>
                  ),
                )}
              </Select>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  disabled={closed || !!busy || !assignPilotId || hasAssignment}
                  onClick={() =>
                    void runAction(
                      "assign",
                      () => assignSosResponder(incident.id, assignPilotId),
                      "Responder assigned",
                    )
                  }
                >
                  Assign
                </Button>
                <Button
                  variant="outline"
                  disabled={closed || !!busy || !assignPilotId || !hasAssignment}
                  onClick={() =>
                    void runAction(
                      "reassign",
                      () => reassignSosResponder(incident.id, assignPilotId),
                      "Responder reassigned",
                    )
                  }
                >
                  Reassign
                </Button>
              </div>
              {hasAssignment ? (
                <Button
                  variant="outline"
                  disabled={closed || !!busy}
                  onClick={() => {
                    const reason = window.prompt("Cancel assignment reason (optional)") ?? undefined;
                    void runAction(
                      "cancel-responder",
                      () => cancelSosResponder(incident.id, reason || undefined),
                      "Responder assignment cancelled",
                    );
                  }}
                >
                  Cancel assignment
                </Button>
              ) : null}
              <Link
                href="/safety/responders"
                className="block text-xs font-medium text-flyt-purple hover:underline"
              >
                Open SOS Responders roster
              </Link>
            </CardBody>
          </Card>

          {incident.compensation ? (
            <Card>
              <CardHeader title="Compensation" />
              <CardBody className="space-y-2 text-sm">
                <p>
                  Total:{" "}
                  <span className="font-semibold tabular-nums">
                    ₹{asNumber(incident.compensation.totalReward)?.toFixed(0) ?? "—"}
                  </span>
                </p>
                <Badge tone="warning">{incident.compensation.approvalStatus}</Badge>
                <Link
                  href="/safety/compensation"
                  className="block text-xs font-medium text-flyt-purple hover:underline"
                >
                  Open compensation queue
                </Link>
              </CardBody>
            </Card>
          ) : null}

          {incident.operatorActions.length > 0 ? (
            <Card>
              <CardHeader title="Operator actions" />
              <CardBody className="space-y-2">
                {incident.operatorActions.slice(0, 10).map((a) => (
                  <div key={a.id} className="border-l-2 border-border pl-3 text-xs">
                    <p className="font-medium text-ink">
                      {a.actionType.replaceAll("_", " ")}
                    </p>
                    {a.notes ? <p className="text-muted">{a.notes}</p> : null}
                    <p className="text-muted">{formatDateTime(a.createdAt)}</p>
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
