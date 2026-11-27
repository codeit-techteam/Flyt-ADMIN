"use client";

import { ZoneSelector, type ZoneSelection } from "@/components/analytics/zone-selector";
import { PageHeader } from "@/components/layout/page-header";
import { OperationsMap } from "@/components/maps/OperationsMap";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ALL_CITIES_ID } from "@/config/cities";
import { env } from "@/config/env";
import { isAdminMapsConfigured } from "@/config/maps";
import { ALL_ZONES_ID, FEATURED_ZONES, getZoneById, getZoneLabel, isZoneId } from "@/config/zones";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import {
  applyPilotLocationEvent,
  filterPilotsByStatus,
  filterRidesByStatus,
  isValidLatLng,
  mapCenterForLiveOps,
  vehicleCategoryLabel,
  zoneDisplayName,
  zoneShortLabel,
  type PilotStatusFilter,
  type RideStatusFilter,
} from "@/lib/live-operations";
import { useOpsCity } from "@/lib/ops-city-context";
import {
  incidentStatusLabel,
  rideStatusLabel,
  rideTone,
  severityLabel,
  severityTone,
} from "@/lib/status";
import { getLiveOperations } from "@/services/data";
import type { LiveOperationsSnapshot, LivePilotPin, Ride } from "@/types";
import {
  Activity,
  AlertTriangle,
  Bike,
  Crosshair,
  FlaskConical,
  MapPinned,
  Navigation,
  Radio,
  RefreshCw,
  Siren,
  Users,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

function LiveOperationsInner() {
  const router = useRouter();
  const { cityId, label: cityLabel } = useOpsCity();
  const searchParams = useSearchParams();
  const initialZone = (searchParams.get("zone") as ZoneSelection | null) ?? ALL_ZONES_ID;

  const [selection, setSelection] = useState<ZoneSelection | string>(() => {
    if (!initialZone || initialZone === ALL_ZONES_ID) return ALL_ZONES_ID;
    // Accept ServiceZone UUIDs and kebab ZoneIds — never silently drop deep links.
    return initialZone;
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<LiveOperationsSnapshot | null>(null);
  const [socketStatus, setSocketStatus] = useState<string>("disconnected");
  const [focusRideId, setFocusRideId] = useState<string | null>(null);
  const [selectedPilotId, setSelectedPilotId] = useState<string | null>(null);
  const [pilotFilter, setPilotFilter] = useState<PilotStatusFilter>("all");
  const [rideFilter, setRideFilter] = useState<RideStatusFilter>("all");
  const [showStalePilots, setShowStalePilots] = useState(false);
  const [followSelected, setFollowSelected] = useState(false);
  const [fitToken, setFitToken] = useState(() => `init-${Date.now()}`);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const syncUrl = useCallback(
    (zone: ZoneSelection | string) => {
      const params = new URLSearchParams();
      params.set("zone", zone);
      router.replace(`/live-operations?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const refresh = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!opts?.soft) setLoading(true);
      setError(null);
      try {
        const data = await getLiveOperations(selection as ZoneSelection, { cityId });
        setSnapshot(data);
        setLastSyncAt(new Date().toISOString());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load live operations");
      } finally {
        setLoading(false);
      }
    },
    [selection, cityId],
  );

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh({ soft: true }), 15_000);
    return () => window.clearInterval(poll);
  }, [refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh({ soft: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // Re-fit when city or zone changes — not on every GPS tick.
  useEffect(() => {
    setFitToken(`city-${cityId}-zone-${selection}-${Date.now()}`);
    setFocusRideId(null);
    setSelectedPilotId(null);
  }, [cityId, selection]);

  useEffect(() => {
    if (env.demoMode || !env.hasBackend) {
      setSocketStatus("disconnected");
      return;
    }
    let unsubStatus: (() => void) | undefined;
    let unsubLocation: (() => void) | undefined;
    let unsubRefresh: (() => void) | undefined;
    void import("@/lib/admin-socket").then(
      ({
        ADMIN_SOCKET_EVENTS,
        connectAdminSocket,
        onAdminSocketStatus,
        subscribeAdminEvents,
      }) => {
        connectAdminSocket();
        unsubStatus = onAdminSocketStatus((next) => {
          setSocketStatus(next);
          if (next === "connected") void refresh({ soft: true });
        });

        // Incremental GPS — avoid full snapshot round-trip on every fix.
        unsubLocation = subscribeAdminEvents(ADMIN_SOCKET_EVENTS.pilotLocation, (raw) => {
          const payload = raw as {
            pilotId?: string;
            availability?: string;
            status?: string;
            latitude?: number | null;
            longitude?: number | null;
            heading?: number | null;
            speedMps?: number | null;
            accuracyM?: number | null;
            recordedAt?: string | null;
            stale?: boolean;
            rideId?: string | null;
          };
          setSnapshot((prev) => {
            if (!prev?.isLive) return prev;
            const pilots = applyPilotLocationEvent(prev.pilots ?? [], payload);
            const rides = prev.activeRides.map((ride) => {
              if (!payload.pilotId || ride.pilotId !== payload.pilotId) return ride;
              if (!isValidLatLng(payload.latitude, payload.longitude)) return ride;
              return {
                ...ride,
                  pilotLocation: {
                  latitude: payload.latitude as number,
                  longitude: payload.longitude as number,
                  heading: payload.heading ?? null,
                  speedMps: payload.speedMps ?? null,
                  recordedAt: payload.recordedAt ?? new Date().toISOString(),
                  stale: payload.stale ?? ride.pilotLocation?.stale ?? false,
                },
              };
            });
            return {
              ...prev,
              pilots,
              activeRides: rides,
              counts: {
                ...prev.counts,
                onlinePilots: pilots.filter((p) => p.availability === "online").length,
                busyPilots: pilots.filter((p) => p.availability === "busy").length,
                stalePilotLocations: pilots.filter((p) => p.stale).length,
              },
            };
          });
          setLastSyncAt(new Date().toISOString());
        });

        unsubRefresh = subscribeAdminEvents(
          [
            ADMIN_SOCKET_EVENTS.rideUpdate,
            ADMIN_SOCKET_EVENTS.sosAlert,
            ADMIN_SOCKET_EVENTS.sosUpdate,
            ADMIN_SOCKET_EVENTS.dispatchUpdate,
          ],
          () => {
            void refresh({ soft: true });
          },
        );
      },
    );
    return () => {
      unsubStatus?.();
      unsubLocation?.();
      unsubRefresh?.();
    };
  }, [refresh]);

  // Cascading city → zone: drop a zone that does not belong to the selected city.
  useEffect(() => {
    if (selection === ALL_ZONES_ID || !snapshot?.isLive) return;
    const zoneIds = new Set(snapshot.byZone.map((z) => String(z.zoneId)));
    if (!zoneIds.has(String(selection))) {
      setSelection(ALL_ZONES_ID);
      syncUrl(ALL_ZONES_ID);
    }
  }, [cityId, snapshot, selection, syncUrl]);

  const onZoneChange = (id: ZoneSelection | string) => {
    setSelection(id);
    syncUrl(id);
    setFocusRideId(null);
  };

  const byZoneMap = useMemo(() => {
    const map = new Map<string, LiveOperationsSnapshot["byZone"][number]>();
    snapshot?.byZone.forEach((row) => map.set(String(row.zoneId), row));
    return map;
  }, [snapshot]);

  const zoneLabel =
    selection === ALL_ZONES_ID
      ? getZoneLabel(ALL_ZONES_ID)
      : zoneDisplayName(
          byZoneMap.get(String(selection)) ??
            (isZoneId(selection)
              ? { name: getZoneLabel(selection), code: selection }
              : { name: undefined, code: undefined, zoneId: String(selection) }),
        );

  const filteredRides = useMemo(() => {
    if (!snapshot) return [];
    return filterRidesByStatus(snapshot.activeRides, rideFilter);
  }, [snapshot, rideFilter]);

  const filteredPilots = useMemo(() => {
    if (!snapshot) return [];
    return filterPilotsByStatus(snapshot.pilots ?? [], pilotFilter);
  }, [snapshot, pilotFilter]);

  const displaySnapshot = useMemo((): LiveOperationsSnapshot | null => {
    if (!snapshot) return null;
    return {
      ...snapshot,
      activeRides: filteredRides,
      pilots: filteredPilots,
    };
  }, [snapshot, filteredRides, filteredPilots]);

  const livePins = useMemo(() => {
    if (!displaySnapshot) return [];
    const pins: Array<{ lat: number; lng: number }> = [];
    for (const p of displaySnapshot.pilots ?? []) {
      if (!p.stale && isValidLatLng(p.latitude, p.longitude)) {
        pins.push({ lat: p.latitude as number, lng: p.longitude as number });
      }
    }
    for (const r of displaySnapshot.activeRides) {
      if (isValidLatLng(r.pickupLat, r.pickupLng)) {
        pins.push({ lat: r.pickupLat as number, lng: r.pickupLng as number });
      }
      if (
        r.pilotLocation &&
        !r.pilotLocation.stale &&
        isValidLatLng(r.pilotLocation.latitude, r.pilotLocation.longitude)
      ) {
        pins.push({
          lat: r.pilotLocation.latitude as number,
          lng: r.pilotLocation.longitude as number,
        });
      }
    }
    return pins;
  }, [displaySnapshot]);

  const mapCenter = useMemo(
    () => mapCenterForLiveOps(cityId, livePins),
    [cityId, livePins],
  );

  // First live pins after empty → fit once (Kolkata Pilots must not stay on India fallback).
  const hadLivePins = useRef(false);
  useEffect(() => {
    if (livePins.length > 0 && !hadLivePins.current) {
      hadLivePins.current = true;
      setFitToken(`first-live-${Date.now()}`);
    }
    if (livePins.length === 0) hadLivePins.current = false;
  }, [livePins.length]);

  const focusTarget = useMemo(() => {
    if (!snapshot) return null;
    if (selectedPilotId) {
      const pilot = (snapshot.pilots ?? []).find((p) => p.id === selectedPilotId);
      if (pilot && isValidLatLng(pilot.latitude, pilot.longitude)) {
        return { lat: pilot.latitude as number, lng: pilot.longitude as number };
      }
    }
    if (!focusRideId) return null;
    const ride = snapshot.activeRides.find((r) => r.id === focusRideId);
    if (!ride) return null;
    // Prefer live pilot GPS; still focus stale coords when following a selected ride.
    if (
      ride.pilotLocation &&
      isValidLatLng(ride.pilotLocation.latitude, ride.pilotLocation.longitude) &&
      (!ride.pilotLocation.stale || followSelected || showStalePilots)
    ) {
      return {
        lat: ride.pilotLocation.latitude as number,
        lng: ride.pilotLocation.longitude as number,
      };
    }
    if (isValidLatLng(ride.pickupLat, ride.pickupLng)) {
      return { lat: ride.pickupLat as number, lng: ride.pickupLng as number };
    }
    return null;
  }, [snapshot, focusRideId, selectedPilotId, followSelected, showStalePilots]);

  const selectedPilot = useMemo(() => {
    if (!selectedPilotId || !snapshot) return null;
    return (snapshot.pilots ?? []).find((p) => p.id === selectedPilotId) ?? null;
  }, [snapshot, selectedPilotId]);

  const onRideSelect = (ride: Ride | string) => {
    const id = typeof ride === "string" ? ride : ride.id;
    setFocusRideId(id);
    setSelectedPilotId(null);
    setFitToken(`ride-${id}-${Date.now()}`);
  };

  const onPilotSelect = (pilot: LivePilotPin) => {
    setSelectedPilotId(pilot.id);
    setFocusRideId(pilot.activeRideId ?? null);
    setFitToken(`pilot-${pilot.id}-${Date.now()}`);
  };

  const requestFitToLive = () => {
    setFitToken(`fit-${Date.now()}`);
  };

  const liveZoneOptions = useMemo(() => {
    if (!snapshot?.isLive) return [];
    return snapshot.byZone.map((row) => ({
      id: String(row.zoneId),
      name: zoneDisplayName(row),
      shortLabel: zoneShortLabel(row.code, row.name),
      city: row.city,
    }));
  }, [snapshot]);

  const zoneCards = useMemo(() => {
    if (!snapshot) return [];
    if (snapshot.isLive) {
      const withActivity = snapshot.byZone.filter(
        (z) => z.activeRides > 0 || z.openSos > 0 || z.searching > 0,
      );
      const source = withActivity.length > 0 ? withActivity : snapshot.byZone;
      return source.slice(0, 8).map((row) => ({
        id: String(row.zoneId),
        name: zoneDisplayName(row),
        shortLabel: zoneShortLabel(row.code, row.name),
        city: row.city,
        active: row.activeRides,
        searching: row.searching,
        sos: row.openSos,
      }));
    }
    return FEATURED_ZONES.map((zone) => {
      const row = byZoneMap.get(zone.id);
      return {
        id: zone.id,
        name: zone.name,
        shortLabel: zone.shortLabel,
        city: zone.city,
        active: row?.activeRides ?? 0,
        searching: row?.searching ?? 0,
        sos: row?.openSos ?? 0,
      };
    });
  }, [snapshot, byZoneMap]);

  const counts = snapshot?.counts;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Operations"
        description={`${cityLabel} · ${zoneLabel} · real-time fleet GPS and active rides from FLYT Backend.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={socketStatus === "connected" ? "success" : "warning"}>
              <span className="inline-flex items-center gap-1">
                {socketStatus === "connected" ? (
                  <Radio className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                Socket {socketStatus}
              </span>
            </Badge>
            {isAdminMapsConfigured() ? (
              <Badge tone="success">
                <span className="inline-flex items-center gap-1">
                  <MapPinned className="h-3 w-3" />
                  Maps live
                </span>
              </Badge>
            ) : (
              <Badge tone="warning">
                <span className="inline-flex items-center gap-1">
                  <FlaskConical className="h-3 w-3" />
                  Maps key missing
                </span>
              </Badge>
            )}
            {snapshot?.isLive === false ? (
              <Badge tone="warning">
                <span className="inline-flex items-center gap-1">
                  <FlaskConical className="h-3 w-3" />
                  DEMO DATA
                </span>
              </Badge>
            ) : null}
            {lastSyncAt ? (
              <span className="text-[11px] text-muted">Synced {formatRelative(lastSyncAt)}</span>
            ) : null}
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-flyt-purple/40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {socketStatus === "disconnected" && snapshot?.isLive ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-warning">
              Socket disconnected — showing last snapshot. Reconnecting…
            </p>
            <button
              type="button"
              className="rounded-lg bg-flyt-purple px-3 py-1.5 text-xs font-semibold text-white"
              onClick={() => void refresh({ soft: true })}
            >
              Refresh now
            </button>
          </CardBody>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-danger">{error}</p>
            <button
              type="button"
              className="rounded-lg bg-flyt-purple px-3 py-1.5 text-xs font-semibold text-white"
              onClick={() => void refresh()}
            >
              Retry
            </button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardBody className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Filters · {cityLabel}
            {cityId === ALL_CITIES_ID
              ? " · map follows live GPS across all cities"
              : " · map follows Pilots in this city"}
          </p>
          <ZoneSelector
            value={selection}
            onChange={onZoneChange}
            zones={snapshot?.isLive ? liveZoneOptions : undefined}
          />

          <div className="flex flex-wrap gap-2 pt-1">
            {(
              [
                ["all", "All Pilots"],
                ["available", "Available"],
                ["busy", "On trip"],
                ["stale", "GPS stale"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPilotFilter(id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold",
                  pilotFilter === id
                    ? "border-flyt-purple bg-flyt-purple-soft text-flyt-purple"
                    : "border-border text-muted hover:border-flyt-purple/40",
                )}
              >
                {label}
              </button>
            ))}
            <span className="mx-1 text-border">|</span>
            {(
              [
                ["all", "All rides"],
                ["searching", "Searching"],
                ["assigned", "Assigned"],
                ["arrived", "Arrived"],
                ["in_progress", "In progress"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRideFilter(id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold",
                  rideFilter === id
                    ? "border-flyt-purple bg-flyt-purple-soft text-flyt-purple"
                    : "border-border text-muted hover:border-flyt-purple/40",
                )}
              >
                {label}
              </button>
            ))}
            <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={followSelected}
                onChange={(e) => setFollowSelected(e.target.checked)}
                className="rounded border-border"
              />
              Follow selected
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={showStalePilots}
                onChange={(e) => setShowStalePilots(e.target.checked)}
                className="rounded border-border"
              />
              Show stale GPS layer
            </label>
          </div>
        </CardBody>
      </Card>

      {loading || !snapshot || !displaySnapshot ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SnapStat
              label="Online Pilots"
              value={counts?.onlinePilots ?? filteredPilots.filter((p) => p.availability === "online").length}
              icon={Users}
              tone="brand"
            />
            <SnapStat
              label="Available"
              value={
                filteredPilots.filter((p) => p.availability === "online" && !p.stale).length
              }
              icon={Bike}
              tone="info"
            />
            <SnapStat
              label="On trip"
              value={counts?.busyPilots ?? filteredPilots.filter((p) => p.availability === "busy").length}
              icon={Navigation}
              tone="warning"
            />
            <SnapStat
              label="Active rides"
              value={filteredRides.length}
              icon={Radio}
              tone="brand"
            />
            <SnapStat
              label="Searching"
              value={
                filteredRides.filter(
                  (r) => r.status === "searching" || r.status === "requested",
                ).length
              }
              icon={Activity}
              tone="info"
            />
            <SnapStat
              label="Open SOS"
              value={snapshot.counts.openSos}
              hint={
                snapshot.counts.criticalSos > 0
                  ? `${snapshot.counts.criticalSos} critical`
                  : undefined
              }
              icon={Siren}
              tone="danger"
            />
          </div>

          {(counts?.stalePilotLocations ?? 0) > 0 ? (
            <p className="text-xs text-warning">
              {counts?.stalePilotLocations} Pilot GPS fix(es) stale — hidden from the live layer
              unless “Show stale GPS layer” is enabled.
            </p>
          ) : null}

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <Card>
              <CardHeader
                title="Operations map"
                description={
                  snapshot.isLive
                    ? `${cityLabel} · markers use real Pilot GPS. ${
                        mapCenter.isFallback
                          ? "Fallback center (no live pins yet)."
                          : "Fitted to live activity."
                      }`
                    : "Demo pins only — enable live mode and backend for real coordinates."
                }
                action={
                  <button
                    type="button"
                    onClick={requestFitToLive}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-flyt-purple/40"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Fit to live data
                  </button>
                }
              />
              <CardBody>
                <OperationsMap
                  snapshot={displaySnapshot}
                  defaultCenter={{ lat: mapCenter.lat, lng: mapCenter.lng }}
                  isFallbackCenter={mapCenter.isFallback}
                  focusTarget={focusTarget}
                  selectedPilotId={selectedPilotId}
                  selectedRideId={focusRideId}
                  fitToken={fitToken}
                  showStalePilots={showStalePilots}
                  followSelected={followSelected}
                  onPilotSelect={onPilotSelect}
                  onRideSelect={(id) => onRideSelect(id)}
                />
              </CardBody>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader
                  title={`Live Pilots (${filteredPilots.length})`}
                  description="Select to focus map"
                />
                <CardBody className="max-h-[320px] space-y-2 overflow-y-auto">
                  {filteredPilots.length === 0 ? (
                    <EmptyState
                      title="No online Pilots"
                      description={
                        snapshot.isLive
                          ? `No Pilots with GPS for ${cityLabel} match the current filters.`
                          : "Demo mode has no fleet GPS pins."
                      }
                      actionLabel="Refresh"
                      onAction={() => void refresh()}
                    />
                  ) : (
                    filteredPilots.map((pilot) => {
                      const selected = selectedPilotId === pilot.id;
                      return (
                        <button
                          key={pilot.id}
                          type="button"
                          onClick={() => onPilotSelect(pilot)}
                          className={cn(
                            "w-full rounded-lg border p-3 text-left transition",
                            selected
                              ? "border-flyt-purple bg-flyt-purple-soft/30"
                              : "border-border hover:border-flyt-purple/30",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-ink">{pilot.name}</p>
                            <Badge
                              tone={
                                pilot.stale
                                  ? "warning"
                                  : pilot.availability === "busy"
                                    ? "info"
                                    : "success"
                              }
                            >
                              {pilot.stale
                                ? "GPS stale"
                                : pilot.availability === "busy"
                                  ? "On trip"
                                  : "Available"}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {pilot.city ?? "City from GPS"}
                            {` · ${vehicleCategoryLabel(pilot.vehicleCategory)}`}
                            {pilot.plateNumber ? ` · ${pilot.plateNumber}` : ""}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {pilot.recordedAt
                              ? `GPS ${formatRelative(pilot.recordedAt)}`
                              : "No GPS yet"}
                            {isValidLatLng(pilot.latitude, pilot.longitude)
                              ? ` · ${Number(pilot.latitude).toFixed(4)}, ${Number(pilot.longitude).toFixed(4)}`
                              : ""}
                          </p>
                        </button>
                      );
                    })
                  )}
                </CardBody>
              </Card>

              {selectedPilot ? (
                <Card>
                  <CardHeader
                    title="Pilot details"
                    description={
                      selectedPilot.stale
                        ? "GPS stale — not shown as live"
                        : selectedPilot.availability === "busy"
                          ? "On trip"
                          : "Live"
                    }
                  />
                  <CardBody className="space-y-2 text-sm">
                    <DetailRow label="Name" value={selectedPilot.name} />
                    <DetailRow
                      label="Status"
                      value={
                        selectedPilot.stale
                          ? "GPS stale"
                          : selectedPilot.availability === "busy"
                            ? "On trip"
                            : selectedPilot.availability
                      }
                    />
                    <DetailRow label="City" value={selectedPilot.city ?? "—"} />
                    <DetailRow
                      label="Vehicle"
                      value={
                        [
                          vehicleCategoryLabel(selectedPilot.vehicleCategory),
                          selectedPilot.plateNumber,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"
                      }
                    />
                    <DetailRow
                      label="Speed"
                      value={
                        selectedPilot.speedMps != null
                          ? `${(selectedPilot.speedMps * 3.6).toFixed(0)} km/h`
                          : "—"
                      }
                    />
                    <DetailRow
                      label="Heading"
                      value={
                        selectedPilot.heading != null
                          ? `${Math.round(selectedPilot.heading)}°`
                          : "—"
                      }
                    />
                    <DetailRow
                      label="Accuracy"
                      value={
                        selectedPilot.accuracyM != null
                          ? `±${Math.round(selectedPilot.accuracyM)} m`
                          : "—"
                      }
                    />
                    <DetailRow
                      label="Last GPS"
                      value={
                        selectedPilot.recordedAt
                          ? formatRelative(selectedPilot.recordedAt)
                          : "—"
                      }
                    />
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Link
                        href={`/pilots/${selectedPilot.id}`}
                        className="text-xs font-semibold text-flyt-purple hover:underline"
                      >
                        View profile
                      </Link>
                      {selectedPilot.activeRideId ? (
                        <Link
                          href={`/rides/${selectedPilot.activeRideId}`}
                          className="text-xs font-semibold text-flyt-purple hover:underline"
                        >
                          Current ride
                        </Link>
                      ) : null}
                    </div>
                  </CardBody>
                </Card>
              ) : null}
            </div>
          </div>

          {selection === ALL_ZONES_ID ? (
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Zone-wise activity</h2>
                  <p className="text-xs text-muted">
                    {snapshot.isLive
                      ? `${cityLabel} · configured service zones with live activity`
                      : "Featured corridors · select a zone to focus the board"}
                  </p>
                </div>
                <Link
                  href="/service-areas"
                  className="text-xs font-semibold text-flyt-purple hover:underline"
                >
                  All service areas
                </Link>
              </div>
              {zoneCards.length === 0 ? (
                <Card>
                  <CardBody>
                    <p className="text-sm text-muted">
                      No service zones with activity for {cityLabel}. Active rides still appear in
                      the list below when present.
                    </p>
                  </CardBody>
                </Card>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {zoneCards.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => onZoneChange(zone.id)}
                      className="rounded-2xl border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-flyt-purple/30 hover:shadow-[var(--shadow-overlay)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-flyt-purple"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-flyt-purple text-xs font-bold text-white">
                          {zone.shortLabel}
                        </span>
                        {zone.sos > 0 ? (
                          <Badge tone="danger">{zone.sos} SOS</Badge>
                        ) : (
                          <Badge tone="success">Clear</Badge>
                        )}
                      </div>
                      <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-ink">
                        <MapPinned className="h-3.5 w-3.5 text-flyt-purple" />
                        {zone.name}
                      </p>
                      {zone.city ? (
                        <p className="mt-0.5 text-xs text-muted">{zone.city}</p>
                      ) : null}
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <dt className="text-muted">Active</dt>
                          <dd className="font-bold tabular-nums text-ink">{zone.active}</dd>
                        </div>
                        <div>
                          <dt className="text-muted">Searching</dt>
                          <dd className="font-bold tabular-nums text-ink">{zone.searching}</dd>
                        </div>
                      </dl>
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title={`Active rides (${filteredRides.length})`}
                description={
                  snapshot.isLive
                    ? selection === ALL_ZONES_ID
                      ? `${cityLabel} · live snapshot + socket GPS`
                      : `${cityLabel} · ${zoneLabel} · live feed`
                    : "Demo snapshot"
                }
              />
              <CardBody className="space-y-3">
                {filteredRides.length === 0 ? (
                  <EmptyState
                    title="No active rides"
                    description={
                      snapshot.isLive
                        ? `No rides match the current filters for ${cityLabel}.`
                        : "Try another corridor or switch back to all zones."
                    }
                    actionLabel="Refresh"
                    onAction={() => void refresh()}
                  />
                ) : (
                  filteredRides.map((ride) => {
                    const zone =
                      ride.zoneId && isZoneId(ride.zoneId)
                        ? getZoneById(ride.zoneId)
                        : undefined;
                    const zoneRow = ride.zoneId
                      ? byZoneMap.get(String(ride.zoneId))
                      : undefined;
                    const zoneName =
                      zone?.name ??
                      (zoneRow ? zoneDisplayName(zoneRow) : undefined);
                    const selected = focusRideId === ride.id;
                    return (
                      <div
                        key={ride.id}
                        className={cn(
                          "flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between",
                          selected
                            ? "border-flyt-purple bg-flyt-purple-soft/30"
                            : "border-border hover:border-flyt-purple/30",
                        )}
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => onRideSelect(ride)}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-xs font-semibold text-flyt-purple">
                              {ride.rideNumber ?? ride.id}
                            </p>
                            <span className="inline-flex items-center gap-1 rounded-full bg-ground px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                              {ride.city}
                            </span>
                            {zoneName ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-flyt-purple-soft/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-flyt-purple">
                                <MapPinned className="h-3 w-3" />
                                {zone?.shortLabel ?? zoneName}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-sm text-ink">
                            {ride.customerName} · {ride.pilotName ?? "Searching Pilot"}
                          </p>
                          <p className="text-xs text-muted">
                            {ride.pickup} → {ride.destination}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge tone={rideTone(ride.status)}>
                            {rideStatusLabel[ride.status]}
                          </Badge>
                          <Link
                            href={`/rides/${ride.id}`}
                            className="text-xs font-semibold text-flyt-purple hover:underline"
                          >
                            Details
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title={`Open SOS (${snapshot.openSos.length})`}
                description={
                  snapshot.counts.criticalSos > 0
                    ? `${snapshot.counts.criticalSos} critical`
                    : "No critical alerts"
                }
              />
              <CardBody className="space-y-3">
                {snapshot.openSos.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-ground/40 px-3 py-8 text-center">
                    <AlertTriangle className="mx-auto h-5 w-5 text-muted" />
                    <p className="mt-2 text-sm font-medium text-ink">No open SOS</p>
                    <p className="mt-1 text-xs text-muted">
                      Safety queue is clear for {cityLabel}
                      {selection !== ALL_ZONES_ID ? ` · ${zoneLabel}` : ""}.
                    </p>
                  </div>
                ) : (
                  snapshot.openSos.map((incident) => {
                    const zone =
                      incident.zoneId && isZoneId(incident.zoneId)
                        ? getZoneById(incident.zoneId)
                        : undefined;
                    return (
                      <Link
                        key={incident.id}
                        href={`/safety/${incident.id}`}
                        className="block rounded-lg border border-red-200 bg-danger-soft/40 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono text-xs font-semibold">{incident.id}</p>
                          <Badge tone={severityTone(incident.severity)}>
                            {severityLabel[incident.severity]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-ink">{incident.summary}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="font-semibold text-flyt-purple">{incident.city}</span>
                          {zone ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-flyt-purple">
                              <MapPinned className="h-3 w-3" />
                              {zone.name}
                            </span>
                          ) : null}
                          <span>{incidentStatusLabel[incident.status]}</span>
                          <span>·</span>
                          <span>{formatRelative(incident.openedAt)}</span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-right text-xs font-semibold text-ink">{value}</span>
    </div>
  );
}

function SnapStat({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  hint?: string;
  icon: typeof Radio;
  tone: "brand" | "warning" | "info" | "danger";
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-xl",
            tone === "brand" && "bg-flyt-purple-soft text-flyt-purple",
            tone === "warning" && "bg-warning-soft text-warning",
            tone === "info" && "bg-info-soft text-info",
            tone === "danger" && "bg-danger-soft text-danger",
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-0.5 text-xs font-medium text-danger">{hint}</p> : null}
    </div>
  );
}

export default function LiveOperationsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      }
    >
      <LiveOperationsInner />
    </Suspense>
  );
}
