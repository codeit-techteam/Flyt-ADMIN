"use client";

import { DetailField, DetailGrid } from "@/components/pilots/detail-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatRelative } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import {
  addSafetyIncidentReportNote,
  assignSafetyIncidentReport,
  closeSafetyIncidentReport,
  escalateSafetyIncidentReport,
  getSafetyIncidentReport,
  listSafetyReportAssignees,
  reopenSafetyIncidentReport,
  resolveSafetyIncidentReport,
  updateSafetyIncidentReportSeverity,
  updateSafetyIncidentReportStatus,
  type SafetyIncidentReportDetail,
  type SafetyReportAssignee,
  type SafetyReportSeverity,
} from "@/services/sos";
import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function statusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case "RESOLVED":
    case "CLOSED":
      return "success";
    case "REJECTED":
      return "danger";
    case "ESCALATED":
    case "CRITICAL":
      return "danger";
    case "UNDER_REVIEW":
    case "UNDER_INVESTIGATION":
    case "NEEDS_INFO":
    case "ACKNOWLEDGED":
      return "warning";
    default:
      return "neutral";
  }
}

function severityTone(severity: string): BadgeTone {
  switch (severity.toUpperCase()) {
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

function labelize(value: string): string {
  return value.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

const NOTE_TYPES = [
  { value: "INTERNAL", label: "Internal note" },
  { value: "INVESTIGATION", label: "Investigation update" },
  { value: "RESOLUTION", label: "Resolution note" },
] as const;

const RESOLUTION_CATEGORIES = [
  "substantiated",
  "unsubstantiated",
  "partially_substantiated",
  "policy_violation",
  "coaching_issued",
  "no_action",
  "referred_external",
  "duplicate",
  "other",
].map((v) => ({ value: v, label: labelize(v) }));

export function IncidentReportDrawer({
  reportId,
  open,
  onClose,
  onChanged,
}: {
  reportId: string | null;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const { push } = useToast();
  const [detail, setDetail] = useState<SafetyIncidentReportDetail | null>(null);
  const [assignees, setAssignees] = useState<SafetyReportAssignee[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [note, setNote] = useState("");
  const [noteType, setNoteType] = useState<(typeof NOTE_TYPES)[number]["value"]>("INTERNAL");
  const [assignTo, setAssignTo] = useState("");
  const [severity, setSeverity] = useState<SafetyReportSeverity>("MEDIUM");
  const [severityReason, setSeverityReason] = useState("");
  const [escalateReason, setEscalateReason] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [resolveCategory, setResolveCategory] = useState("other");
  const [resolveSummary, setResolveSummary] = useState("");
  const [actionTaken, setActionTaken] = useState("");

  const [confirm, setConfirm] = useState<null | {
    title: string;
    description: string;
    action: () => Promise<void>;
  }>(null);

  const load = useCallback(async () => {
    if (!reportId || !open) return;
    setLoading(true);
    setError(null);
    try {
      const [d, a] = await Promise.all([
        getSafetyIncidentReport(reportId),
        listSafetyReportAssignees().catch(() => [] as SafetyReportAssignee[]),
      ]);
      setDetail(d);
      setAssignees(a);
      setAssignTo(d.assignedToAdminId ?? "");
      setSeverity((d.severity?.toUpperCase() as SafetyReportSeverity) || "MEDIUM");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [reportId, open]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open) {
      setNote("");
      setSeverityReason("");
      setEscalateReason("");
      setReopenReason("");
      setResolveSummary("");
      setActionTaken("");
      setConfirm(null);
    }
  }, [open]);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await fn();
      push(success, "success");
      await load();
      onChanged?.();
    } catch (err) {
      push(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  if (!open) return null;

  const status = (detail?.status ?? "").toUpperCase();
  const canAck = status === "SUBMITTED";
  const canInvestigate = ["SUBMITTED", "ACKNOWLEDGED", "UNDER_REVIEW", "NEEDS_INFO", "ESCALATED"].includes(
    status,
  );
  const canNeedsInfo = ["ACKNOWLEDGED", "UNDER_REVIEW", "UNDER_INVESTIGATION"].includes(status);
  const canEscalate = ["UNDER_REVIEW", "UNDER_INVESTIGATION", "NEEDS_INFO"].includes(status);
  const canResolve = ["UNDER_REVIEW", "UNDER_INVESTIGATION", "ESCALATED"].includes(status);
  const canClose = status === "RESOLVED";
  const canReopen = ["RESOLVED", "CLOSED", "REJECTED"].includes(status);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close drawer" className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-[var(--shadow-overlay)]">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Investigation</p>
            <h2 className="truncate text-lg font-semibold text-ink">
              {detail?.reportNumber ?? detail?.referenceId ?? "Safety report"}
            </h2>
            {detail ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone={statusTone(detail.status)}>{labelize(detail.status)}</Badge>
                <Badge tone={severityTone(detail.severity ?? "MEDIUM")}>
                  {labelize(detail.severity ?? "MEDIUM")}
                </Badge>
                <Badge tone="neutral">{labelize(detail.category)}</Badge>
              </div>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? <p className="text-sm text-muted">Loading report…</p> : null}
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
              <div className="mt-2">
                <Button size="sm" variant="secondary" onClick={() => void load()}>
                  Retry
                </Button>
              </div>
            </div>
          ) : null}

          {detail ? (
            <div className="space-y-6">
              <section>
                <h3 className="mb-2 text-sm font-semibold text-ink">Overview</h3>
                <DetailGrid>
                  <DetailField label="Submitted" value={formatDateTime(detail.createdAt)} />
                  <DetailField
                    label="Updated"
                    value={detail.updatedAt ? formatRelative(detail.updatedAt) : "—"}
                  />
                  <DetailField label="Reported by" value={`${detail.reporterRole ?? "—"} · ${detail.reporterName ?? "—"}`} />
                  <DetailField label="Subject" value={detail.subjectName ?? "—"} />
                  <DetailField label="Assigned to" value={detail.assignedToName ?? "Unassigned"} />
                  <DetailField
                    label="Contact preference"
                    value={detail.preferredContactMethod ? labelize(detail.preferredContactMethod) : "—"}
                  />
                </DetailGrid>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-ink">Report description</h3>
                <p className="whitespace-pre-wrap rounded-lg border border-border bg-canvas/60 p-3 text-sm text-ink">
                  {detail.description}
                </p>
                {detail.evidenceUri ? (
                  <a
                    href={detail.evidenceUri}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-sm text-flyt-purple hover:underline"
                  >
                    View attachment <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </section>

              {detail.rideContext ? (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-ink">Ride context</h3>
                  <DetailGrid>
                    <DetailField
                      label="Ride"
                      value={
                        <Link
                          href={`/rides/${detail.rideContext.id}`}
                          className="text-flyt-purple hover:underline"
                        >
                          {detail.rideContext.rideNumber ?? detail.rideContext.id.slice(0, 8)}
                        </Link>
                      }
                    />
                    <DetailField label="Status" value={detail.rideContext.status} />
                    <DetailField label="Pickup" value={detail.rideContext.pickupAddress ?? "—"} />
                    <DetailField label="Drop" value={detail.rideContext.dropAddress ?? "—"} />
                    <DetailField
                      label="Customer"
                      value={detail.rideContext.customer?.name ?? "—"}
                    />
                    <DetailField label="Pilot" value={detail.rideContext.pilot?.name ?? "—"} />
                    <DetailField
                      label="Vehicle"
                      value={
                        detail.rideContext.vehicle
                          ? `${detail.rideContext.vehicle.make} ${detail.rideContext.vehicle.model} · ${detail.rideContext.vehicle.plateNumber}`
                          : "—"
                      }
                    />
                  </DetailGrid>
                </section>
              ) : null}

              {detail.latitude != null && detail.longitude != null ? (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-ink">Location</h3>
                  <DetailGrid>
                    <DetailField label="Coordinates" value={`${detail.latitude}, ${detail.longitude}`} />
                    <DetailField
                      label="Accuracy"
                      value={detail.accuracy != null ? `${detail.accuracy} m` : "—"}
                    />
                  </DetailGrid>
                  <a
                    href={`https://www.google.com/maps?q=${detail.latitude},${detail.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-sm text-flyt-purple hover:underline"
                  >
                    Open in Maps <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </section>
              ) : null}

              <section className="space-y-3 rounded-xl border border-border p-3">
                <h3 className="text-sm font-semibold text-ink">Workflow actions</h3>
                <div className="flex flex-wrap gap-2">
                  {canAck ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => updateSafetyIncidentReportStatus(detail.id, "ACKNOWLEDGED"),
                          "Report acknowledged",
                        )
                      }
                    >
                      Acknowledge
                    </Button>
                  ) : null}
                  {canInvestigate ? (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            updateSafetyIncidentReportStatus(detail.id, "UNDER_INVESTIGATION"),
                          "Investigation started",
                        )
                      }
                    >
                      Start investigation
                    </Button>
                  ) : null}
                  {canNeedsInfo ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => updateSafetyIncidentReportStatus(detail.id, "NEEDS_INFO"),
                          "Marked as awaiting information",
                        )
                      }
                    >
                      Request more info
                    </Button>
                  ) : null}
                  {canClose ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        setConfirm({
                          title: "Close report?",
                          description: "Closing marks the investigation complete. This is audited.",
                          action: () =>
                            run(() => closeSafetyIncidentReport(detail.id), "Report closed"),
                        })
                      }
                    >
                      Close
                    </Button>
                  ) : null}
                  {canReopen ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || reopenReason.trim().length < 3}
                      onClick={() =>
                        setConfirm({
                          title: "Reopen report?",
                          description: "The report will return to under investigation.",
                          action: () =>
                            run(
                              () => reopenSafetyIncidentReport(detail.id, reopenReason.trim()),
                              "Report reopened",
                            ),
                        })
                      }
                    >
                      Reopen
                    </Button>
                  ) : null}
                </div>
                {canReopen ? (
                  <Input
                    placeholder="Reopen reason (required)"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                  />
                ) : null}

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Assign officer</label>
                    <Select value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                      <option value="">Unassigned</option>
                      {assignees.map((a) => (
                        <option key={a.userId} value={a.userId}>
                          {a.name} · {a.activeInvestigations} active
                          {a.available === false ? " · busy" : ""}
                        </option>
                      ))}
                    </Select>
                    <Button
                      className="mt-2"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            assignSafetyIncidentReport(
                              detail.id,
                              assignTo || null,
                              assignTo ? "Assigned via investigation workspace" : "Unassigned",
                            ),
                          assignTo ? "Officer assigned" : "Report unassigned",
                        )
                      }
                    >
                      Save assignment
                    </Button>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Severity</label>
                    <Select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as SafetyReportSeverity)}
                    >
                      <option value="CRITICAL">Critical</option>
                      <option value="HIGH">High</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="LOW">Low</option>
                    </Select>
                    <Input
                      className="mt-2"
                      placeholder="Reason for severity change"
                      value={severityReason}
                      onChange={(e) => setSeverityReason(e.target.value)}
                    />
                    <Button
                      className="mt-2"
                      size="sm"
                      variant="secondary"
                      disabled={busy || severityReason.trim().length < 3}
                      onClick={() =>
                        setConfirm({
                          title: "Change severity?",
                          description: `Change severity to ${severity}. This is audited.`,
                          action: () =>
                            run(
                              () =>
                                updateSafetyIncidentReportSeverity(
                                  detail.id,
                                  severity,
                                  severityReason.trim(),
                                ),
                              "Severity updated",
                            ),
                        })
                      }
                    >
                      Update severity
                    </Button>
                  </div>
                </div>

                {canEscalate ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <Input
                      placeholder="Escalation reason"
                      value={escalateReason}
                      onChange={(e) => setEscalateReason(e.target.value)}
                    />
                    <Button
                      className="mt-2"
                      size="sm"
                      disabled={busy || escalateReason.trim().length < 3}
                      onClick={() =>
                        setConfirm({
                          title: "Escalate report?",
                          description: "Escalation notifies senior safety operators.",
                          action: () =>
                            run(
                              () => escalateSafetyIncidentReport(detail.id, escalateReason.trim()),
                              "Report escalated",
                            ),
                        })
                      }
                    >
                      Escalate
                    </Button>
                  </div>
                ) : null}

                {canResolve ? (
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Resolve</p>
                    <Select value={resolveCategory} onChange={(e) => setResolveCategory(e.target.value)}>
                      {RESOLUTION_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                    <textarea
                      className="min-h-20 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                      placeholder="Resolution summary (min 10 characters)"
                      value={resolveSummary}
                      onChange={(e) => setResolveSummary(e.target.value)}
                    />
                    <Input
                      placeholder="Action taken (optional)"
                      value={actionTaken}
                      onChange={(e) => setActionTaken(e.target.value)}
                    />
                    <Button
                      size="sm"
                      disabled={busy || resolveSummary.trim().length < 10}
                      onClick={() =>
                        void run(
                          () =>
                            resolveSafetyIncidentReport(detail.id, {
                              resolutionCategory: resolveCategory,
                              resolutionSummary: resolveSummary.trim(),
                              actionTaken: actionTaken.trim() || undefined,
                            }),
                          "Report resolved",
                        )
                      }
                    >
                      Resolve report
                    </Button>
                  </div>
                ) : null}

                {detail.resolutionSummary ? (
                  <div className="rounded-lg border border-green-200 bg-green-50/50 p-3 text-sm">
                    <p className="font-medium text-ink">
                      Resolution · {labelize(detail.resolutionCategory ?? "resolved")}
                    </p>
                    <p className="mt-1 text-muted">{detail.resolutionSummary}</p>
                    {detail.actionTaken ? (
                      <p className="mt-1 text-muted">Action: {detail.actionTaken}</p>
                    ) : null}
                  </div>
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">Investigation notes</h3>
                <p className="text-xs text-muted">Internal only — never visible in Customer or Pilot apps.</p>
                <Select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as typeof noteType)}
                >
                  {NOTE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
                <textarea
                  className="min-h-20 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  placeholder="Add an internal investigation note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || note.trim().length < 1}
                  onClick={() => {
                    const body = note.trim();
                    void run(
                      async () => {
                        await addSafetyIncidentReportNote(detail.id, body, noteType);
                        setNote("");
                      },
                      "Note added",
                    );
                  }}
                >
                  Add note
                </Button>
                <ul className="space-y-2">
                  {(detail.notes ?? []).map((n) => (
                    <li key={n.id} className="rounded-lg border border-border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">{labelize(n.noteType)}</Badge>
                        <span className="text-xs text-muted">{formatRelative(n.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-ink">{n.body}</p>
                      <p className="mt-1 text-xs text-muted">{n.authorName ?? "Admin"}</p>
                    </li>
                  ))}
                  {(detail.notes ?? []).length === 0 ? (
                    <li className="text-sm text-muted">No investigation notes yet.</li>
                  ) : null}
                </ul>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-ink">Activity timeline</h3>
                <ol className="space-y-3 border-l border-border pl-4">
                  {(detail.timeline ?? []).map((ev) => (
                    <li key={ev.id} className="relative">
                      <span className="absolute -left-[1.15rem] top-1.5 h-2.5 w-2.5 rounded-full bg-flyt-purple" />
                      <p className="text-sm font-medium text-ink">{labelize(ev.eventType)}</p>
                      <p className="text-sm text-muted">{ev.description ?? "—"}</p>
                      {(ev.previousValue || ev.newValue) && (
                        <p className="text-xs text-muted">
                          {ev.previousValue ?? "—"} → {ev.newValue ?? "—"}
                        </p>
                      )}
                      <p className="text-xs text-muted">
                        {ev.actorName ?? ev.actorRole ?? "System"} · {formatDateTime(ev.createdAt)}
                      </p>
                    </li>
                  ))}
                  {(detail.timeline ?? []).length === 0 ? (
                    <li className="text-sm text-muted">No timeline events yet.</li>
                  ) : null}
                </ol>
              </section>
            </div>
          ) : null}
        </div>
      </aside>

      <Dialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ""}
        description={confirm?.description}
        onClose={() => setConfirm(null)}
      >
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              if (confirm) void confirm.action();
            }}
          >
            Confirm
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
