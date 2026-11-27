import { getSession } from "@/lib/auth";

/** Client-side capability check (UX only — backend enforces). */
export function hasPermission(...codes: string[]): boolean {
  const session = getSession();
  if (!session) return false;
  if (session.role === "super_admin" || session.roles?.includes("super_admin") || session.roles?.includes("admin")) {
    return true;
  }
  const perms = session.permissions ?? [];
  return codes.some((c) => perms.includes(c));
}
