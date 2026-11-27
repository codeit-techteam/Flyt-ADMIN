import { env } from "@/config/env";
import { apiRequest } from "@/lib/api-client";
import { getDataMode } from "@/services/data";

export type PlatformSettings = {
  platformName: string;
  supportEmail: string;
  supportPhone: string;
  defaultTimezone: string;
  defaultCountry: string;
  defaultCurrency: string;
  maintenanceMode: boolean;
  customerSupportAvailability: {
    is24x7: boolean;
    startTime: string;
    endTime: string;
    days: number[];
  };
};

function isLive(): boolean {
  return getDataMode() === "live" && !env.demoMode;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  if (!isLive()) {
    throw new Error("Platform settings require a live backend connection.");
  }
  return apiRequest<PlatformSettings>("/admin/settings/general");
}

export async function updatePlatformSettings(
  patch: Partial<PlatformSettings>,
): Promise<PlatformSettings> {
  if (!isLive()) {
    throw new Error("Platform settings require a live backend connection.");
  }
  return apiRequest<PlatformSettings>("/admin/settings/general", {
    method: "PATCH",
    body: patch,
  });
}
