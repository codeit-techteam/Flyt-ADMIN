import { apiConfig } from "@/config/api";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Envelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  error?: { code?: string; message?: string };
};

const TOKEN_KEY = "flyt-admin-access-token";
const REFRESH_KEY = "flyt-admin-refresh-token";

/**
 * SECURITY — migration required (do not treat this as the long-term design):
 * Admin access/refresh tokens currently live in localStorage, so any XSS in
 * the console can exfiltrate a long-lived refresh token. The production
 * target is: backend issues the refresh token as an httpOnly, Secure,
 * SameSite cookie scoped to the Admin origin, the access token stays in
 * memory only, and CORS uses credentials for the Admin domain. That change
 * needs a coordinated backend auth release (new cookie endpoints + CSRF
 * protection) and must not be faked client-side. Until then, CSP headers in
 * next.config.ts and short access-token lifetimes are the mitigations.
 */

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

export function storeTokens(accessToken: string, refreshToken?: string) {
  window.localStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) window.localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearTokens() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

function unwrap<T>(payload: unknown, status: number): T {
  if (payload && typeof payload === "object" && "success" in (payload as object)) {
    const env = payload as Envelope<T>;
    if (env.success === false) {
      throw new ApiError(env.error?.message ?? env.message ?? "Request failed", status, env.error?.code);
    }
    return env.data as T;
  }
  return payload as T;
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken || !apiConfig.baseUrl) return false;

    try {
      const url = `${apiConfig.baseUrl.replace(/\/$/, "")}/auth/refresh`;
      const response = await fetch(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        clearTokens();
        return false;
      }
      const payload = (await response.json()) as Envelope<{
        accessToken: string;
        refreshToken: string;
      }>;
      const data = unwrap<{ accessToken: string; refreshToken: string }>(payload, response.status);
      if (!data?.accessToken) {
        clearTokens();
        return false;
      }
      storeTokens(data.accessToken, data.refreshToken);
      return true;
    } catch {
      clearTokens();
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
    signal?: AbortSignal;
    /** When false, 401 will not attempt refresh (used by refresh itself). */
    allowRefresh?: boolean;
  } = {},
): Promise<T> {
  if (!apiConfig.baseUrl) {
    throw new ApiError("API base URL is not configured", 0, "NOT_CONFIGURED");
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (!options.skipAuth) {
    const token = getStoredAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const url = `${apiConfig.baseUrl.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), apiConfig.requestTimeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal ?? controller.signal,
    });
  } catch {
    clearTimeout(timer);
    // Fetch only throws here on network/CORS/abort — the Azure backend
    // never answered. Point at the usual cause (see docs/AZURE.md): a
    // localhost origin calling Azure directly is blocked by CORS.
    throw new ApiError(
      apiConfig.useProxy
        ? "Network request failed — the Azure backend did not respond (check the Azure track below and your connection)"
        : "Network request failed — cannot reach the Azure backend (if running locally, enable NEXT_PUBLIC_API_PROXY=true; see docs/AZURE.md)",
      0,
      "NETWORK",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (
    response.status === 401 &&
    !options.skipAuth &&
    options.allowRefresh !== false &&
    getStoredRefreshToken()
  ) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, allowRefresh: false });
    }
  }

  if (!response.ok) {
    const env = data as Envelope<unknown>;
    if (response.status === 401 && !options.skipAuth) {
      clearTokens();
    }
    throw new ApiError(
      env?.error?.message ?? env?.message ?? `Request failed (${response.status})`,
      response.status,
      env?.error?.code,
    );
  }

  return unwrap<T>(data, response.status);
}
