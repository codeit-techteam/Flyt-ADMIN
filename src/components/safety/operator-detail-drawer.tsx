"use client";

import { OperatorStatusBadge } from "@/components/safety/operator-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import {
  getSafetyOperator,
  getSafetyOperatorPerformance,
} from "@/services/safety-assistance";
import type {
  SafetyOperatorDetail,
  SafetyOperatorPerformance,
} from "@/types";
import { X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

export function OperatorDetailDrawer({
  operatorId,
  open,
  onClose,
}: {
  operatorId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<SafetyOperatorDetail | null>(null);
  const [performance, setPerformance] = useState<SafetyOperatorPerformance | null>(null);
  const [range, setRange] = useState<"today" | "7d" | "30d">("7d");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!operatorId || !open) return;
    setLoading(true);
    setError(null);
    try {
      const [d, p] = await Promise.all([
        getSafetyOperator(operatorId),
        getSafetyOperatorPerformance(operatorId, range),
      ]);
      setDetail(d);
      setPerformance(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load operator");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [operatorId, open, range]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!open) return null;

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
              {detail?.displayName ?? "Operator detail"}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {detail?.operatorCode ?? operatorId?.slice(0, 8)}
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
            <div className="rounded-xl border border-red-200 bg-danger-soft/40 px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : detail ? (
            <>
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Profile
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Field label="Status">
                    <OperatorStatusBadge status={detail.operatorStatus} />
                  </Field>
                  <Field label="Phone">{formatPhone(detail.phone)}</Field>
                  <Field label="Email">{detail.email ?? "—"}</Field>
                  <Field label="City">{detail.city ?? "—"}</Field>
                  <Field label="Department">{detail.department ?? "—"}</Field>
                  <Field label="Shift">{detail.shift?.replaceAll("_", " ") ?? "—"}</Field>
                  <Field label="Role">{detail.roleTitle ?? "—"}</Field>
                  <Field label="Joined">
                    {detail.joiningDate ? formatDateTime(detail.joiningDate) : "—"}
                  </Field>
                  <Field label="Capacity">
                    {detail.activeSessionCount ?? 0}/{detail.maxConcurrentSessions ?? 1}
                  </Field>
                  <Field label="Last active">
                    {detail.lastActiveAt ? formatRelative(detail.lastActiveAt) : "—"}
                  </Field>
                </div>
                {detail.activeSessionId ? (
                  <Link
                    href={`/safety/live-assistance/${detail.activeSessionId}`}
                    className="inline-flex text-sm font-semibold text-flyt-purple hover:underline"
                  >
                    Open active session →
                  </Link>
                ) : null}
              </section>

              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Performance
                  </h3>
                  <Select
                    value={range}
                    onChange={(e) => setRange(e.target.value as "today" | "7d" | "30d")}
                    className="h-8 w-28 text-xs"
                  >
                    <option value="today">Today</option>
                    <option value="7d">7 days</option>
                    <option value="30d">30 days</option>
                  </Select>
                </div>
                {performance &&
                (performance.assigned > 0 || performance.completed > 0) ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Metric label="Assigned" value={String(performance.assigned)} />
                    <Metric label="Completed" value={String(performance.completed)} />
                    <Metric label="Escalated" value={String(performance.escalated)} />
                    <Metric label="Missed" value={String(performance.missed)} />
                    <Metric
                      label="Completion rate"
                      value={
                        performance.completionRate != null
                          ? `${performance.completionRate}%`
                          : "—"
                      }
                    />
                    <Metric
                      label="Avg response"
                      value={
                        performance.avgResponseSeconds != null
                          ? `${performance.avgResponseSeconds}s`
                          : "—"
                      }
                    />
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                    No performance data for this range yet.
                  </p>
                )}
                {performance && performance.seriesByDay.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    <p className="text-xs font-medium text-muted">Sessions by day</p>
                    {performance.seriesByDay.map((d) => (
                      <div
                        key={d.date}
                        className="flex items-center justify-between rounded-lg bg-muted/10 px-3 py-1.5 text-xs"
                      >
                        <span className="tabular-nums text-muted">{d.date}</span>
                        <span className="tabular-nums text-ink">
                          {d.completed}/{d.assigned} completed
                          {d.escalated > 0 ? ` · ${d.escalated} esc.` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Activity timeline
                </h3>
                {detail.recentAudit.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                    No audit events yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {detail.recentAudit.map((ev) => (
                      <li
                        key={ev.id}
                        className="rounded-xl border border-border px-3 py-2 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="neutral">{ev.action.replaceAll("_", " ")}</Badge>
                          <span className="text-[11px] text-muted">
                            {formatRelative(ev.createdAt)}
                          </span>
                        </div>
                        {(ev.previousStatus || ev.newStatus) && (
                          <p className="mt-1 text-xs text-muted">
                            {ev.previousStatus ?? "—"} → {ev.newStatus ?? "—"}
                          </p>
                        )}
                        {ev.reason ? (
                          <p className="mt-1 text-xs text-ink">{ev.reason}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <div className="mt-0.5 text-ink">{children}</div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-muted/5 px-3 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}
