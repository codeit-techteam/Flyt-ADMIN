/**
 * Azure platform track — live health of the Azure backend and its
 * dependencies, from the public `GET /health` on flyt-api (no auth).
 * Locally this goes through the same-origin proxy (/api/azure-health),
 * so it works on localhost despite production CORS. See docs/AZURE.md.
 */

import { apiConfig } from "@/config/api";

export type AzureTrackKey = "backend" | "database" | "storage" | "redis" | "queues";

export type AzureTrackItem = {
  key: AzureTrackKey;
  label: string;
  detail: string;
  ok: boolean;
};

export type AzureHealth = {
  status: "ok" | "degraded" | "unhealthy" | "unreachable";
  env?: string;
  version?: string;
  timestamp?: string;
  tracks: AzureTrackItem[];
};

type HealthPayload = {
  status?: string;
  timestamp?: string;
  version?: string;
  env?: string;
  checks?: {
    database?: boolean;
    redis?: boolean;
    storage?: boolean;
    storageError?: string;
    queues?: { ride?: boolean; notification?: boolean; counts?: unknown };
  };
};

function boolTrack(
  key: AzureTrackKey,
  label: string,
  ok: boolean | undefined,
  okDetail: string,
  failDetail: string,
): AzureTrackItem {
  return { key, label, ok: ok === true, detail: ok === true ? okDetail : failDetail };
}

export async function getAzureHealth(signal?: AbortSignal): Promise<AzureHealth> {
  if (!apiConfig.azureHealthUrl) {
    return {
      status: "unreachable",
      tracks: [
        { key: "backend", label: "Backend (Azure API)", ok: false, detail: "API URL not configured" },
        { key: "database", label: "Database (PostgreSQL)", ok: false, detail: "Not checked" },
        { key: "storage", label: "Storage (Azure Blob)", ok: false, detail: "Not checked" },
      ],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(apiConfig.azureHealthUrl, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: signal ?? controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as
      | { success?: boolean; data?: HealthPayload }
      | null;
    const data = payload?.data;
    if (!data) throw new Error(`Health check returned HTTP ${response.status}`);

    const checks = data.checks ?? {};
    const queuesOk = checks.queues?.ride === true && checks.queues?.notification === true;
    const tracks: AzureTrackItem[] = [
      boolTrack("backend", "Backend (Azure API)", true, "flyt-api responding", "flyt-api not responding"),
      boolTrack("database", "Database (PostgreSQL)", checks.database, "flyt-prod-postgres reachable", "PostgreSQL query failed"),
      {
        key: "storage",
        label: "Storage (Azure Blob)",
        ok: checks.storage === true,
        detail:
          checks.storage === true
            ? "flytproductionstorage reachable"
            : `Azure Blob check failed${checks.storageError ? ` (${checks.storageError})` : ""}`,
      },
      boolTrack("redis", "Redis (queues / realtime)", checks.redis, "flyt-prod-redis reachable", "Redis PING failed"),
      boolTrack("queues", "Job queues", queuesOk, "Ride + notification queues responding", "Queues not responding"),
    ];

    return {
      status:
        data.status === "ok" || data.status === "degraded" || data.status === "unhealthy"
          ? data.status
          : tracks.every((t) => t.ok)
            ? "ok"
            : "degraded",
      env: data.env,
      version: data.version,
      timestamp: data.timestamp,
      tracks,
    };
  } catch {
    return {
      status: "unreachable",
      tracks: [
        { key: "backend", label: "Backend (Azure API)", ok: false, detail: "Unreachable — check your connection / Azure status" },
        { key: "database", label: "Database (PostgreSQL)", ok: false, detail: "Not checked (backend unreachable)" },
        { key: "storage", label: "Storage (Azure Blob)", ok: false, detail: "Not checked (backend unreachable)" },
        { key: "redis", label: "Redis (queues / realtime)", ok: false, detail: "Not checked (backend unreachable)" },
        { key: "queues", label: "Job queues", ok: false, detail: "Not checked (backend unreachable)" },
      ],
    };
  } finally {
    clearTimeout(timer);
  }
}
