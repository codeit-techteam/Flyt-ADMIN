/**
 * Admin session helper.
 * When NEXT_PUBLIC_API_URL / NEXT_PUBLIC_API_BASE_URL is set, login hits FLYT-Backend.
 * Demo credentials remain available only when demo mode is on and the API is not configured.
 */

import { isLiveApiConfigured } from "@/config/api";
import { env } from "@/config/env";
import { apiRequest, clearTokens, storeTokens } from "@/lib/api-client";

export type SessionUser = {
  name: string;
  email: string;
  role: string;
  roles?: string[];
  permissions?: string[];
  adminId?: string;
  allowedCityIds?: string[] | null;
};

const SESSION_KEY = "flyt-admin-session";

/** Demo administrator credentials for local development only. */
export const DEMO_ADMIN = {
  email: "admin@flyt.local",
  password: "Admin@Flyt2026!",
  name: "FLYT Admin",
  role: "super_admin",
} as const;

export function getSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function setSession(user: SessionUser) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export function clearSession() {
  window.localStorage.removeItem(SESSION_KEY);
  clearTokens();
}

export function validateDemoCredentials(email: string, password: string) {
  if (!email) {
    return { ok: false as const, error: "Email is required.", field: "email" as const };
  }
  if (!password) {
    return { ok: false as const, error: "Password is required.", field: "password" as const };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false as const, error: "Enter a valid email address.", field: "email" as const };
  }

  const emailOk = email.trim().toLowerCase() === DEMO_ADMIN.email;
  const passwordOk = password === DEMO_ADMIN.password;

  if (!emailOk || !passwordOk) {
    return {
      ok: false as const,
      error: "Invalid email or password.",
      field: "form" as const,
    };
  }

  return {
    ok: true as const,
    user: {
      name: DEMO_ADMIN.name,
      email: DEMO_ADMIN.email,
      role: DEMO_ADMIN.role,
    },
  };
}

export async function loginAdmin(
  email: string,
  password: string,
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; error: string; field: "email" | "password" | "form" }
> {
  if (!email) return { ok: false, error: "Email is required.", field: "email" };
  if (!password) return { ok: false, error: "Password is required.", field: "password" };

  if (isLiveApiConfigured() && !env.demoMode) {
    try {
      const data = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        user: {
          id: string;
          email: string;
          name?: string;
          adminId?: string;
          role?: string;
          roles?: string[];
          permissions?: string[];
          allowedCityIds?: string[] | null;
        };
      }>("/auth/admin/login", {
        method: "POST",
        skipAuth: true,
        body: { email: email.trim().toLowerCase(), password },
      });

      storeTokens(data.accessToken, data.refreshToken);
      const user: SessionUser = {
        name: data.user.name || "FLYT Admin",
        email: data.user.email,
        role: data.user.role || data.user.roles?.[0] || "viewer",
        roles: data.user.roles,
        permissions: data.user.permissions,
        adminId: data.user.adminId,
        allowedCityIds: data.user.allowedCityIds ?? null,
      };
      setSession(user);
      return { ok: true, user };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Login failed",
        field: "form",
      };
    }
  }

  // Demo fallback (local only)
  const result = validateDemoCredentials(email, password);
  if (!result.ok) return result;
  setSession(result.user);
  return result;
}
