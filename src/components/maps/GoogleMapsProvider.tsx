"use client";

import { APIProvider } from "@vis.gl/react-google-maps";
import type { ReactNode } from "react";
import { adminMapsApiKey, isAdminMapsConfigured } from "@/config/maps";

export function GoogleMapsProvider({ children }: { children: ReactNode }) {
  if (!isAdminMapsConfigured()) {
    return <>{children}</>;
  }
  return (
    <APIProvider apiKey={adminMapsApiKey} libraries={["maps", "drawing", "places"]}>
      {children}
    </APIProvider>
  );
}
