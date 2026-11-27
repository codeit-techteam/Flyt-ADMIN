"use client";

import { ALL_CITIES_ID, type OpsCitySelection } from "@/config/cities";
import { cn } from "@/lib/cn";
import { useOpsCity } from "@/lib/ops-city-context";

export function OpsCitySelect({
  className,
  variant = "chip",
}: {
  className?: string;
  variant?: "chip" | "sidebar";
}) {
  const { cityId, setCityId, cities } = useOpsCity();

  const onChange = (value: string) => {
    const next = value as OpsCitySelection;
    setCityId(next);
  };

  if (variant === "sidebar") {
    return (
      <select
        aria-label="Service city"
        value={cityId}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "mt-0.5 w-full cursor-pointer truncate border-0 bg-transparent text-sm font-semibold text-white outline-none focus:ring-0",
          className,
        )}
      >
        <option value={ALL_CITIES_ID} className="text-ink">
          All cities
        </option>
        {cities.map((c) => (
          <option key={c.id} value={c.id} className="text-ink">
            {c.name} · {c.state}
          </option>
        ))}
      </select>
    );
  }

  return (
    <select
      aria-label="Operations city"
      value={cityId}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "inline-flex cursor-pointer appearance-none items-center gap-1 rounded-full bg-white/10 py-1 pl-2.5 pr-6 text-[11px] font-medium text-white backdrop-blur",
        className,
      )}
      style={{ backgroundImage: "none" }}
    >
      <option value={ALL_CITIES_ID} className="text-ink">
        All cities
      </option>
      {cities.map((c) => (
        <option key={c.id} value={c.id} className="text-ink">
          {c.name} · {c.state}
        </option>
      ))}
    </select>
  );
}