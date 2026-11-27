import { describe, expect, it } from "vitest";
import { periodDayCount, resolveDateRange } from "@/lib/date-range";

describe("resolveDateRange", () => {
  it("keeps today as a single day", () => {
    const period = resolveDateRange("today");
    expect(period.from).toBe(period.to);
    expect(period.preset).toBe("today");
  });

  it("covers last 7 days inclusive", () => {
    const period = resolveDateRange("last_7_days");
    expect(periodDayCount(period)).toBe(7);
  });

  it("swaps inverted custom dates", () => {
    const period = resolveDateRange("custom", {
      from: "2026-11-20",
      to: "2026-11-10",
    });
    expect(period.from).toBe("2026-11-10");
    expect(period.to).toBe("2026-11-20");
  });

  it("supports this_week and last_month presets", () => {
    expect(resolveDateRange("this_week").preset).toBe("this_week");
    expect(resolveDateRange("last_month").preset).toBe("last_month");
    expect(periodDayCount(resolveDateRange("last_month"))).toBeGreaterThanOrEqual(28);
  });
});
