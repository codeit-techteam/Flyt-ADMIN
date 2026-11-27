import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(),
}));

import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

describe("hasPermission", () => {
  beforeEach(() => {
    vi.mocked(getSession).mockReset();
  });

  it("returns false without session", () => {
    vi.mocked(getSession).mockReturnValue(null);
    expect(hasPermission("settings:read")).toBe(false);
  });

  it("allows super_admin regardless of permission list", () => {
    vi.mocked(getSession).mockReturnValue({
      name: "A",
      email: "a@b.com",
      role: "super_admin",
      permissions: [],
    });
    expect(hasPermission("admin_users:invite")).toBe(true);
  });

  it("checks permission codes for non-super roles", () => {
    vi.mocked(getSession).mockReturnValue({
      name: "V",
      email: "v@b.com",
      role: "viewer",
      permissions: ["rides:read", "audit_logs:read"],
    });
    expect(hasPermission("audit_logs:read")).toBe(true);
    expect(hasPermission("admin_users:invite")).toBe(false);
  });
});
