"use client";

/**
 * Azure Status Track — Backend / Database / Storage (+ Redis / Queues)
 * health from the live Azure `GET /health`. Rendered on the login page
 * (so a "Network request failed" can be told apart from an Azure outage
 * before signing in) and in Settings. Polls every 30s. See docs/AZURE.md.
 */

import { Badge } from "@/components/ui/badge";
import { getAzureHealth, type AzureHealth } from "@/services/azure-health";
import { Cloud, Database, HardDrive, RefreshCw, Server, Workflow } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const ICONS = {
  backend: Server,
  database: Database,
  storage: HardDrive,
  redis: Cloud,
  queues: Workflow,
} as const;

export function useAzureHealth(pollMs = 30_000) {
  const [health, setHealth] = useState<AzureHealth | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setHealth(await getAzureHealth());
      setCheckedAt(new Date());
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), pollMs);
    return () => clearInterval(id);
  }, [refresh, pollMs]);

  return { health, checkedAt, refreshing, refresh };
}

export function AzureStatusTrack({
  variant = "full",
  className = "",
}: {
  variant?: "compact" | "full";
  className?: string;
}) {
  const { health, checkedAt, refreshing, refresh } = useAzureHealth();
  const tracks =
    variant === "compact"
      ? (health?.tracks ?? []).filter((t) => ["backend", "database", "storage"].includes(t.key))
      : (health?.tracks ?? []);
  const tone =
    health?.status === "ok"
      ? "success"
      : health?.status === "degraded"
        ? "warning"
        : "danger";

  return (
    <section
      aria-label="Azure platform status"
      className={`rounded-xl border border-border bg-surface px-4 py-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-ink">
            Azure track <span className="font-normal text-muted">· Central India · rg-flyt-production</span>
          </p>
          <p className="text-[11px] text-muted">
            {health
              ? `Backend / DB / Storage${health.env ? ` · ${health.env}` : ""}${health.version ? ` · ${health.version.slice(0, 7)}` : ""} · checked ${checkedAt ? checkedAt.toLocaleTimeString() : "…"}`
              : "Checking Azure…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {health ? <Badge tone={tone}>{health.status}</Badge> : null}
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-md p-1.5 text-muted hover:bg-ground hover:text-ink disabled:opacity-50"
            aria-label="Refresh Azure status"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <ul className="mt-3 space-y-1.5">
        {(health ? tracks : [
          { key: "backend" as const, label: "Backend (Azure API)", ok: false, detail: "Checking…" },
          { key: "database" as const, label: "Database (PostgreSQL)", ok: false, detail: "Checking…" },
          { key: "storage" as const, label: "Storage (Azure Blob)", ok: false, detail: "Checking…" },
        ]).map((track) => {
          const Icon = ICONS[track.key];
          return (
            <li key={track.key} className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-ink">
                <Icon className="h-3.5 w-3.5 text-muted" />
                {track.label}
              </span>
              <span className="flex items-center gap-1.5 text-muted">
                <span className="hidden sm:inline">{health ? track.detail : "Checking…"}</span>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${!health ? "bg-border" : track.ok ? "bg-success" : "bg-danger"}`}
                />
              </span>
            </li>
          );
        })}
      </ul>

      {health?.status === "unreachable" ? (
        <p className="mt-2 text-[11px] text-danger">
          Cannot reach the Azure backend from this browser. If you are running locally, keep
          NEXT_PUBLIC_API_PROXY=true (see .env.example) — direct localhost calls are blocked by Azure CORS.
        </p>
      ) : null}
    </section>
  );
}
