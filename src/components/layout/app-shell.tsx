"use client";

import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { OpsCityProvider } from "@/lib/ops-city-context";
import { DemoBanner } from "@/components/ui/demo-banner";
import { env } from "@/config/env";
import { clearSession, getSession } from "@/lib/auth";
import { getStoredAccessToken } from "@/lib/api-client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    // Live backend mode requires a JWT — a leftover demo session without tokens causes 401s.
    if (env.hasBackend && !env.demoMode && !getStoredAccessToken()) {
      clearSession();
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setReady(true);
    if (env.hasBackend && !env.demoMode && getStoredAccessToken()) {
      void import("@/lib/admin-socket")
        .then(({ connectAdminSocket }) => {
          connectAdminSocket();
        })
        .catch(() => {
          // Socket is optional for console rendering — never crash the shell.
        });
    }
  }, [pathname, router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ground text-sm text-muted">
        Checking session…
      </div>
    );
  }

  return (
    <OpsCityProvider>
      <div className="flex min-h-screen bg-ground">
        <Sidebar open={drawerOpen} onClose={() => setDrawerOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <DemoBanner />
          <Topbar onMenuClick={() => setDrawerOpen(true)} />
          <main className="flex-1 p-4 lg:p-6">{children}</main>
        </div>
      </div>
    </OpsCityProvider>
  );
}
