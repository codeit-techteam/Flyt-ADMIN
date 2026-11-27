"use client";

import {
  ALL_CITIES_ID,
  FLYT_CITIES,
  FLYT_CITY_IDS,
  type FlytCity,
  type FlytCityId,
  type OpsCitySelection,
  resolveCityLabel,
  opsCityQueryValue,
} from "@/config/cities";

export { opsCityQueryValue };
import { env } from "@/config/env";
import { apiRequest } from "@/lib/api-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "flyt-admin-ops-city";

type OpsCityContextValue = {
  cityId: OpsCitySelection;
  setCityId: (id: OpsCitySelection) => void;
  label: string;
  cities: FlytCity[];
};

const OpsCityContext = createContext<OpsCityContextValue | null>(null);

function isOpsCityId(value: string): value is OpsCitySelection {
  return value === ALL_CITIES_ID || FLYT_CITY_IDS.includes(value as FlytCityId);
}

function readStoredCity(): OpsCitySelection {
  if (typeof window === "undefined") return ALL_CITIES_ID;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw && isOpsCityId(raw)) return raw;
  return ALL_CITIES_ID;
}

export function OpsCityProvider({ children }: { children: ReactNode }) {
  const [cityId, setCityIdState] = useState<OpsCitySelection>(ALL_CITIES_ID);
  const [cities, setCities] = useState<FlytCity[]>(Object.values(FLYT_CITIES));

  useEffect(() => {
    setCityIdState(readStoredCity());
  }, []);

  useEffect(() => {
    if (!env.hasBackend || env.demoMode) return;
    let cancelled = false;
    apiRequest<{ items: FlytCity[] }>("/admin/cities")
      .then((res) => {
        if (cancelled) return;
        const items = res.items ?? [];
        if (items.length > 0) setCities(items);
      })
      .catch(() => {
        /* static FLYT_CITIES remains */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setCityId = useCallback((id: OpsCitySelection) => {
    setCityIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const label = useMemo(() => resolveCityLabel(cityId), [cityId]);

  const value = useMemo(
    () => ({ cityId, setCityId, label, cities }),
    [cityId, setCityId, label, cities],
  );

  return <OpsCityContext.Provider value={value}>{children}</OpsCityContext.Provider>;
}

export function useOpsCity(): OpsCityContextValue {
  const ctx = useContext(OpsCityContext);
  if (!ctx) {
    throw new Error("useOpsCity must be used within OpsCityProvider");
  }
  return ctx;
}
