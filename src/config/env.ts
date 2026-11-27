import { apiConfig, isLiveApiConfigured } from "@/config/api";

export const env = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "FLYT Admin Console",
  apiBaseUrl: apiConfig.baseUrl || process.env.NEXT_PUBLIC_API_BASE_URL || "",
  /** Defaults to false — production Admin must not silently render demo KPIs. */
  demoMode: (process.env.NEXT_PUBLIC_DEMO_MODE ?? "false") === "true",
  hasBackend: isLiveApiConfigured(),
} as const;
