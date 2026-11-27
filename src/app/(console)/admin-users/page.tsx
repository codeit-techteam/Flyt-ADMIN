"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { FLYT_CITIES } from "@/config/cities";
import { formatDateTime, formatRelative } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import {
  deactivateAdmin,
  getAdminTeamMember,
  inviteAdmin,
  listAdminTeam,
  reactivateAdmin,
  resendAdminInvitation,
  revokeAdminInvitation,
  suspendAdmin,
  updateAdminCities,
  updateAdminRole,
} from "@/services/admin-team";
import { getDataMode } from "@/services/data";
import type { AdminRoleName, AdminUser, AdminUserDetail } from "@/types";
import { useCallback, useEffect, useState } from "react";

const ROLES: AdminRoleName[] = [
  "super_admin",
  "ops_manager",
  "support",
  "finance",
  "safety_operator",
  "city_manager",
  "viewer",
];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "pending_acceptance", label: "Pending acceptance" },
  { value: "invited", label: "Invited" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
];

function statusTone(status: AdminUser["status"]) {
  if (status === "active") return "success" as const;
  if (status === "invited" || status === "pending_acceptance") return "info" as const;
  if (status === "suspended") return "warning" as const;
  return "neutral" as const;
}

export default function AdminUsersPage() {
  const { push } = useToast();
  const isLive = getDataMode() === "live";
  const canInvite = hasPermission("admin_users:invite");
  const canWrite = hasPermission("admin_users:write");

  const [rows, setRows] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRoleName>("viewer");
  const [inviteCities, setInviteCities] = useState<string[]>([]);
  const [expiresInDays, setExpiresInDays] = useState("7");

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const load = useCallback(async () => {
    if (!isLive) {
      setLoading(false);
      setError("Connect the backend and disable demo mode to manage admin users.");
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await listAdminTeam({
        q: q.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        cityId: cityFilter || undefined,
        page,
        limit: 25,
      });
      setRows(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admins");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [isLive, q, roleFilter, statusFilter, cityFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: Column<AdminUser>[] = [
    { key: "name", header: "Name", render: (u) => u.name },
    { key: "email", header: "Email", render: (u) => u.email },
    {
      key: "role",
      header: "Role",
      render: (u) => <Badge tone="brand">{u.role.replaceAll("_", " ")}</Badge>,
    },
    {
      key: "cities",
      header: "Cities",
      render: (u) =>
        !u.allowedCityIds?.length
          ? "All"
          : u.allowedCityIds
              .map((id) => FLYT_CITIES[id as keyof typeof FLYT_CITIES]?.name ?? id)
              .join(", "),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <Badge tone={statusTone(u.status)}>{u.status.replaceAll("_", " ")}</Badge>,
    },
    {
      key: "invite",
      header: "Invitation",
      render: (u) =>
        u.invitationStatus ? (
          <span className="text-xs text-muted">
            Expires {formatRelative(u.invitationStatus.expiresAt)}
          </span>
        ) : (
          "—"
        ),
    },
    {
      key: "active",
      header: "Last active",
      render: (u) => (u.lastActiveAt ? formatRelative(u.lastActiveAt) : "—"),
    },
    {
      key: "created",
      header: "Created",
      render: (u) => (u.createdAt ? formatDateTime(u.createdAt) : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      render: (u) => (
        <Button size="sm" variant="ghost" onClick={() => void openDetail(u.id)}>
          View
        </Button>
      ),
    },
  ];

  async function openDetail(adminId: string) {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      setDetail(await getAdminTeamMember(adminId));
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to load admin", "error");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitInvite() {
    if (!fullName.trim() || !email.trim()) {
      push("Name and email are required.", "error");
      return;
    }
    setInviting(true);
    try {
      const result = await inviteAdmin({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        allowedCityIds: inviteCities,
        expiresInDays: Number(expiresInDays) || 7,
      });
      setInviteOpen(false);
      setFullName("");
      setEmail("");
      setRole("viewer");
      setInviteCities([]);
      if (result.emailSent) {
        push("Invitation sent.", "success");
      } else if (result.devInviteUrl) {
        push("Invitation created (dev email). Copy the invite URL from the response if needed.", "info");
        console.info("[admin invite]", result.devInviteUrl);
      } else {
        push(result.warning || "Invitation stored but email was not delivered.", "info");
      }
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Invite failed", "error");
    } finally {
      setInviting(false);
    }
  }

  async function runAction(label: string, fn: () => Promise<unknown>) {
    if (!detail) return;
    if (!window.confirm(`Confirm: ${label}?`)) return;
    setBusyAction(true);
    try {
      await fn();
      push(`${label} succeeded.`, "success");
      setDetail(await getAdminTeamMember(detail.id));
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : `${label} failed`, "error");
    } finally {
      setBusyAction(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Admin Users & Roles"
        description="Manage console access. Permissions are enforced by the backend."
        actions={
          canInvite ? (
            <Button size="sm" onClick={() => setInviteOpen(true)} disabled={!isLive}>
              Invite admin
            </Button>
          ) : null
        }
      />

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-4">
          <Input
            label="Search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Name or email"
          />
          <Select
            label="Role"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
          >
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value || "all"} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Select
            label="City"
            value={cityFilter}
            onChange={(e) => {
              setPage(1);
              setCityFilter(e.target.value);
            }}
          >
            <option value="">All cities</option>
            {Object.values(FLYT_CITIES).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          <span>{error}</span>
          <Button size="sm" variant="ghost" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState title="No admins found" description="Invite a teammate or adjust filters." />
      ) : (
        <Card>
          <DataTable columns={columns} rows={rows} />
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-muted">
              {total} total · page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void load()}>
                Refresh
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite administrator">
        <div className="space-y-3">
          <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as AdminRoleName)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
          <div>
            <p className="mb-1 text-sm font-medium text-ink">City access</p>
            <p className="mb-2 text-xs text-muted">Leave empty for all cities.</p>
            <div className="flex flex-wrap gap-2">
              {Object.values(FLYT_CITIES).map((c) => {
                const checked = inviteCities.includes(c.id);
                return (
                  <label key={c.id} className="flex items-center gap-2 rounded-lg bg-ground px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setInviteCities((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                        )
                      }
                    />
                    {c.name}
                  </label>
                );
              })}
            </div>
          </div>
          <Input
            label="Expires in days"
            type="number"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void submitInvite()} disabled={inviting}>
              {inviting ? "Sending…" : "Send invite"}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} title="Admin details">
        {detailLoading || !detail ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Name" value={detail.name} />
              <Field label="Email" value={detail.email} />
              <Field label="Role" value={detail.role.replaceAll("_", " ")} />
              <Field label="Status" value={detail.status.replaceAll("_", " ")} />
              <Field
                label="Cities"
                value={
                  !detail.allowedCityIds?.length
                    ? "All cities"
                    : detail.allowedCityIds
                        .map((id) => FLYT_CITIES[id as keyof typeof FLYT_CITIES]?.name ?? id)
                        .join(", ")
                }
              />
              <Field
                label="Last active"
                value={detail.lastActiveAt ? formatDateTime(detail.lastActiveAt) : "—"}
              />
            </div>
            {detail.permissions?.length ? (
              <div>
                <p className="mb-1 font-medium text-ink">Permissions</p>
                <div className="flex flex-wrap gap-1">
                  {detail.permissions.slice(0, 24).map((p) => (
                    <Badge key={p} tone="neutral">
                      {p}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
            {canWrite ? (
              <div className="space-y-3 border-t border-line pt-3">
                <Select
                  label="Change role"
                  value={detail.role}
                  onChange={(e) =>
                    void runAction("Change role", () =>
                      updateAdminRole(detail.id, e.target.value as AdminRoleName),
                    )
                  }
                  disabled={busyAction}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replaceAll("_", " ")}
                    </option>
                  ))}
                </Select>
                <div>
                  <p className="mb-2 font-medium text-ink">Assigned cities</p>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {Object.values(FLYT_CITIES).map((c) => {
                      const checked = detail.allowedCityIds?.includes(c.id) ?? false;
                      return (
                        <label key={c.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={busyAction}
                            onChange={() => {
                              const next = checked
                                ? (detail.allowedCityIds ?? []).filter((id) => id !== c.id)
                                : [...(detail.allowedCityIds ?? []), c.id];
                              void runAction("Update cities", () => updateAdminCities(detail.id, next));
                            }}
                          />
                          {c.name}
                        </label>
                      );
                    })}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyAction}
                    onClick={() =>
                      void runAction("Clear city scope (all cities)", () =>
                        updateAdminCities(detail.id, []),
                      )
                    }
                  >
                    Grant all cities
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.invitationStatus ? (
                    <>
                      <Button
                        size="sm"
                        disabled={busyAction || !canInvite}
                        onClick={() =>
                          void runAction("Resend invitation", () =>
                            resendAdminInvitation(detail.invitationStatus!.invitationId),
                          )
                        }
                      >
                        Resend invite
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyAction}
                        onClick={() =>
                          void runAction("Revoke invitation", () =>
                            revokeAdminInvitation(detail.invitationStatus!.invitationId),
                          )
                        }
                      >
                        Revoke invite
                      </Button>
                    </>
                  ) : null}
                  {detail.status === "active" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyAction}
                      onClick={() => void runAction("Suspend account", () => suspendAdmin(detail.id))}
                    >
                      Suspend
                    </Button>
                  ) : null}
                  {detail.status === "suspended" || detail.status === "deactivated" ? (
                    <Button
                      size="sm"
                      disabled={busyAction}
                      onClick={() =>
                        void runAction("Reactivate account", () => reactivateAdmin(detail.id))
                      }
                    >
                      Reactivate
                    </Button>
                  ) : null}
                  {detail.status !== "deactivated" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyAction}
                      onClick={() =>
                        void runAction("Deactivate account", () => deactivateAdmin(detail.id))
                      }
                    >
                      Deactivate
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
            {detail.recentActivity?.length ? (
              <div>
                <p className="mb-2 font-medium text-ink">Recent activity</p>
                <ul className="max-h-48 space-y-2 overflow-auto text-xs text-muted">
                  {detail.recentActivity.map((a) => (
                    <li key={a.id}>
                      <span className="font-medium text-ink">{a.action}</span> · {a.entityType} ·{" "}
                      {formatDateTime(a.createdAt)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </Dialog>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-medium text-ink">{value}</p>
    </div>
  );
}
