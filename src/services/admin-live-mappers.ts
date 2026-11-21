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
  user?: { phone?: string | null; status?: string | null } | null;
};

type BackendPilot = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  city?: string | null;
  rating?: number | string | null;
  totalTrips?: number | null;
  createdAt?: string;
  status?: string | null;
  user?: { phone?: string | null; status?: string | null } | null;
  availability?: { status?: string | null } | null;
  verification?: { status?: string | null } | null;
};

type BackendRide = {
  id: string;
  rideNumber?: string | null;
  status?: string;
  mode?: string | null;
  pickupAddress?: string | null;
  dropAddress?: string | null;
  estimatedFare?: number | string | null;
  finalFare?: number | string | null;
  createdAt?: string;
  completedAt?: string | null;
  customerId?: string;
  pilotId?: string | null;
  customer?: { id?: string; firstName?: string | null; lastName?: string | null } | null;
  pilot?: { id?: string; firstName?: string | null; lastName?: string | null } | null;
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
      return "cancelled";
    default:
      return "requested";
  }
}

function mapPaymentStatus(status?: string | null): PaymentStatus {
  switch ((status ?? "").toUpperCase()) {
    case "CAPTURED":
    case "PAID":
    case "SUCCESS":
    case "SETTLED":
      return "paid";
    case "FAILED":
      return "failed";
    case "REFUNDED":
    case "PARTIAL_REFUND":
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
      return "approved";
    case "REJECTED":
      return "rejected";
    case "NEEDS_CORRECTION":
      return "needs_correction";
    case "UNDER_REVIEW":
    case "PENDING_REVIEW":
      return "under_review";
    default:
      return "pending";
  }
}

function mapPilotAvailability(
  availability?: string | null,
  userStatus?: string | null,
): Pilot["status"] {
  if ((userStatus ?? "").toUpperCase() === "SUSPENDED") return "suspended";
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

export function mapBackendCustomer(row: BackendCustomer): Customer {
  return {
    id: row.id,
    name: personName(row.firstName, row.lastName, "Customer"),
    email: row.email ?? "",
    phone: row.user?.phone ?? "",
    city: "Hyderabad",
    zoneId: DEFAULT_ZONE,
    status: mapUserStatus(row.user?.status),
    totalRides: 0,
    totalSpendInr: 0,
    joinedAt: row.createdAt ?? new Date().toISOString(),
    lastRideAt: null,
  };
}

export function mapBackendPilot(row: BackendPilot): Pilot {
  const name = personName(row.firstName, row.lastName, "Pilot");
  const phone = row.user?.phone ?? "";
  const city = row.city ?? "Hyderabad";
  const verification = mapVerification(row.verification?.status);
  const status = mapPilotAvailability(row.availability?.status, row.user?.status);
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
  return {
    id: row.id,
    name,
    email: row.email ?? "",
    phone,
    city,
    status,
    verification,
    vehicleId: null,
    rating: Number(row.rating ?? 0),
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
  return {
    id: row.rideNumber ?? row.id,
    customerName,
    customerId: row.customer?.id ?? row.customerId ?? "",
    pilotName,
    pilotId: row.pilot?.id ?? row.pilotId ?? null,
    pickup: row.pickupAddress ?? "Pickup",
    destination: row.dropAddress ?? "Drop",
    status: mapRideStatus(row.status),
    vehicleCategory: mapVehicleCategory(row.serviceCategory?.code),
    mode: mapMode(row.mode),
    zoneId: DEFAULT_ZONE,
    fareInr: fare,
    paymentStatus: mapPaymentStatus(row.payment?.status),
    requestedAt: row.createdAt ?? new Date().toISOString(),
    completedAt: row.completedAt ?? null,
    city: "Hyderabad",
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
    rideId: row.ride?.rideNumber ?? row.rideId ?? null,
    type: "ride_payment",
    partyName: "Customer",
    amountInr: Number(row.amount ?? 0),
    method,
    status: mapPaymentStatus(row.status),
    createdAt: row.createdAt ?? new Date().toISOString(),
  };
}
