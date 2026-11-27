"use client";

import { ALL_DATE_PRESETS, DATE_PRESET_LABELS } from "@/lib/date-range";
import { cn } from "@/lib/cn";
import type { DateRangePreset, ReportingDateRange } from "@/types";
import { Input } from "@/components/ui/input";

export function DateRangeFilter({
  period,
  onPresetChange,
  onCustomChange,
}: {
  period: ReportingDateRange;
  onPresetChange: (preset: DateRangePreset) => void;
  onCustomChange?: (next: { from: string; to: string }) => void;
}) {
  const customInvalid =
    period.preset === "custom" && period.from && period.to && period.from > period.to;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reporting period">
        {ALL_DATE_PRESETS.map((preset) => {
          const selected = period.preset === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onPresetChange(preset)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-flyt-purple",
                selected
                  ? "border-flyt-purple bg-flyt-purple text-white"
                  : "border-border bg-surface text-muted hover:border-flyt-purple/40 hover:text-ink",
              )}
            >
              {DATE_PRESET_LABELS[preset]}
            </button>
          );
        })}
      </div>
      {period.preset === "custom" && onCustomChange ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Input
                type="date"
                label="From"
                value={period.from}
                max={period.to || undefined}
                onChange={(e) => onCustomChange({ from: e.target.value, to: period.to })}
              />
            </div>
            <div className="w-40">
              <Input
                type="date"
                label="To"
                value={period.to}
                min={period.from || undefined}
                onChange={(e) => onCustomChange({ from: period.from, to: e.target.value })}
              />
            </div>
          </div>
          {customInvalid ? (
            <p className="text-xs text-danger">Start date cannot be after end date.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
