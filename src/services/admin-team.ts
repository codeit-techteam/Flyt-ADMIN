import { env } from "@/config/env";
import { apiRequest } from "@/lib/api-client";
import { getDataMode } from "@/services/data";
import type { AdminUser, AdminUserDetail, AdminRoleName } from "@/types";

function isLive(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

export type AdminTeamListResult = {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
};

export type AdminInviteResult = {
  invitationId: string;
  email: string;
  role: string;
  expiresAt: string;
  emailSent: boolean;
  emailProvider: string;
  devInviteUrl?: string;
  warning?: string;
};

export type AdminRoleInfo = {
  name: AdminRoleName;
  description: string;
  permissions: string[];
};

function mapAdmin(row: Record<string, unknown>): AdminUser {
  return {
    id: String(row.id),
    userId: row.userId ? String(row.userId) : undefined,
    name: String(row.name ?? ""),
    email: String(row.email ?? ""),
    role: String(row.role ?? "viewer") as AdminUser["role"],
    roles: Array.isArray(row.roles) ? (row.roles as string[]) : undefined,
    permissions: Array.isArray(row.permissions) ? (row.permissions as string[]) : undefined,
    allowedCityIds: Array.isArray(row.allowedCityIds) ? (row.allowedCityIds as string[]) : [],
    status: String(row.status ?? "active") as AdminUser["status"],
    invitationStatus: (row.invitationStatus as AdminUser["invitationStatus"]) ?? null,
    lastActiveAt: (row.lastActiveAt as string | null) ?? null,
    createdAt: (row.createdAt as string | undefined) ?? undefined,
  };
}

export async function listAdminTeam(params?: {
  q?: string;
  role?: string;
  status?: string;
  cityId?: string;
  page?: number;
  limit?: number;
}): Promise<AdminTeamListResult> {
  if (!isLive()) {
    throw new Error("Admin team requires a live backend connection.");
  }
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.role) search.set("role", params.role);
  if (params?.status) search.set("status", params.status);
  if (params?.cityId) search.set("cityId", params.cityId);
  search.set("page", String(params?.page ?? 1));
  search.set("limit", String(params?.limit ?? 25));

  const live = await apiRequest<{
    items: Record<string, unknown>[];
    total: number;
    page: number;
    limit: number;
  }>(`/admin/team?${search}`);

  return {
    items: (live.items ?? []).map(mapAdmin),
    total: live.total ?? 0,
    page: live.page ?? 1,
    limit: live.limit ?? 25,
  };
}

export async function getAdminTeamMember(adminId: string): Promise<AdminUserDetail> {
  if (!isLive()) throw new Error("Admin team requires a live backend connection.");
  const live = await apiRequest<Record<string, unknown>>(`/admin/team/${adminId}`);
  return {
    ...mapAdmin(live),
    roleDescription: (live.roleDescription as string | null) ?? null,
    recentActivity: Array.isArray(live.recentActivity)
      ? (live.recentActivity as AdminUserDetail["recentActivity"])
      : [],
  };
}

export async function listAdminRoles(): Promise<AdminRoleInfo[]> {
  if (!isLive()) return [];
  return apiRequest<AdminRoleInfo[]>("/admin/team/roles");
}

export async function inviteAdmin(input: {
  fullName: string;
  email: string;
  role: AdminRoleName;
  allowedCityIds: string[];
  expiresInDays?: number;
}): Promise<AdminInviteResult> {
  if (!isLive()) throw new Error("Admin invitations require a live backend connection.");
  return apiRequest<AdminInviteResult>("/admin/team/invite", {
    method: "POST",
    body: input,
  });
}

export async function resendAdminInvitation(invitationId: string): Promise<AdminInviteResult> {
  return apiRequest<AdminInviteResult>(`/admin/team/invitations/${invitationId}/resend`, {
    method: "POST",
  });
}

export async function revokeAdminInvitation(invitationId: string): Promise<{ revoked: boolean }> {
  return apiRequest<{ revoked: boolean }>(`/admin/team/invitations/${invitationId}/revoke`, {
    method: "POST",
  });
}

export async function updateAdminRole(adminId: string, role: AdminRoleName) {
  return apiRequest<AdminUserDetail>(`/admin/team/${adminId}/role`, {
    method: "PATCH",
    body: { role },
  });
}

export async function updateAdminCities(adminId: string, allowedCityIds: string[]) {
  return apiRequest<AdminUserDetail>(`/admin/team/${adminId}/cities`, {
    method: "PATCH",
    body: { allowedCityIds },
  });
}

export async function suspendAdmin(adminId: string) {
  return apiRequest<AdminUserDetail>(`/admin/team/${adminId}/suspend`, { method: "POST" });
}

export async function reactivateAdmin(adminId: string) {
  return apiRequest<AdminUserDetail>(`/admin/team/${adminId}/reactivate`, { method: "POST" });
}

export async function deactivateAdmin(adminId: string) {
  return apiRequest<AdminUserDetail>(`/admin/team/${adminId}/deactivate`, { method: "POST" });
}

export async function getAdminInvitation(token: string) {
  return apiRequest<{
    email: string;
    fullName: string;
    role: string;
    roleDescription: string | null;
    expiresAt: string;
    permissions: string[];
  }>(`/auth/admin/invitation/${encodeURIComponent(token)}`, { skipAuth: true });
}

export async function acceptAdminInvitation(token: string, password: string) {
  return apiRequest<{ userId: string; email: string; role: string }>(
    "/auth/admin/accept-invitation",
    {
      method: "POST",
      skipAuth: true,
      body: { token, password },
    },
  );
}
