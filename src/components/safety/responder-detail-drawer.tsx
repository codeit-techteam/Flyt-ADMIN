"use client";

import { ResponderStatusBadge } from "@/components/safety/responder-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelative } from "@/lib/format";
import { asNumber, getSosResponder, getSosResponderHistory, personName } from "@/services/sos";
import type { SosResponder, SosResponderHistory } from "@/types";
import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

function pct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${Math.round(value * 100)}%`;
}

function secondsLabel(value: number | null | undefined): string {
  if (value == null) return "—";
  if (value < 60) return `${Math.round(value)}s`;
  return `${Math.round(value / 60)}m ${Math.round(value % 60)}s`;
}

export function ResponderDetailDrawer({
  pilotId,
  open,
  onClose,
  onDisable,
  onEnable,
  busy,
}: {
  pilotId: string | null;
  open: boolean;
  onClose: () => void;
  onDisable?: (responder: SosResponder) => void;
  onEnable?: (responder: SosResponder) => void;
  busy?: boolean;
}) {
  const [detail, setDetail] = useState<SosResponder | null>(null);
  const [history, setHistory] = useState<SosResponderHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!pilotId || !open) return;
    setLoading(true);
    setError(null);
    try {
      const [d, h] = await Promise.all([
        getSosResponder(pilotId),
        getSosResponderHistory(pilotId),
      ]);
      setDetail(d);
      setHistory(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load responder");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [pilotId, open]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!open) return null;

  const lat = asNumber(detail?.pilot.location?.latitude);
  const lng = asNumber(detail?.pilot.location?.longitude);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close drawer overlay"
        className="absolute inset-0 bg-ink/40"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-[var(--shadow-overlay)]">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {detail ? personName(detail.pilot) : "Responder detail"}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {detail?.pilotId.slice(0, 8) ?? pilotId?.slice(0, 8)}
            </p>
          </div>
          <Button variant="ghost" size="sm" aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-muted/20" />
              ))}
            </div>
          ) : error ? (
            <div className="space-y-3 rounded-xl border border-red-200 bg-danger-soft/40 px-4 py-3 text-sm text-danger">
              <p>{error}</p>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Retry
              </Button>
            </div>
          ) : detail ? (
            <>
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Profile
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Field label="Account">{detail.pilot.status}</Field>
                  <Field label="KYC">
                    {detail.pilot.verificationStatus ?? "—"}
                  </Field>
                  <Field label="Contact">{detail.pilot.phoneMasked ?? "—"}</Field>
                  <Field label="City">{detail.pilot.city ?? "—"}</Field>
                  <Field label="Vehicle">
                    {detail.pilot.vehicle
                      ? `${detail.pilot.vehicle.make ?? ""} ${detail.pilot.vehicle.model ?? ""}`.trim() ||
                        "—"
                      : "—"}
                  </Field>
                  <Field label="Plate">{detail.pilot.vehicle?.plateNumber ?? "—"}</Field>
                </div>
                <Link
                  href={`/pilots/${detail.pilotId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-flyt-purple hover:underline"
                >
                  Open pilot profile <ExternalLink className="h-3 w-3" />
                </Link>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  SOS responder status
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Field label="Ops status">
                    <ResponderStatusBadge status={detail.opsStatus} />
                  </Field>
                  <Field label="Online">
                    <Badge tone={detail.online ? "success" : "neutral"}>
                      {detail.online ? "Online" : "Offline"}
                    </Badge>
                  </Field>
                  <Field label="Opted in">
                    {detail.optedInAt ? formatRelative(detail.optedInAt) : "—"}
                  </Field>
                  <Field label="Assignable">{detail.assignable ? "Yes" : "No"}</Field>
                </div>
                {detail.unavailableReason ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {detail.unavailableReason}
                  </p>
                ) : null}
                {detail.adminDisabled ? (
                  <p className="rounded-lg border border-red-200 bg-danger-soft/40 px-3 py-2 text-xs text-danger">
                    Admin disabled
                    {detail.adminDisableReason ? `: ${detail.adminDisableReason}` : ""}
                    {detail.adminDisabledAt
                      ? ` · ${formatDateTime(detail.adminDisabledAt)}`
                      : ""}
                  </p>
                ) : null}
                {detail.sosResponse ? (
                  <Link
                    href={`/safety/${detail.sosResponse.incidentId}`}
                    className="block rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted/10"
                  >
                    Active SOS {detail.sosResponse.incidentNumber} ·{" "}
                    {detail.sosResponse.status}
                  </Link>
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Location
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Field label="Area">
                    {detail.pilot.location?.label ?? detail.pilot.city ?? "—"}
                  </Field>
                  <Field label="GPS updated">
                    {detail.pilot.location?.updatedAt
                      ? formatRelative(detail.pilot.location.updatedAt)
                      : "—"}
                  </Field>
                  <Field label="Coordinates">
                    {lat != null && lng != null
                      ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                      : "No fix"}
                  </Field>
                  <Field label="Accuracy">
                    {asNumber(detail.pilot.location?.accuracyM) != null
                      ? `${Math.round(asNumber(detail.pilot.location?.accuracyM)!)} m`
                      : "—"}
                  </Field>
                </div>
                {!detail.locationFresh ? (
                  <p className="text-xs text-amber-700">
                    Location is stale — do not treat as live movement.
                  </p>
                ) : null}
                {lat != null && lng != null ? (
                  <a
                    href={`https://www.google.com/maps?q=${lat},${lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex text-xs font-medium text-flyt-purple hover:underline"
                  >
                    Open map preview
                  </a>
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Response history
                </h3>
                {!history?.hasHistory || !history.summary ? (
                  <p className="text-sm text-muted">No response history yet</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <Field label="Assignments">{history.summary.totalAssignments}</Field>
                    <Field label="Completed">{history.summary.completed}</Field>
                    <Field label="Acceptance rate">
                      {pct(history.summary.acceptanceRate)}
                    </Field>
                    <Field label="Completion rate">
                      {pct(history.summary.completionRate)}
                    </Field>
                    <Field label="Avg accept">
                      {secondsLabel(history.summary.averageAcceptanceTimeSeconds)}
                    </Field>
                    <Field label="Avg arrival">
                      {secondsLabel(history.summary.averageArrivalTimeSeconds)}
                    </Field>
                    <Field label="Timeout rate">{pct(history.summary.timeoutRate)}</Field>
                    <Field label="Avg distance">
                      {history.summary.averageDistanceMeters != null
                        ? `${history.summary.averageDistanceMeters} m`
                        : "—"}
                    </Field>
                  </div>
                )}
                {history?.assignments?.length ? (
                  <div className="space-y-2 pt-1">
                    {history.assignments.slice(0, 5).map((a) => (
                      <Link
                        key={a.id}
                        href={`/safety/${a.incidentId}`}
                        className="block rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted/10"
                      >
                        <span className="font-medium text-ink">
                          {a.incident.incidentNumber}
                        </span>{" "}
                        · {a.status} · {formatRelative(a.assignedAt)}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </section>
            </>
          ) : null}
        </div>

        {detail ? (
          <div className="flex flex-wrap gap-2 border-t border-border px-5 py-4">
            {detail.adminDisabled ? (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => onEnable?.(detail)}
              >
                Reactivate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onDisable?.(detail)}
              >
                Disable participation
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <div className="mt-0.5 text-ink">{children}</div>
    </div>
  );
}
