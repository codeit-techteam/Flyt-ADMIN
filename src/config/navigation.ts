import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  Car,
  FileText,
  Headset,
  History,
  LayoutDashboard,
  MapPinned,
  Megaphone,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  LifeBuoy,
  Users,
  UserCog,
  UserRoundCog,
  Wallet,
  BadgeIndianRupee,
  Siren,
  Hexagon,
  SlidersHorizontal,
  Flame,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Visual emphasis for critical nav destinations (e.g. SOS). */
  emphasis?: "danger";
  /** Show live open-SOS count badge on this item. */
  showSosBadge?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

/** Static Safety Operations routes under `/safety/*` (not SOS incident detail). */
const SAFETY_OPS_PREFIXES = [
  "/safety/live-assistance",
  "/safety/operators",
  "/safety/assistance-history",
  "/safety/responders",
  "/safety/compensation",
  "/safety/reports",
  "/safety/analytics",
] as const;

/** True for SOS queue + incident detail — false for Safety Operations pages. */
export function isSosPath(pathname: string): boolean {
  if (pathname === "/safety") return true;
  if (!pathname.startsWith("/safety/")) return false;
  return !SAFETY_OPS_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Primary critical safety destination — also pinned in the sidebar / topbar. */
export const SOS_NAV_ITEM: NavItem = {
  label: "SOS Queue",
  href: "/safety",
  icon: ShieldAlert,
  emphasis: "danger",
  showSosBadge: true,
};

export const navGroups: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Live Operations", href: "/live-operations", icon: Radio },
      // SOS lives in the pinned Priority card + Safety Operations — omit here to avoid a third copy.
      { label: "Analytics & Reports", href: "/analytics", icon: BarChart3 },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { label: "Rides", href: "/rides", icon: Activity },
      { label: "Scheduled Rides", href: "/scheduled-rides", icon: CalendarClock },
      { label: "Customers", href: "/customers", icon: Users },
      { label: "Pilots", href: "/pilots", icon: ShieldCheck },
      { label: "Vehicles", href: "/vehicles", icon: Car },
      { label: "Service Areas", href: "/service-areas", icon: MapPinned },
      { label: "Live HeatMap", href: "/heatmap", icon: Hexagon },
      { label: "Demand Analytics", href: "/heatmap/analytics", icon: Flame },
      { label: "HeatMap Configuration", href: "/heatmap/configuration", icon: SlidersHorizontal },
    ],
  },
  {
    id: "safety-ops",
    label: "Safety Operations",
    items: [
      { label: "Live Assistance", href: "/safety/live-assistance", icon: Headset },
      { label: "Operator Management", href: "/safety/operators", icon: UserRoundCog },
      { label: "Assistance History", href: "/safety/assistance-history", icon: History },
      {
        label: "SOS Incidents",
        href: "/safety",
        icon: ShieldAlert,
        emphasis: "danger",
        showSosBadge: true,
      },
      { label: "SOS Responders", href: "/safety/responders", icon: Siren },
      { label: "SOS Compensation", href: "/safety/compensation", icon: BadgeIndianRupee },
      { label: "SOS Analytics", href: "/safety/analytics", icon: BarChart3 },
      { label: "Incident Reports", href: "/safety/reports", icon: FileText },
    ],
  },
  {
    id: "commerce",
    label: "Commerce",
    items: [
      { label: "Pricing", href: "/pricing", icon: Ticket },
      { label: "Surge Pricing", href: "/pricing/surge", icon: BadgeIndianRupee },
      { label: "Payments", href: "/payments", icon: Wallet },
      { label: "CMS", href: "/cms", icon: Megaphone },
    ],
  },
  {
    id: "trust",
    label: "Trust & Support",
    items: [
      { label: "Support Tickets", href: "/support", icon: LifeBuoy },
      { label: "Notifications", href: "/notifications", icon: Bell },
    ],
  },
  {
    id: "admin",
    label: "Administration",
    items: [
      { label: "Admin Users & Roles", href: "/admin-users", icon: UserCog },
      { label: "Audit Logs", href: "/audit-logs", icon: FileText },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export const flatNavItems = navGroups.flatMap((group) => group.items);

export function getNavLabel(pathname: string): string {
  if (pathname.startsWith("/analytics/zones/")) {
    return "Zone Operations";
  }
  if (pathname.startsWith("/live-operations")) {
    return "Live Operations";
  }
  if (pathname.startsWith("/scheduled-rides")) {
    return "Scheduled Rides";
  }
  if (pathname.startsWith("/heatmap/configuration")) {
    return "HeatMap Configuration";
  }
  if (pathname.startsWith("/heatmap/analytics")) {
    return "Demand Analytics";
  }
  if (pathname.startsWith("/heatmap")) {
    return "Live HeatMap";
  }
  if (pathname.startsWith("/safety/live-assistance")) {
    return "Live Assistance";
  }
  if (pathname.startsWith("/safety/operators")) {
    return "Operator Management";
  }
  if (pathname.startsWith("/safety/assistance-history")) {
    return "Assistance History";
  }
  if (pathname.startsWith("/safety/responders")) {
    return "SOS Responders";
  }
  if (pathname.startsWith("/safety/compensation")) {
    return "SOS Compensation";
  }
  if (pathname.startsWith("/safety/analytics")) {
    return "SOS Analytics";
  }
  if (isSosPath(pathname)) {
    return "SOS Incidents";
  }
  if (pathname === "/pricing" || pathname.startsWith("/pricing/")) {
    return "Pricing & Promotions";
  }
  if (pathname === "/payments" || pathname.startsWith("/payments/")) {
    return "Payments & Payouts";
  }
  const exact = flatNavItems.find((item) => item.href === pathname);
  if (exact) return exact.label;
  const nested = flatNavItems.find(
    (item) => pathname.startsWith(`${item.href}/`) && item.href !== "/",
  );
  return nested?.label ?? "Admin Console";
}
