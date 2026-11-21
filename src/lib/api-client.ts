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

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
    signal?: AbortSignal;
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
    throw new ApiError("Network request failed", 0, "NETWORK");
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

  if (!response.ok) {
    const env = data as Envelope<unknown>;
    // Drop stale tokens so AppShell can force a fresh admin login.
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
