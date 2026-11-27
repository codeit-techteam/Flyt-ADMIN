import { env } from "@/config/env";
import { apiRequest } from "@/lib/api-client";
import { getDataMode } from "@/services/data";

export type IntegrationStatus =
  | "connected"
  | "degraded"
  | "not_configured"
  | "disconnected"
  | "unavailable"
  | "unknown";

export type IntegrationHealthItem = {
  key: string;
  name: string;
  category?: string;
  status: IntegrationStatus;
  lastChecked: string;
  message: string;
  configured?: boolean | null;
  provider?: string | null;
  liveChecked?: boolean;
};

export type IntegrationHealthResponse = {
  overall: IntegrationStatus;
  lastChecked: string;
  counts?: Record<string, number>;
  items: IntegrationHealthItem[];
};

function isLive(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

export async function getIntegrationHealth(): Promise<IntegrationHealthResponse> {
  if (!isLive()) {
    throw new Error("Integration health requires a live backend connection.");
  }
  return apiRequest<IntegrationHealthResponse>("/admin/integrations/health");
}
