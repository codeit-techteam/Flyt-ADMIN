import { describe, expect, it } from "vitest";
import {
  buildHeatmapPatch,
  classifyReferencePressure,
  validateHeatmapDraft,
} from "@/lib/heatmap-config-form";
import type { HeatmapConfigValues } from "@/services/heatmap";

const base: HeatmapConfigValues = {
  resolution: 8,
  demandWindowSeconds: 300,
  pilotFreshnessSeconds: 60,
  greenThreshold: 0.5,
  yellowThreshold: 1.5,
  orangeThreshold: 3,
  redThreshold: 5,
  zeroSupplyIntensity: "RED",
  emaAlpha: 0.35,
  hysteresisMargin: 0.25,
  broadcastIntervalMs: 5000,
  snapshotIntervalSeconds: 60,
  enabled: true,
};

describe("heatmap configuration form", () => {
  it("accepts the production defaults", () => {
    expect(validateHeatmapDraft(base)).toBeNull();
  });

  it("rejects unordered thresholds and out-of-range windows", () => {
    expect(validateHeatmapDraft({ ...base, redThreshold: 1 })).toMatch(/strictly ordered/);
    expect(validateHeatmapDraft({ ...base, demandWindowSeconds: 10 })).toMatch(/Demand window/);
    expect(validateHeatmapDraft({ ...base, pilotFreshnessSeconds: 5 })).toMatch(/freshness/);
    expect(validateHeatmapDraft({ ...base, resolution: 7 })).toMatch(/resolution/);
  });

  it("sends only changed fields and clears a value that matches the parent", () => {
    const inherited = { ...base, pilotFreshnessSeconds: 60 };
    const effective = { ...base, pilotFreshnessSeconds: 45 };
    const draft = { ...effective, pilotFreshnessSeconds: 60, demandWindowSeconds: 180 };
    expect(buildHeatmapPatch(draft, effective, inherited)).toEqual({
      pilotFreshnessSeconds: null,
      demandWindowSeconds: 180,
    });
  });

  it("classifies reference pressure without treating it as live demand", () => {
    expect(classifyReferencePressure(0, base)).toBe("GREY");
    expect(classifyReferencePressure(0.2, base)).toBe("GREEN");
    expect(classifyReferencePressure(1.5, base)).toBe("YELLOW");
    expect(classifyReferencePressure(3, base)).toBe("ORANGE");
    expect(classifyReferencePressure(5, base)).toBe("RED");
  });
});
