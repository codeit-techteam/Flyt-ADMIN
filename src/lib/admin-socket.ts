/**
 * Admin Socket.IO client — reconnects with JWT, joins admin rooms via handshake.
 * Falls back gracefully when socket URL / token is missing.
 */

import { apiConfig } from "@/config/api";
import { getStoredAccessToken } from "@/lib/api-client";
import { io, type Socket } from "socket.io-client";

export type AdminSocketStatus = "disconnected" | "connecting" | "connected" | "error";

type Handler = (payload: unknown) => void;

let socket: Socket | null = null;
let status: AdminSocketStatus = "disconnected";
const statusListeners = new Set<(s: AdminSocketStatus) => void>();

function setStatus(next: AdminSocketStatus) {
  status = next;
  statusListeners.forEach((fn) => fn(next));
}

export function getAdminSocketStatus(): AdminSocketStatus {
  return status;
}

export function onAdminSocketStatus(listener: (s: AdminSocketStatus) => void): () => void {
  statusListeners.add(listener);
  listener(status);
  return () => statusListeners.delete(listener);
}

export function getAdminSocket(): Socket | null {
  return socket;
}

export function connectAdminSocket(): Socket | null {
  if (typeof window === "undefined") return null;
  const token = getStoredAccessToken();
  const url = typeof apiConfig.socketUrl === "string" ? apiConfig.socketUrl.trim() : "";
  if (!token || !url) {
    setStatus("disconnected");
    return null;
  }

  if (socket?.connected) return socket;

  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  try {
    setStatus("connecting");
    socket = io(url, {
      transports: ["websocket", "polling"],
      auth: { token },
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });

    socket.on("connect", () => setStatus("connected"));
    socket.on("disconnect", () => setStatus("disconnected"));
    socket.on("connect_error", () => setStatus("error"));
    // After reconnect, listeners that registered soft-refresh will re-sync via
    // their own handlers; expose status so Live Ops can also re-fetch.

    return socket;
  } catch {
    socket = null;
    setStatus("error");
    return null;
  }
}

/** True only when the socket has an active connected transport. */
export function isAdminSocketConnected(): boolean {
  return Boolean(socket?.connected) && status === "connected";
}

export function disconnectAdminSocket() {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
  setStatus("disconnected");
}

/** Subscribe to one or more admin events; returns unsubscribe. */
export function subscribeAdminEvents(
  events: string | string[],
  handler: Handler,
): () => void {
  const s = connectAdminSocket();
  const list = Array.isArray(events) ? events : [events];
  if (!s) return () => undefined;

  for (const event of list) s.on(event, handler);
  return () => {
    for (const event of list) s.off(event, handler);
  };
}

export const ADMIN_SOCKET_EVENTS = {
  rideUpdate: "admin:ride:update",
  pilotLocation: "admin:pilot:location",
  dispatchUpdate: "admin:dispatch:update",
  sosAlert: "admin:sos:alert",
  sosUpdate: "admin:sos:update",
  sosLocation: "admin:sos:location",
  sosResponder: "admin:sos:responder",
  safetyRequest: "admin:safety:request",
  safetySession: "admin:safety:session",
  safetyCall: "admin:safety:call",
  safetyPilot: "admin:safety:pilot",
  safetyRide: "admin:safety:ride",
  safetyOperator: "admin:safety:operator",
  safetyReportCreated: "admin:safety-report:created",
  safetyReportUpdated: "admin:safety-report:updated",
  pricingSurgeUpdated: "admin:pricing:surge:updated",
  pricingSurgeConfigChanged: "admin:pricing:surge:configuration:changed",
  pricingSurgeDisabled: "pricing:surge:disabled",
  heatmapUpdate: "admin:heatmap:update",
  heatmapStale: "heatmap:stale",
  heatmapConfigUpdate: "admin:heatmap:configuration:update",
} as const;

/** Join admin heatmap rooms; re-emit on every connect/reconnect. */
export function subscribeAdminHeatmap(
  cityId: string,
  categoryId?: string | null,
): () => void {
  const s = connectAdminSocket();
  if (!s) return () => undefined;

  const emitSubscribe = () => {
    s.emit("admin:heatmap:subscribe", { cityId, categoryId: categoryId ?? undefined });
  };

  emitSubscribe();
  s.on("connect", emitSubscribe);

  return () => {
    s.off("connect", emitSubscribe);
    s.emit("heatmap:unsubscribe", { cityId, categoryId: categoryId ?? undefined });
  };
}

/** Join admin surge pricing rooms; re-emit on every connect/reconnect. */
export function subscribeAdminSurge(
  cityId: string,
  categoryId?: string | null,
): () => void {
  const s = connectAdminSocket();
  if (!s) return () => undefined;

  const emitSubscribe = () => {
    s.emit("admin:pricing:surge:subscribe", {
      cityId,
      categoryId: categoryId ?? undefined,
    });
  };

  emitSubscribe();
  s.on("connect", emitSubscribe);

  return () => {
    s.off("connect", emitSubscribe);
  };
}
