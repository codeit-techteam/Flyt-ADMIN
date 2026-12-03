/**
 * Maps FLYT-Backend /admin/* payloads into Admin console view models.
 * Prefer real fields; use safe defaults only where the API does not yet return UI-only data.
 */

import { FLYT_CITIES, findCityForLatLng, type FlytCityId } from "@/config/cities";
import { isZoneId } from "@/config/zones";
import { buildPilotOnboarding, missingDocLabels } from "@/services/pilot-onboarding-demo";
import type {
  Customer,
  PaymentStatus,
  Pilot,
  Ride,
  RideMode,
  RideStatus,
  Transaction,
  Vehicle,
  VehicleCategory,
  VerificationStatus,
  ZoneId,
} from "@/types";

type BackendZoneRef = {
  id?: string;
  code?: string | null;
  name?: string | null;
  city?: string | null;
};

function resolveZoneId(zone?: BackendZoneRef | null): ZoneId | string | null {
  if (!zone) return null;
  const code = (zone.code ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (code && isZoneId(code)) return code;
  const rawId = (zone.id ?? "").trim();
  if (rawId && isZoneId(rawId.toLowerCase())) return rawId.toLowerCase() as ZoneId;
  const name = (zone.name ?? "").trim().toLowerCase();
  if (name) {
    const slug = name.replace(/\s+/g, "-");
    if (isZoneId(slug)) return slug;
  }
  // Preserve backend ServiceZone UUID so Live Ops zone filters still match.
  return rawId || null;
}

function resolveRideCity(
  row: Pick<BackendRide, "city" | "cityId">,
  pickupLat: number | null,
  pickupLng: number | null,
): string {
  if (row.city?.trim()) return row.city.trim();
  const id = row.cityId as FlytCityId | undefined;
  if (id && FLYT_CITIES[id]) return FLYT_CITIES[id].name;
  const resolved = findCityForLatLng(pickupLat ?? NaN, pickupLng ?? NaN);
  return resolved?.name ?? "Unknown location";
}

type BackendCustomer = {
  id: string;
  customerNumber?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  /** Resolved short-lived profile photo URL (backend resolves the storage key). */
  avatarUrl?: string | null;
  createdAt?: string;
  user?: { phone?: string | null; status?: string | null; email?: string | null } | null;
  stats?: {
    totalRides?: number;
    completedRides?: number;
    cancelledRides?: number;
    lifetimeSpending?: number;
    lastRideAt?: string | null;
  } | null;
};

type BackendPilot = {
  id: string;
  pilotNumber?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  city?: string | null;
  rating?: number | string | null;
  ratingAvg?: number | string | null;
  totalTrips?: number | null;
  createdAt?: string;
  status?: string | null;
  sheEligible?: boolean;
  user?: { phone?: string | null; status?: string | null; email?: string | null } | null;
  availability?: { status?: string | null } | null;
  verification?: { status?: string | null } | null;
  location?: {
    latitude?: number | string | null;
    longitude?: number | string | null;
    recordedAt?: string | Date | null;
    stale?: boolean | null;
  } | null;
  vehicles?: Array<{
    id?: string;
    vehicleNumber?: string | null;
    plateNumber?: string | null;
    category?: { code?: string | null } | null;
  }> | null;
};

type BackendRide = {
  id: string;
  rideNumber?: string | null;
  cityId?: string | null;
  city?: string | null;
  state?: string | null;
  zone?: BackendZoneRef | null;
  status?: string;
  mode?: string | null;
  rideType?: string | null;
  scheduledPickupAt?: string | null;
  scheduledDispatchAt?: string | null;
  dispatchStartedAt?: string | null;
  dispatchAttemptCount?: number | null;
  offers?: unknown[] | null;
  pickupAddress?: string | null;
  dropAddress?: string | null;
  pickupLat?: number | string | null;
  pickupLng?: number | string | null;
  dropLat?: number | string | null;
  dropLng?: number | string | null;
  estimatedFare?: number | string | null;
  finalFare?: number | string | null;
  createdAt?: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellation?: {
    cancelledBy?: string | null;
    statusAtCancel?: string | null;
    reasonCode?: string | null;
    reasonText?: string | null;
    feeAmount?: number | string | null;
  } | null;
  customerId?: string;
  pilotId?: string | null;
  customer?: {
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
    user?: { phone?: string | null } | null;
  } | null;
  pilot?: {
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
    user?: { phone?: string | null } | null;
    location?: {
      latitude?: number | null;
      longitude?: number | null;
      heading?: number | null;
      speedMps?: number | null;
      recordedAt?: string | null;
      stale?: boolean;
    } | null;
  } | null;
  /** Detail payload from getRideDetail — preferred over nested pilot.location. */
  pilotLiveLocation?: {
    latitude?: number | null;
    longitude?: number | null;
    heading?: number | null;
    speedMps?: number | null;
    recordedAt?: string | null;
    stale?: boolean;
  } | null;
  tracking?: Array<{
    latitude?: number | string | null;
    longitude?: number | string | null;
    recordedAt?: string | null;
    heading?: number | null;
    speedMps?: number | null;
  }> | null;
  payment?: { status?: string | null } | null;
  serviceCategory?: { code?: string | null } | null;
};

type BackendPayment = {
  id: string;
  rideId?: string | null;
  amount?: number | string | null;
  status?: string | null;
  method?: string | null;
  createdAt?: string;
  ride?: { rideNumber?: string | null } | null;
  customer?: { firstName?: string | null; lastName?: string | null } | null;
};

type BackendVehicle = {
  id: string;
  vehicleNumber?: string | null;
  plateNumber?: string | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  color?: string | null;
  status?: string | null;
  pilotId?: string | null;
  category?: { code?: string | null; name?: string | null } | null;
  pilot?: {
    id?: string;
    pilotNumber?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    city?: string | null;
  } | null;
};

function personName(first?: string | null, last?: string | null, fallback = "Unknown") {
  const n = [first, last].filter(Boolean).join(" ").trim();
  return n || fallback;
}

function mapUserStatus(status?: string | null): Customer["status"] {
  const s = (status ?? "").toUpperCase();
  if (s === "SUSPENDED") return "suspended";
  if (s === "DELETED" || s === "DISABLED") return "deleted";
  return "active";
}

function mapRideStatus(status?: string): RideStatus {
  switch ((status ?? "").toUpperCase()) {
    case "SCHEDULED":
      return "scheduled";
    case "REQUESTED":
    case "SEARCHING":
    case "OFFERED":
      return "searching";
    case "ACCEPTED":
      return "assigned";
    case "ARRIVED":
      return "arrived";
    case "IN_PROGRESS":
      return "in_progress";
    case "COMPLETED":
    case "PAYMENT_PENDING":
    case "PAID":
    case "SETTLED":
      return "completed";
    case "NO_PILOT_FOUND":
      // Still an active ops problem for scheduled rides — show as searching so
      // it is not mistaken for a customer cancellation.
      return "searching";
    case "CANCELLED":
    case "EXPIRED":
    case "REJECTED":
      return "cancelled";
    default:
      return "requested";
  }
}

function mapPaymentStatus(status?: string | null): PaymentStatus {
  switch ((status ?? "").toUpperCase()) {
    case "CAPTURED":
    case "AUTHORIZED":
    case "PAID":
    case "SUCCESS":
    case "SETTLED":
      return "paid";
    case "FAILED":
      return "failed";
    case "REFUNDED":
    case "PARTIAL_REFUND":
    case "PARTIALLY_REFUNDED":
      return "refunded";
    default:
      return "pending";
  }
}

function mapMode(mode?: string | null): RideMode {
  switch ((mode ?? "").toUpperCase()) {
    case "SHE":
      return "she";
    case "SILVER":
      return "silver";
    default:
      return "standard";
  }
}

function mapVehicleCategory(code?: string | null): VehicleCategory {
  const c = (code ?? "").toUpperCase();
  if (c.includes("BIKE")) return "bike";
  if (c.includes("AUTO")) return "auto";
  if (c.includes("SUV")) return "suv";
  if (c.includes("SEDAN")) return "sedan";
  if (c.includes("MINI") || c.includes("CAB")) return "mini";
  return "auto";
}

function mapVerification(status?: string | null): VerificationStatus {
  switch ((status ?? "").toUpperCase()) {
    case "APPROVED":
    case "VERIFIED":
    case "ACTIVE":
      return "approved";
    case "REJECTED":
      return "rejected";
    case "NEEDS_CORRECTION":
    case "INACTIVE":
      return "needs_correction";
    case "UNDER_REVIEW":
    case "PENDING_REVIEW":
      return "under_review";
    default:
      return "pending";
  }
}

/** Map admin UI verification actions → backend VehicleStatus. */
export function vehicleStatusFromVerification(status: VerificationStatus): string {
  switch (status) {
    case "approved":
      return "ACTIVE";
    case "rejected":
      return "REJECTED";
    case "needs_correction":
      return "INACTIVE";
    case "under_review":
      return "PENDING";
    default:
      return "PENDING";
  }
}

function mapPilotAvailability(
  availability?: string | null,
  userStatus?: string | null,
  pilotStatus?: string | null,
): Pilot["status"] {
  if ((userStatus ?? "").toUpperCase() === "SUSPENDED") return "suspended";
  if ((pilotStatus ?? "").toUpperCase() === "SUSPENDED") return "suspended";
  switch ((availability ?? "").toUpperCase()) {
    case "ONLINE":
      return "online";
    case "BUSY":
    case "ON_TRIP":
      return "busy";
    default:
      return "offline";
  }
}

function numOrNull(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function mapBackendCustomer(row: BackendCustomer): Customer {
  return {
    id: row.id,
    customerNumber: row.customerNumber ?? undefined,
    name: personName(row.firstName, row.lastName, "Customer"),
    email: row.email ?? row.user?.email ?? "",
    avatarUrl: row.avatarUrl ?? null,
    phone: row.user?.phone ?? "",
    city: "Unknown location",
    zoneId: null,
    status: mapUserStatus(row.user?.status),
    totalRides: Number(row.stats?.totalRides ?? 0),
    totalSpendInr: Number(row.stats?.lifetimeSpending ?? 0),
    joinedAt: row.createdAt ?? new Date().toISOString(),
    lastRideAt: row.stats?.lastRideAt ?? null,
  };
}

export function mapBackendPilot(row: BackendPilot): Pilot {
  const name = personName(row.firstName, row.lastName, "Pilot");
  const phone = row.user?.phone ?? "";
  const lat = numOrNull(row.location?.latitude);
  const lng = numOrNull(row.location?.longitude);
  const cityFromGps =
    lat != null && lng != null ? findCityForLatLng(lat, lng)?.name : null;
  const city = row.city?.trim() || cityFromGps || "Unknown location";
  const verification = mapVerification(row.verification?.status);
  const status = mapPilotAvailability(
    row.availability?.status,
    row.user?.status,
    row.status,
  );
  const joinedAt = row.createdAt ?? new Date().toISOString();
  const onboarding = buildPilotOnboarding({
    id: row.id,
    name,
    phone,
    city,
    status,
    verification,
    joinedAt,
  });
  const primaryVehicle = row.vehicles?.[0];
  return {
    id: row.id,
    pilotNumber: row.pilotNumber ?? undefined,
    name,
    email: row.email ?? row.user?.email ?? "",
    phone,
    city,
    status,
    verification,
    vehicleId: primaryVehicle?.id ?? null,
    vehicleNumber: primaryVehicle?.vehicleNumber ?? null,
    rating: Number(row.ratingAvg ?? row.rating ?? 0),
    totalTrips: Number(row.totalTrips ?? 0),
    documentsMissing: missingDocLabels(onboarding),
    joinedAt,
    onboarding,
  };
}

export function mapBackendRide(row: BackendRide): Ride {
  const customerName = personName(row.customer?.firstName, row.customer?.lastName, "Customer");
  const pilotName = row.pilot
    ? personName(row.pilot.firstName, row.pilot.lastName, "Pilot")
    : null;
  const fare = Number(row.finalFare ?? row.estimatedFare ?? 0);
  const pilotLoc = row.pilotLiveLocation ?? row.pilot?.location ?? null;
  const pickupLat = numOrNull(row.pickupLat);
  const pickupLng = numOrNull(row.pickupLng);
  const cityLabel = resolveRideCity(row, pickupLat, pickupLng);
  const zoneId = resolveZoneId(row.zone);
  const tracking = (row.tracking ?? [])
    .map((p) => {
      const lat = numOrNull(p.latitude);
      const lng = numOrNull(p.longitude);
      if (lat == null || lng == null || !p.recordedAt) return null;
      return {
        latitude: lat,
        longitude: lng,
        recordedAt: p.recordedAt,
        heading: p.heading != null ? Number(p.heading) : null,
        speedMps: p.speedMps != null ? Number(p.speedMps) : null,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p != null);
  return {
    id: row.id,
    rideNumber: row.rideNumber ?? undefined,
    customerName,
    customerId: row.customer?.id ?? row.customerId ?? "",
    customerPhone: row.customer?.user?.phone ?? null,
    pilotName,
    pilotId: row.pilot?.id ?? row.pilotId ?? null,
    pilotPhone: row.pilot?.user?.phone ?? null,
    pickup: row.pickupAddress ?? "Pickup",
    destination: row.dropAddress ?? "Drop",
    pickupLat,
    pickupLng,
    dropLat: numOrNull(row.dropLat),
    dropLng: numOrNull(row.dropLng),
    status: mapRideStatus(row.status),
    backendStatus: row.status ?? null,
    vehicleCategory: mapVehicleCategory(row.serviceCategory?.code),
    mode: mapMode(row.mode),
    rideType: (row.rideType ?? "").toUpperCase() === "SCHEDULED" ? "scheduled" : "immediate",
    scheduledPickupAt: row.scheduledPickupAt ?? null,
    scheduledDispatchAt: row.scheduledDispatchAt ?? null,
    dispatchStartedAt: row.dispatchStartedAt ?? null,
    dispatchAttemptCount:
      typeof row.dispatchAttemptCount === "number" ? row.dispatchAttemptCount : null,
    offerCount: Array.isArray(row.offers) ? row.offers.length : null,
    zoneId,
    fareInr: fare,
    paymentStatus: mapPaymentStatus(row.payment?.status),
    requestedAt: row.createdAt ?? new Date().toISOString(),
    completedAt: row.completedAt ?? null,
    cancelledAt: row.cancelledAt ?? null,
    cancelledBy: row.cancellation?.cancelledBy ?? null,
    statusAtCancel: row.cancellation?.statusAtCancel ?? null,
    cancelReasonCode: row.cancellation?.reasonCode ?? null,
    cancelReasonText: row.cancellation?.reasonText ?? null,
    city: cityLabel,
    tracking,
    pilotLocation: pilotLoc
      ? {
          latitude:
            pilotLoc.latitude != null && Number.isFinite(Number(pilotLoc.latitude))
              ? Number(pilotLoc.latitude)
              : null,
          longitude:
            pilotLoc.longitude != null && Number.isFinite(Number(pilotLoc.longitude))
              ? Number(pilotLoc.longitude)
              : null,
          heading:
            (pilotLoc as { heading?: number | null }).heading != null
              ? Number((pilotLoc as { heading?: number | null }).heading)
              : null,
          speedMps:
            (pilotLoc as { speedMps?: number | null }).speedMps != null
              ? Number((pilotLoc as { speedMps?: number | null }).speedMps)
              : null,
          recordedAt: pilotLoc.recordedAt ?? null,
          stale: Boolean(pilotLoc.stale),
        }
      : null,
  };
}

/** Prefer UUID for detail routes when list showed rideNumber. */
export function backendRideUuid(row: BackendRide): string {
  return row.id;
}

export function mapBackendPayment(row: BackendPayment): Transaction {
  const methodRaw = (row.method ?? "").toUpperCase();
  let method: Transaction["method"] = "upi";
  if (methodRaw.includes("CASH")) method = "cash";
  else if (methodRaw.includes("CARD")) method = "card";
  else if (methodRaw.includes("WALLET")) method = "wallet";
  else if (methodRaw.includes("BANK")) method = "bank";

  return {
    id: row.id,
    // Prefer UUID for /rides/:id routes; rideNumber is display-only elsewhere.
    rideId: row.rideId ?? null,
    type: "ride_payment",
    partyName: personName(row.customer?.firstName, row.customer?.lastName, "Customer"),
    amountInr: Number(row.amount ?? 0),
    method,
    status: mapPaymentStatus(row.status),
    createdAt: row.createdAt ?? new Date().toISOString(),
  };
}

export function mapBackendVehicle(row: BackendVehicle): Vehicle {
  return {
    id: row.id,
    vehicleNumber: row.vehicleNumber ?? undefined,
    plate: row.plateNumber ?? "—",
    make: row.make ?? "—",
    model: row.model ?? "—",
    year: row.year ?? 0,
    category: mapVehicleCategory(row.category?.code),
    color: row.color ?? "—",
    pilotId: row.pilot?.id ?? row.pilotId ?? null,
    pilotNumber: row.pilot?.pilotNumber ?? null,
    pilotName: row.pilot
      ? personName(row.pilot.firstName, row.pilot.lastName, "Pilot")
      : null,
    verification: mapVerification(row.status),
    city: row.pilot?.city ?? "—",
  };
}
