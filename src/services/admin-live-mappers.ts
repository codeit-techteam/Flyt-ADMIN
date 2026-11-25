/**
 * Maps FLYT-Backend /admin/* payloads into Admin console view models.
 * Prefer real fields; use safe defaults only where the API does not yet return UI-only data.
 */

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

const DEFAULT_ZONE: ZoneId = "gachibowli";

type BackendCustomer = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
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
  vehicles?: Array<{
    id?: string;
    plateNumber?: string | null;
    category?: { code?: string | null } | null;
  }> | null;
};

type BackendRide = {
  id: string;
  rideNumber?: string | null;
  status?: string;
  mode?: string | null;
  rideType?: string | null;
  scheduledPickupAt?: string | null;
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
      recordedAt?: string | null;
      stale?: boolean;
    } | null;
  } | null;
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
    case "CANCELLED":
    case "EXPIRED":
    case "NO_PILOT_FOUND":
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
    name: personName(row.firstName, row.lastName, "Customer"),
    email: row.email ?? row.user?.email ?? "",
    phone: row.user?.phone ?? "",
    city: "Hyderabad",
    zoneId: DEFAULT_ZONE,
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
  const city = row.city ?? "Hyderabad";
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
    name,
    email: row.email ?? row.user?.email ?? "",
    phone,
    city,
    status,
    verification,
    vehicleId: primaryVehicle?.id ?? null,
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
  const pilotLoc = row.pilot?.location;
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
    pickupLat: numOrNull(row.pickupLat),
    pickupLng: numOrNull(row.pickupLng),
    dropLat: numOrNull(row.dropLat),
    dropLng: numOrNull(row.dropLng),
    status: mapRideStatus(row.status),
    vehicleCategory: mapVehicleCategory(row.serviceCategory?.code),
    mode: mapMode(row.mode),
    rideType: (row.rideType ?? "").toUpperCase() === "SCHEDULED" ? "scheduled" : "immediate",
    scheduledPickupAt: row.scheduledPickupAt ?? null,
    zoneId: DEFAULT_ZONE,
    fareInr: fare,
    paymentStatus: mapPaymentStatus(row.payment?.status),
    requestedAt: row.createdAt ?? new Date().toISOString(),
    completedAt: row.completedAt ?? null,
    city: "Hyderabad",
    pilotLocation: pilotLoc
      ? {
          latitude: pilotLoc.latitude ?? null,
          longitude: pilotLoc.longitude ?? null,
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
    plate: row.plateNumber ?? "—",
    make: row.make ?? "—",
    model: row.model ?? "—",
    year: row.year ?? 0,
    category: mapVehicleCategory(row.category?.code),
    color: row.color ?? "—",
    pilotId: row.pilot?.id ?? row.pilotId ?? null,
    pilotName: row.pilot
      ? personName(row.pilot.firstName, row.pilot.lastName, "Pilot")
      : null,
    verification: mapVerification(row.status),
    city: row.pilot?.city ?? "—",
  };
}
