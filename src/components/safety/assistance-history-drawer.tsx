"use client";

import { DetailField, DetailGrid } from "@/components/pilots/detail-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  SAFETY_ASSISTANCE_PRIORITY_LABEL,
  SAFETY_ASSISTANCE_STATUS_LABEL,
  addAssistanceNote,
  getAssistanceInvestigation,
  sessionCustomerName,
  sessionPilotName,
} from "@/services/safety-assistance";
import type {
  SafetyAssistanceInvestigation,
  SafetyAssistanceNoteType,
  SafetyAssistanceStatus,
} from "@/types";
import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function statusTone(status: SafetyAssistanceStatus): BadgeTone {
  switch (status) {
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "neutral";
    case "FAILED":
      return "danger";
    case "ESCALATED":
      return "danger";
    default:
      return "info";
  }
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

const NOTE_TYPES: Array<{ value: SafetyAssistanceNoteType; label: string }> = [
  { value: "INVESTIGATION", label: "Investigation" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "OPERATIONAL", label: "Operational" },
  { value: "RESOLUTION", label: "Resolution" },
  { value: "GENERAL", label: "General" },
];

export function AssistanceHistoryDrawer({
  sessionId,
  open,
  onClose,
  onNoteAdded,
}: {
  sessionId: string | null;
  open: boolean;
  onClose: () => void;
  onNoteAdded?: () => void;
}) {
  const [detail, setDetail] = useState<SafetyAssistanceInvestigation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteType, setNoteType] = useState<SafetyAssistanceNoteType>("INVESTIGATION");
  const [savingNote, setSavingNote] = useState(false);

  const load = useCallback(async () => {
    if (!sessionId || !open) return;
    setLoading(true);
    setError(null);
    try {
      setDetail(await getAssistanceInvestigation(sessionId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load investigation");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId, open]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open) {
      setNote("");
      setNoteType("INVESTIGATION");
    }
  }, [open]);

  async function submitNote() {
    if (!sessionId || !note.trim()) return;
    setSavingNote(true);
    try {
      await addAssistanceNote(sessionId, note.trim(), noteType);
      setNote("");
      await load();
      onNoteAdded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setSavingNote(false);
    }
  }

  if (!open) return null;

  const session = detail?.session;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close drawer overlay"
        className="absolute inset-0 bg-ink/40"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-3xl flex-col border-l border-border bg-surface shadow-[var(--shadow-overlay)]">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Session investigation</h2>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {sessionId?.slice(0, 8) ?? "—"}
              {session ? ` · ${SAFETY_ASSISTANCE_STATUS_LABEL[session.status]}` : ""}
            </p>
          </div>
          <Button variant="ghost" size="sm" aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-muted/20" />
              ))}
            </div>
          ) : error && !detail ? (
            <div className="rounded-xl border border-red-200 bg-danger-soft/40 px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : session && detail ? (
            <>
              {detail.isActive ? (
                <div className="rounded-xl border border-amber-200 bg-warning-soft/50 px-4 py-3 text-sm text-warning">
                  This session is still active. History is read-only — open Live Assistance to operate
                  it.
                  <div className="mt-2">
                    <Link href={`/safety/live-assistance/${session.id}`}>
                      <Button size="sm" variant="secondary">
                        Open in Live Assistance
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : null}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Overview
                </h3>
                <DetailGrid>
                  <DetailField label="Session ID" value={session.id} mono />
                  <DetailField
                    label="Status"
                    value={
                      <Badge tone={statusTone(session.status)}>
                        {SAFETY_ASSISTANCE_STATUS_LABEL[session.status]}
                      </Badge>
                    }
                  />
                  <DetailField
                    label="Priority"
                    value={SAFETY_ASSISTANCE_PRIORITY_LABEL[session.priority]}
                  />
                  <DetailField
                    label="Closed reason"
                    value={session.closedReason?.replaceAll("_", " ") ?? "—"}
                  />
                  <DetailField label="Requested" value={formatDateTime(session.requestedAt)} />
                  <DetailField
                    label="Accepted / assigned"
                    value={session.assignedAt ? formatDateTime(session.assignedAt) : "—"}
                  />
                  <DetailField
                    label="Ended"
                    value={session.closedAt ? formatDateTime(session.closedAt) : "—"}
                  />
                  <DetailField
                    label="Response time"
                    value={formatDuration(session.responseSeconds ?? session.waitingSeconds)}
                  />
                  <DetailField
                    label="Handle duration"
                    value={formatDuration(session.handleSeconds)}
                  />
                  <DetailField label="City" value={session.city ?? session.operator?.city ?? "—"} />
                  <DetailField
                    label="Escalation"
                    value={
                      session.linkedIncidentId || session.status === "ESCALATED" ? "Yes" : "No"
                    }
                  />
                </DetailGrid>
                {session.resolutionNotes ? (
                  <DetailField label="Resolution notes" value={session.resolutionNotes} />
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Customer
                </h3>
                <DetailGrid>
                  <DetailField label="Name" value={sessionCustomerName(session)} />
                  <DetailField label="Customer ID" value={session.customerId} mono />
                  <DetailField
                    label="Phone"
                    value={
                      session.customer?.phone ? formatPhone(session.customer.phone) : "—"
                    }
                  />
                  <DetailField
                    label="Related ride"
                    value={session.ride?.rideNumber ?? session.rideId.slice(0, 8)}
                    mono
                  />
                </DetailGrid>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/customers/${session.customerId}`}>
                    <Button size="sm" variant="outline">
                      Customer profile <ExternalLink className="ml-1 h-3 w-3" />
                    </Button>
                  </Link>
                  <Link href={`/rides/${session.rideId}`}>
                    <Button size="sm" variant="outline">
                      Ride detail <ExternalLink className="ml-1 h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Operator
                </h3>
                {session.operator ? (
                  <>
                    <DetailGrid>
                      <DetailField label="Name" value={session.operator.displayName} />
                      <DetailField label="Operator ID" value={session.operator.id} mono />
                      <DetailField
                        label="Phone"
                        value={
                          session.operator.phone ? formatPhone(session.operator.phone) : "—"
                        }
                      />
                      <DetailField
                        label="Assigned at"
                        value={session.assignedAt ? formatDateTime(session.assignedAt) : "—"}
                      />
                    </DetailGrid>
                    <Link href="/safety/operators">
                      <Button size="sm" variant="outline">
                        Operator management <ExternalLink className="ml-1 h-3 w-3" />
                      </Button>
                    </Link>
                  </>
                ) : (
                  <p className="text-sm text-muted">No operator was assigned.</p>
                )}
              </section>

              {detail.assignmentHistory.length > 0 ? (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Assignment history
                  </h3>
                  <ul className="space-y-2">
                    {detail.assignmentHistory.map((row, idx) => (
                      <li
                        key={`${row.timestamp}-${idx}`}
                        className="rounded-xl border border-border px-3 py-2 text-sm"
                      >
                        <div className="font-medium text-ink">
                          {row.eventType.replaceAll("_", " ")}
                        </div>
                        <div className="text-xs text-muted">
                          {row.previousOperatorName ?? "—"} → {row.newOperatorName ?? "—"}
                          {" · "}
                          {formatDateTime(row.timestamp)}
                        </div>
                        {row.reason ? (
                          <div className="mt-1 text-xs text-muted">Reason: {row.reason}</div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Call / interaction
                </h3>
                {detail.calls.length === 0 ? (
                  <p className="text-sm text-muted">No call records for this session.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.calls.map((call) => (
                      <li
                        key={call.id}
                        className="rounded-xl border border-border px-3 py-2 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={call.status === "CONNECTED" || call.status === "ENDED" ? "success" : call.status === "FAILED" ? "danger" : "neutral"}>
                            {call.status}
                          </Badge>
                          <span className="text-xs text-muted">
                            Provider: {call.provider}
                            {!call.isProductionVoice ? " (development / non-production)" : ""}
                          </span>
                        </div>
                        <DetailGrid>
                          <DetailField
                            label="Initiated"
                            value={call.startedAt ? formatDateTime(call.startedAt) : "—"}
                          />
                          <DetailField
                            label="Connected"
                            value={call.connectedAt ? formatDateTime(call.connectedAt) : "—"}
                          />
                          <DetailField
                            label="Ended"
                            value={call.endedAt ? formatDateTime(call.endedAt) : "—"}
                          />
                          <DetailField
                            label="Duration"
                            value={formatDuration(call.durationSeconds)}
                          />
                          <DetailField
                            label="Reference"
                            value={call.providerCallId ?? "—"}
                            mono
                          />
                          <DetailField
                            label="Failure"
                            value={call.failureReason ?? "—"}
                          />
                        </DetailGrid>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {detail.sosIncident ? (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Linked SOS incident
                  </h3>
                  <DetailGrid>
                    <DetailField label="Incident ID" value={detail.sosIncident.id} mono />
                    <DetailField label="Status" value={detail.sosIncident.status} />
                    <DetailField
                      label="Type"
                      value={detail.sosIncident.incidentType ?? "—"}
                    />
                    <DetailField
                      label="Created"
                      value={formatDateTime(detail.sosIncident.createdAt)}
                    />
                    <DetailField
                      label="Resolved"
                      value={
                        detail.sosIncident.resolvedAt
                          ? formatDateTime(detail.sosIncident.resolvedAt)
                          : "—"
                      }
                    />
                    <DetailField
                      label="Responder pilot"
                      value={detail.sosIncident.assignedResponderPilotId ?? "—"}
                      mono
                    />
                  </DetailGrid>
                  <Link href={`/safety/${detail.sosIncident.id}`}>
                    <Button size="sm" variant="outline">
                      Open SOS incident <ExternalLink className="ml-1 h-3 w-3" />
                    </Button>
                  </Link>
                </section>
              ) : null}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Timeline
                </h3>
                {detail.timeline.length === 0 ? (
                  <p className="text-sm text-muted">No recorded events.</p>
                ) : (
                  <ol className="relative space-y-3 border-l border-border pl-4">
                    {detail.timeline.map((event) => (
                      <li key={event.id} className="relative">
                        <span className="absolute -left-[1.28rem] top-1.5 h-2.5 w-2.5 rounded-full bg-flyt-purple" />
                        <div className="text-sm font-medium text-ink">
                          {event.eventType.replaceAll("_", " ")}
                        </div>
                        <div className="text-xs text-muted">
                          {formatDateTime(event.createdAt)} · {formatRelative(event.createdAt)}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Investigation notes (internal)
                </h3>
                {detail.notes.length === 0 ? (
                  <p className="text-sm text-muted">No investigation notes yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.notes.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-xl border border-border bg-canvas/60 px-3 py-2 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="info">{n.noteType.replaceAll("_", " ")}</Badge>
                          <span className="text-xs text-muted">
                            {formatDateTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-ink">{n.content}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="space-y-2 rounded-xl border border-border p-3">
                  <Select
                    aria-label="Note type"
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as SafetyAssistanceNoteType)}
                  >
                    {NOTE_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    aria-label="Investigation note"
                    placeholder="Add an immutable investigation note…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={!note.trim() || savingNote}
                    onClick={() => void submitNote()}
                  >
                    {savingNote ? "Saving…" : "Add note"}
                  </Button>
                  <p className="text-[11px] text-muted">
                    Notes are append-only. Corrections should be added as a new note.
                  </p>
                </div>
                {error ? (
                  <p className="text-xs text-danger">{error}</p>
                ) : null}
              </section>

              <section className="space-y-2 pb-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Pilot
                </h3>
                <DetailGrid>
                  <DetailField label="Name" value={sessionPilotName(session)} />
                  <DetailField label="Pilot ID" value={session.pilotId ?? "—"} mono />
                </DetailGrid>
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
