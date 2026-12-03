export type RideStatus =
  | "scheduled"
  | "requested"
  | "searching"
  | "assigned"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export type RideType = "immediate" | "scheduled";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type VerificationStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "needs_correction";

export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "open" | "acknowledged" | "escalated" | "resolved";

/**
 * Customer-bookable ride / vehicle category IDs.
 * Matches FLYT `VehicleType`. SHE / Silver are modes, not categories.
 * See `config/ride-categories.ts`.
 */
export type VehicleCategory = "bike" | "auto" | "mini" | "sedan" | "suv";

/** Rider experience / dispatch modes — not vehicle types. */
export type RideMode = "standard" | "she" | "silver";

export type Ride = {
  /** Backend ride UUID — use for detail routes and API calls. */
  id: string;
  /** Human-readable ride number when available. */
  rideNumber?: string;
  customerName: string;
  customerId: string;
  customerPhone?: string | null;
  pilotName: string | null;
  pilotId: string | null;
  pilotPhone?: string | null;
  pickup: string;
  destination: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropLat?: number | null;
  dropLng?: number | null;
  status: RideStatus;
  vehicleCategory: VehicleCategory;
  /** Rider experience / dispatch mode — not a vehicle category. */
  mode: RideMode;
  /** IMMEDIATE (default) or SCHEDULED future booking. */
  rideType: RideType;
  /** ISO scheduled pickup when rideType is scheduled. */
  scheduledPickupAt: string | null;
  /** ISO when matching should start (pickup − dispatch lead). */
  scheduledDispatchAt?: string | null;
  /** ISO when dispatch actually started. */
  dispatchStartedAt?: string | null;
  /** Matching attempts so far (resets within scheduled search window). */
  dispatchAttemptCount?: number | null;
  /** Offer rows when loaded from ride detail. */
  offerCount?: number | null;
  /**
   * Pickup operational zone — demo kebab ZoneId or backend ServiceZone UUID.
   * Null when unassigned / unresolved (never invent a city zone).
   */
  zoneId: ZoneId | string | null;
  fareInr: number;
  paymentStatus: PaymentStatus;
  requestedAt: string;
  completedAt: string | null;
  /** ISO when the ride was cancelled (backend cancelledAt). */
  cancelledAt?: string | null;
  /** CUSTOMER | PILOT | ADMIN | SYSTEM when cancelled. */
  cancelledBy?: string | null;
  /** Prior status at cancellation time. */
  statusAtCancel?: string | null;
  cancelReasonCode?: string | null;
  cancelReasonText?: string | null;
  city: string;
  /** Live pilot GPS when fresh; null/stale when unavailable. */
  pilotLocation?: {
    latitude: number | null;
    longitude: number | null;
    heading?: number | null;
    speedMps?: number | null;
    recordedAt: string | null;
    stale: boolean;
  } | null;
  /** Raw backend RideStatus (SCHEDULED, SEARCHING, …) for ops detail. */
  backendStatus?: string | null;
  /** Breadcrumb trail from ride_tracking when available. */
  tracking?: Array<{
    latitude: number;
    longitude: number;
    recordedAt: string;
    heading?: number | null;
    speedMps?: number | null;
  }>;
};

export type Customer = {
  /** Backend customer UUID — use for detail routes and API calls. */
  id: string;
  /** Human-readable Customer ID (e.g. CUS…). */
  customerNumber?: string;
  name: string;
  email: string;
  phone: string;
  /** Short-lived authorized profile photo URL from the backend; null → initials. */
  avatarUrl?: string | null;
  city: string;
  /** Home / primary operational zone when known. */
  zoneId: ZoneId | null;
  status: "active" | "suspended" | "deleted";
  totalRides: number;
  totalSpendInr: number;
  joinedAt: string;
  lastRideAt: string | null;
};

/** Document type IDs — mirrors FLYT-Pilot `DocumentTypeId`. */
export type PilotDocumentTypeId =
  | "driving_licence"
  | "driving_licence_back"
  | "registration_certificate"
  | "vehicle_insurance"
  | "commercial_permit"
  | "fitness_certificate"
  | "identity_kyc"
  | "ownership_authorisation";

/** Document statuses shown in admin review — mirrors FLYT-Pilot review states. */
export type PilotDocumentStatus =
  | "missing"
  | "uploaded"
  | "under_review"
  | "verified"
  | "rejected"
  | "expired";

/** Pilot onboarding category — mirrors FLYT-Pilot `VehicleCategoryId`. */
export type PilotOnboardingCategoryId = "bike" | "auto" | "cab" | "sedan" | "suv";

export type PilotDocumentRecord = {
  /** Backend document UUID when live. */
  id?: string;
  type: PilotDocumentTypeId;
  status: PilotDocumentStatus;
  fileName?: string;
  mimeType?: string;
  uploadedAt?: string;
  expiryDate?: string;
  rejectionReason?: string;
  reviewedAt?: string;
  /** Legacy relative path only for pre-Azure local files. Azure files use the audited access endpoint. */
  viewPath?: string | null;
  hasFile?: boolean;
  /** Azure StoredFile id — preview/download goes through a short-lived SAS, never a permanent URL. */
  storedFileId?: string | null;
};

export type StoredFileRecord = {
  id: string;
  category: string;
  documentType?: string | null;
  originalFileName: string;
  mimeType: string;
  fileSize?: number | null;
  uploadStatus: string;
  verificationStatus?: string | null;
  uploadedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
};

export type PilotDrivingLicence = {
  holderName: string;
  licenceNumber: string;
  issuingState: string;
  issueDate: string;
  expiryDate: string;
  vehicleClass: string;
};

export type PilotOnboardingVehicle = {
  categoryId: PilotOnboardingCategoryId | "";
  registrationNumber: string;
  make: string;
  model: string;
  year: string;
  fuelType: "petrol" | "diesel" | "cng" | "electric" | "hybrid" | "";
  color: string;
  ownership: "owned" | "leased" | "authorised" | "";
};

export type PilotBankDetails = {
  accountHolderName: string;
  bankName: string;
  accountNumberLast4: string;
  ifsc: string;
  upiId: string;
  consentAccepted: boolean;
  status: "draft" | "pending" | "verified" | "demo";
};

export type PilotIdentitySelfie = {
  status: "missing" | "uploaded" | "under_review" | "rejected";
  uploadedAt?: string;
  rejectionReason?: string;
  /** Demo placeholder — real builds would use a signed URL. */
  previewLabel?: string;
};

export type PilotLiveLocation = {
  latitude: number;
  longitude: number;
  label: string;
  updatedAt: string;
};

/**
 * Full onboarding payload as submitted from the Pilot app.
 * Shape mirrors FLYT-Pilot `SessionUser` profile / vehicle / docs / bank / selfie.
 */
export type PilotOnboarding = {
  applicationReference: string | null;
  submittedAt: string | null;
  applicationConsentAccepted: boolean;
  sheEligible: boolean;
  preferredLanguage: "en" | "hi" | "ur";
  dateOfBirth: string;
  gender: "male" | "female" | "other" | "prefer_not_to_say" | "";
  operatingCity: string;
  drivingLicence: PilotDrivingLicence | null;
  vehicle: PilotOnboardingVehicle | null;
  documents: PilotDocumentRecord[];
  identitySelfie: PilotIdentitySelfie;
  bank: PilotBankDetails | null;
  /** Last known GPS when Pilot granted location (demo for online/busy). */
  lastKnownLocation: PilotLiveLocation | null;
};

export type Pilot = {
  /** Backend pilot UUID — use for detail routes and API calls. */
  id: string;
  /** Human-readable Pilot ID (e.g. PLT…). */
  pilotNumber?: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  status: "online" | "offline" | "busy" | "suspended";
  verification: VerificationStatus;
  vehicleId: string | null;
  /** Human-readable Vehicle ID when a primary vehicle is linked. */
  vehicleNumber?: string | null;
  rating: number;
  totalTrips: number;
  /** Derived labels for list views — prefer `onboarding.documents` on detail. */
  documentsMissing: string[];
  joinedAt: string;
  onboarding: PilotOnboarding;
};

export type Vehicle = {
  /** Backend vehicle UUID — use for detail routes and API calls. */
  id: string;
  /** Human-readable Vehicle ID (e.g. VEH…). */
  vehicleNumber?: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  category: VehicleCategory;
  color: string;
  pilotId: string | null;
  /** Human-readable Pilot ID when assigned. */
  pilotNumber?: string | null;
  pilotName: string | null;
  verification: VerificationStatus;
  city: string;
};

export type Transaction = {
  id: string;
  rideId: string | null;
  type: "ride_payment" | "refund" | "pilot_payout" | "adjustment";
  partyName: string;
  amountInr: number;
  method: "upi" | "card" | "wallet" | "cash" | "bank";
  status: PaymentStatus;
  createdAt: string;
};

/**
 * Thin demo SOS row used by Dashboard / Live Operations mock snapshots.
 * Live Emergency Ops uses `SosLiveIncident*` types below.
 */
export type SosIncident = {
  id: string;
  rideId: string;
  reporter: "customer" | "pilot";
  reporterName: string;
  pilotName: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  city: string;
  /** Operational zone where the incident was reported. */
  zoneId: ZoneId | null;
  summary: string;
  openedAt: string;
  updatedAt: string;
};

/** Mirrors backend `SosStatus`. */
export type SosLiveStatus =
  | "OPEN"
  | "TRIGGERED"
  | "INCIDENT_CREATED"
  | "CONTACTS_NOTIFIED"
  | "ADMIN_ALERTED"
  | "RESPONDER_SEARCHING"
  | "RESPONDER_OFFERED"
  | "RESPONDER_ACCEPTED"
  | "RESPONDER_EN_ROUTE"
  | "RESPONDER_ARRIVED"
  | "ASSISTANCE_ACTIVE"
  | "EMERGENCY_HANDOVER"
  | "ACKNOWLEDGED"
  | "NO_LOCATION"
  | "NO_RESPONDER_AVAILABLE"
  | "RESOLVED"
  | "CLOSED"
  | "CANCELLED"
  | "FALSE_ALARM"
  | "FALSE_ALARM_REVIEW"
  | "FAILED";

/** Mirrors backend `SosSeverity`. */
export type SosLiveSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

/** Mirrors backend `SosIncidentType`. */
export type SosLiveIncidentType =
  | "CUSTOMER_SOS"
  | "PILOT_SOS"
  | "ASSISTANCE_ESCALATION"
  | "MANUAL_ADMIN";

/** Mirrors backend `SosTriggeredByRole`. */
export type SosTriggeredByRole = "CUSTOMER" | "PILOT" | "ADMIN" | "SYSTEM";

/** Mirrors backend `SosOfferStatus`. */
export type SosOfferStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "CANCELLED";

/** Mirrors backend `SosAssignmentStatus`. */
export type SosAssignmentStatus =
  | "ASSIGNED"
  | "EN_ROUTE"
  | "ARRIVED"
  | "ASSISTANCE_ACTIVE"
  | "COMPLETED"
  | "CANCELLED"
  | "REASSIGNED";

/** Mirrors backend `SosCompensationApprovalStatus`. */
export type SosCompensationApprovalStatus =
  | "ESTIMATED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";

/** Mirrors backend `SosCompensationPayoutStatus`. */
export type SosCompensationPayoutStatus =
  | "NOT_APPLICABLE"
  | "PENDING"
  | "PROCESSING"
  | "PAID"
  | "FAILED";

export type SosParty = {
  id: string;
  name: string | null;
  phone: string | null;
};

export type SosDashboardKpis = {
  activeSosIncidents: number;
  criticalIncidents?: number;
  customerOriginated: number;
  pilotOriginated: number;
  unassignedEmergencies: number;
  respondersSearching: number;
  respondersAccepted: number;
  respondersEnRoute?: number;
  incidentsAwaitingArrival: number;
  awaitingResponse?: number;
  requiringAdminIntervention: number;
  completedIncidents: number;
  resolvedToday?: number;
  pendingCompensationApprovals: number;
  averageResponseTimeSeconds?: number | null;
  averageResolutionTimeSeconds?: number | null;
  averageResponseTimeLabel?: string | null;
  averageResolutionTimeLabel?: string | null;
};

export type SosIncidentListItem = {
  id: string;
  incidentNumber: string;
  status: SosLiveStatus;
  incidentType: SosLiveIncidentType;
  severity: SosLiveSeverity;
  triggeredByRole: SosTriggeredByRole;
  rideId: string | null;
  rideNumber?: string | null;
  city?: string | null;
  customer: SosParty | null;
  pilot: SosParty | null;
  triggerTime: string;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastLocationAt: string | null;
  locationStale: boolean;
  respondersContacted: number;
  assignedResponder: {
    pilotId: string;
    name: string;
    status: SosAssignmentStatus;
    acceptedAt?: string | null;
  } | null;
  adminAcknowledged: boolean;
  acknowledgedAt: string | null;
  ageSeconds?: number;
  ageLabel?: string | null;
  responseTimeSeconds?: number | null;
  responseTimeLabel?: string | null;
  needsIntervention?: boolean;
};

export type SosAnalytics = {
  range: { from: string; to: string };
  totalIncidents: number;
  customerOriginated: number;
  pilotOriginated: number;
  bySeverity: Record<string, number>;
  byStatus: Record<string, number>;
  byCity: Array<{ city: string; count: number }>;
  byDay: Array<{ day: string; count: number }>;
  escalationRate: number;
  interventionRate: number;
  noResponderRate: number;
  responderAcceptanceRate: number | null;
  offerStats: {
    accepted: number;
    rejected: number;
    expired: number;
    total: number;
  };
  averageResponseTimeSeconds: number | null;
  averageArrivalTimeSeconds: number | null;
  averageResolutionTimeSeconds: number | null;
  averageResponseTimeLabel: string | null;
  averageArrivalTimeLabel: string | null;
  averageResolutionTimeLabel: string | null;
};

export type SosIncidentEvent = {
  id: string;
  eventType: string;
  actorRole: string | null;
  createdAt: string;
  metadata: unknown;
};

export type SosResponderOffer = {
  id: string;
  incidentId: string;
  pilotId: string;
  distanceMeters: number | string;
  estimatedEtaSeconds: number | null;
  score: number | string;
  offerStatus: SosOfferStatus;
  offeredAt: string;
  expiresAt: string;
  respondedAt: string | null;
  rejectionReason: string | null;
  batchIndex: number;
  pilot?: { id: string; firstName: string | null; lastName: string | null };
};

export type SosNotificationLog = {
  id: string;
  incidentId: string;
  recipientUserId: string | null;
  channel: string;
  notificationType: string;
  deliveryStatus: string;
  providerReference: string | null;
  attemptedAt: string | null;
  deliveredAt: string | null;
  failureReason: string | null;
  createdAt: string;
};

export type SosOperatorAction = {
  id: string;
  incidentId: string;
  adminUserId: string;
  actionType: string;
  notes: string | null;
  metadata: unknown;
  createdAt: string;
};

export type SosLocationPoint = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: string;
  source: string;
};

export type SosCompensation = {
  id: string;
  incidentId: string;
  responderPilotId: string;
  baseReward: number | string;
  additionalReward: number | string;
  totalReward: number | string;
  currency: string;
  approvalStatus: SosCompensationApprovalStatus;
  payoutStatus: SosCompensationPayoutStatus;
  approvedBy: string | null;
  rejectedReason: string | null;
  transactionReference: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  incident?: { incidentNumber: string; status: SosLiveStatus };
  pilot?: { id: string; firstName: string | null; lastName: string | null };
};

  /** Full incident detail from GET /admin/sos/incidents/:id. */
export type SosIncidentDetail = {
  id: string;
  incidentNumber: string;
  status: SosLiveStatus;
  incidentType: SosLiveIncidentType;
  severity: SosLiveSeverity;
  triggeredByRole: SosTriggeredByRole;
  rideId: string | null;
  customerId: string | null;
  pilotId: string | null;
  triggerLatitude: number | null;
  triggerLongitude: number | null;
  triggerAccuracy: number | null;
  triggerLocationAt: string | null;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastLocationAccuracy: number | null;
  lastLocationAt: string | null;
  locationStale: boolean;
  contactsNotifiedAt: string | null;
  adminAlertedAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  resolutionReason: string | null;
  createdAt: string;
  updatedAt: string;
  locationShareUrl: string | null;
  ageSeconds?: number;
  ageLabel?: string | null;
  responseTimeSeconds?: number | null;
  responseTimeLabel?: string | null;
  needsIntervention?: boolean;
  city?: string | null;
  ride?: {
    id: string;
    rideNumber: string;
    pickupAddress: string | null;
    dropAddress: string | null;
    pickupLat: number;
    pickupLng: number;
    dropLat: number;
    dropLng: number;
    status: string;
    city: string | null;
  } | null;
  assignment?: {
    id: string;
    pilotId: string;
    status: string;
    acceptedAt: string | null;
    enRouteAt: string | null;
    arrivedAt: string | null;
  } | null;
  responderLocation?: {
    latitude: number;
    longitude: number;
    updatedAt: string;
    freshnessSeconds: number;
  } | null;
  events?: SosIncidentEvent[];
  customer: SosParty | null;
  pilot: SosParty | null;
  notifications: SosNotificationLog[];
  operatorActions: SosOperatorAction[];
  offers: SosResponderOffer[];
  compensation: SosCompensation | null;
  locationHistory: SosLocationPoint[];
};

/** Backend-authoritative SOS responder operational status. */
export type SosResponderOpsStatus =
  | "AVAILABLE"
  | "RESPONDING"
  | "BUSY"
  | "OFFLINE"
  | "LOCATION_STALE"
  | "INELIGIBLE"
  | "OPTED_OUT"
  | "PAUSED";

export type SosResponder = {
  id: string;
  pilotId: string;
  optedIn: boolean;
  optedInAt: string | null;
  optedOutAt: string | null;
  pausedByPilot?: boolean;
  pausedAt?: string | null;
  pauseReason?: string | null;
  adminDisabled?: boolean;
  adminDisabledAt?: string | null;
  adminDisableReason?: string | null;
  totalResponses: number;
  verifiedCompletions: number;
  reliabilityScore: number | string;
  createdAt: string;
  updatedAt: string;
  opsStatus?: SosResponderOpsStatus;
  assignable?: boolean;
  unavailableReason?: string | null;
  locationFresh?: boolean;
  online?: boolean;
  distanceMeters?: number | null;
  estimatedEtaSeconds?: number | null;
  score?: number | null;
  activeRide?: { id: string; status: string } | null;
  sosResponse?: {
    assignmentId: string;
    incidentId: string;
    incidentNumber: string;
    status: string;
  } | null;
  pilot: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    name?: string | null;
    status: string;
    availability: string;
    avatarUrl?: string | null;
    city?: string | null;
    phoneMasked?: string | null;
    availabilityUpdatedAt?: string | null;
    lastOnlineAt?: string | null;
    verificationStatus?: string | null;
    vehicle?: {
      make?: string | null;
      model?: string | null;
      plateNumber?: string | null;
      color?: string | null;
      status?: string;
    } | null;
    location?: {
      latitude?: number | string | null;
      longitude?: number | string | null;
      accuracyM?: number | string | null;
      updatedAt?: string | null;
      label?: string | null;
    } | null;
  };
};

export type SosResponderMetrics = {
  totalOptedIn: number;
  availableNow: number;
  responding: number;
  busy: number;
  offline: number;
  staleLocation: number;
  ineligible: number;
  paused: number;
  staleLocationThresholdSeconds: number;
  generatedAt: string;
};

export type SosResponderHistory = {
  hasHistory: boolean;
  summary: {
    totalAssignments: number;
    accepted: number;
    rejected: number;
    timedOut: number;
    completed: number;
    cancelled: number;
    acceptanceRate: number | null;
    completionRate: number | null;
    timeoutRate: number | null;
    cancellationRate: number | null;
    averageAcceptanceTimeSeconds: number | null;
    averageArrivalTimeSeconds: number | null;
    averageDistanceMeters: number | null;
  } | null;
  offers: Array<{
    id: string;
    incidentId: string;
    offerStatus: string;
    distanceMeters: number;
    estimatedEtaSeconds: number | null;
    offeredAt: string;
    respondedAt: string | null;
    expiresAt: string;
    rejectionReason: string | null;
  }>;
  assignments: Array<{
    id: string;
    incidentId: string;
    status: string;
    assignedAt: string;
    acceptedAt: string | null;
    enRouteAt: string | null;
    arrivedAt: string | null;
    assistanceCompletedAt: string | null;
    incident: {
      id: string;
      incidentNumber: string;
      status: string;
      severity: string;
      createdAt: string;
      resolvedAt: string | null;
    };
  }>;
};

export type SosEligibleRespondersResult = {
  incidentId: string;
  radiusMeters?: number;
  eligible: SosResponder[];
  unavailableSummary: {
    optedIn: number;
    online: number;
    freshGps: number;
    busy: number;
    outsideRadius: number;
    reason: string | null;
  };
};

/** Mirrors backend `SafetyAssistanceStatus`. */
export type SafetyAssistanceStatus =
  | "REQUESTED"
  | "QUEUED"
  | "ASSIGNED"
  | "CALL_INITIATED"
  | "CONNECTED"
  | "MONITORING"
  | "COMPLETED"
  | "CANCELLED"
  | "FAILED"
  | "ESCALATED";

/** Mirrors backend `SafetyOperatorStatus`. */
export type SafetyOperatorStatus =
  | "OFFLINE"
  | "AVAILABLE"
  | "BUSY"
  | "ON_BREAK"
  | "TRAINING"
  | "SUSPENDED"
  | "INACTIVE";

/** Mirrors backend `SafetyOperatorShift`. */
export type SafetyOperatorShift = "MORNING" | "EVENING" | "NIGHT" | "FLEXIBLE";

/** Mirrors backend `SafetyOperatorEmploymentType`. */
export type SafetyOperatorEmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT";

/** Mirrors backend `SafetyAssistancePriority`. */
export type SafetyAssistancePriority = "CRITICAL" | "HIGH" | "MEDIUM" | "NORMAL";

/** Mirrors backend `SafetyCallStatus`. */
export type SafetyCallStatus =
  | "PENDING"
  | "RINGING"
  | "CONNECTED"
  | "ENDED"
  | "FAILED"
  | "BUSY"
  | "NO_ANSWER";

/** Mirrors backend `SafetyAssistanceClosedReason`. */
export type SafetyAssistanceClosedReason =
  | "RIDE_COMPLETED"
  | "RIDE_CANCELLED"
  | "CUSTOMER_ENDED"
  | "OPERATOR_ENDED"
  | "ADMIN_ENDED"
  | "CALL_FAILED"
  | "NO_OPERATOR"
  | "ESCALATED_TO_SOS"
  | "SYSTEM";

export type SafetyAssistanceNoteType =
  | "INVESTIGATION"
  | "FOLLOW_UP"
  | "OPERATIONAL"
  | "RESOLUTION"
  | "GENERAL";

export type SafetyAssistanceHistoryStats = {
  totalSessions: number;
  completedSessions: number;
  cancelledSessions: number;
  failedSessions: number;
  escalatedSessions: number;
  reassignedSessions: number;
  sessionsToday: number;
  avgResponseSeconds: number | null;
  avgHandleSeconds: number | null;
  from: string;
  to: string;
  previous?: {
    totalSessions: number;
    completedSessions: number;
    cancelledSessions: number;
    failedSessions: number;
    escalatedSessions: number;
    avgResponseSeconds: number | null;
    avgHandleSeconds: number | null;
  };
};

export type SafetyAssistanceHistoryListResult = {
  sessions: SafetyAssistanceSession[];
  total: number;
  limit: number;
  offset: number;
};

export type SafetyAssistanceNote = {
  id: string;
  sessionId: string;
  noteType: SafetyAssistanceNoteType;
  content: string;
  actorId: string | null;
  createdAt: string;
};

export type SafetyAssistanceAssignmentHistory = {
  previousOperatorId: string | null;
  previousOperatorName: string | null;
  newOperatorId: string | null;
  newOperatorName: string | null;
  reason: string | null;
  changedBy: string | null;
  timestamp: string;
  eventType: string;
};

export type SafetyAssistanceInvestigation = {
  session: SafetyAssistanceSession;
  timeline: SafetyAssistanceEvent[];
  notes: SafetyAssistanceNote[];
  assignmentHistory: SafetyAssistanceAssignmentHistory[];
  calls: NonNullable<SafetyAssistanceSession["call"]>[];
  sosIncident: {
    id: string;
    status: string;
    incidentType: string | null;
    createdAt: string;
    resolvedAt: string | null;
    assignedResponderPilotId: string | null;
  } | null;
  isActive: boolean;
};

export type SafetyAssistanceSession = {
  id: string;
  rideId: string;
  customerId: string;
  pilotId: string | null;
  assignedOperatorId: string | null;
  status: SafetyAssistanceStatus;
  priority: SafetyAssistancePriority;
  requestReason: string | null;
  resolutionNotes: string | null;
  requestedAt: string;
  assignedAt: string | null;
  callInitiatedAt: string | null;
  callConnectedAt: string | null;
  callEndedAt: string | null;
  closedAt: string | null;
  closedReason: SafetyAssistanceClosedReason | null;
  waitingSeconds?: number | null;
  slaOverdue?: boolean;
  linkedIncidentId?: string | null;
  city?: string | null;
  responseSeconds?: number | null;
  handleSeconds?: number | null;
  operator?: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    operatorStatus: SafetyOperatorStatus;
    phone?: string;
    city?: string | null;
  } | null;
  call?: {
    id: string;
    provider: string;
    status: SafetyCallStatus;
    providerCallId: string | null;
    startedAt: string | null;
    connectedAt: string | null;
    endedAt: string | null;
    durationSeconds: number | null;
    failureReason: string | null;
    isProductionVoice: boolean;
  } | null;
  ride?: {
    rideNumber: string;
    status: string;
    mode: string;
    pickupAddress: string | null;
    dropAddress: string | null;
    pickupLat: number;
    pickupLng: number;
    dropLat: number;
    dropLng: number;
  };
  customer?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    phone?: string;
    avatarUrl: string | null;
  };
  pilot?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    phone?: string;
    vehicle?: {
      make: string | null;
      model: string | null;
      color: string | null;
      plateNumber: string | null;
    } | null;
  } | null;
};

export type SafetyAssistanceEvent = {
  id: string;
  sessionId: string;
  eventType: string;
  actorId: string | null;
  eventMetadata: unknown;
  createdAt: string;
};

export type SafetyOperator = {
  id: string;
  userId: string;
  operatorCode?: string;
  displayName: string;
  phone: string;
  alternatePhone?: string | null;
  email?: string | null;
  avatarUrl: string | null;
  city?: string | null;
  department?: string | null;
  roleTitle?: string | null;
  team?: string | null;
  shift?: SafetyOperatorShift | null;
  employmentType?: SafetyOperatorEmploymentType | null;
  joiningDate?: string | null;
  operatorStatus: SafetyOperatorStatus;
  isAvailable: boolean;
  maxConcurrentSessions?: number;
  activeSessionCount?: number;
  remainingCapacity?: number;
  activeSessionId: string | null;
  lastActiveAt?: string | null;
  shiftStartsAt?: string | null;
  shiftEndsAt?: string | null;
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  canHandleAssistance?: boolean;
  canHandleSos?: boolean;
  canEscalateIncidents?: boolean;
  isSupervisor?: boolean;
  supervisorId?: string | null;
  sessionsToday?: number | null;
  avgResponseSeconds?: number | null;
  performanceScore?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type SafetyOperatorPerformance = {
  operatorId: string;
  from: string;
  to: string;
  assigned: number;
  accepted: number;
  completed: number;
  escalated: number;
  missed: number;
  completionRate: number | null;
  escalationRate: number | null;
  missedRate: number | null;
  avgResponseSeconds: number | null;
  avgHandleSeconds: number | null;
  seriesByDay: Array<{ date: string; assigned: number; completed: number; escalated: number }>;
};

export type SafetyOperatorAuditEvent = {
  id: string;
  operatorId: string;
  actorId: string | null;
  action: string;
  previousStatus: string | null;
  newStatus: string | null;
  previousState: unknown;
  newState: unknown;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
};

export type SafetyOperatorDetail = SafetyOperator & {
  dateOfBirth?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  supervisor?: { id: string; displayName: string; operatorCode: string | null } | null;
  userStatus?: string;
  lastLoginAt?: string | null;
  performance: SafetyOperatorPerformance;
  recentAudit: SafetyOperatorAuditEvent[];
};

export type SafetyOperatorWorkforceStats = {
  totalOperators: number;
  activeOperators: number;
  availableOperators: number;
  busyOperators: number;
  offlineOperators: number;
  onBreakOperators: number;
  trainingOperators: number;
  suspendedOperators: number;
  inactiveOperators: number;
  activeAssistanceSessions: number;
  completedSessionsToday: number;
  missedAssistanceRequests: number;
  avgResponseSeconds: number | null;
  capacityUtilization: number;
  byCity: Array<{ city: string; count: number }>;
  byShift: Array<{ shift: SafetyOperatorShift; count: number }>;
};

export type SafetyOperatorListResult = {
  operators: SafetyOperator[];
  total: number;
  limit: number;
  offset: number;
};

export type SafetyAssistanceStats = {
  activeSessions: number;
  waitingRequests: number;
  operatorsAvailable: number;
  operatorsBusy: number;
  connectedCalls: number;
  activeMonitoredRides: number;
  escalatedIncidents: number;
  criticalWaiting?: number;
  overdueWaiting?: number;
  avgWaitSeconds?: number | null;
  longestWaitSeconds?: number | null;
  voiceProvider: string;
  voiceProductionReady: boolean;
  voiceEnvironment?: "production" | "sandbox" | "development";
  sla?: {
    warnSeconds: number;
    alertSeconds: number;
    supervisorSeconds: number;
  };
};

export type VoiceProviderHealth = {
  provider: string;
  environment: "production" | "sandbox" | "development";
  operational: boolean;
  productionReady: boolean;
  message: string;
  checkedAt: string;
  lastFailure: string | null;
};

/** Response from GET /admin/safety-assistance/:sessionId/pilot-location */
export type SafetyPilotLocationResult = {
  pilotId: string;
  stale: boolean;
  lastUpdatedAt?: string;
  location: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    heading: number | null;
    speed: number | null;
    timestamp: string;
  } | null;
};

/** Live ops snapshot for a city-scoped zone selection (city-wide or single zone). */
export type LivePilotPin = {
  id: string;
  name: string;
  availability: "online" | "busy" | "offline";
  latitude: number | null;
  longitude: number | null;
  heading?: number | null;
  speedMps?: number | null;
  accuracyM?: number | null;
  recordedAt: string | null;
  stale: boolean;
  vehicleCategory?: string | null;
  plateNumber?: string | null;
  activeRideId?: string | null;
  /** Resolved from last GPS — never assumed from Admin city filter. */
  cityId?: string | null;
  city?: string | null;
};

export type LiveZoneActivity = {
  /** Backend ServiceZone UUID or demo ZoneId. */
  zoneId: ZoneId | string;
  code?: string;
  name?: string;
  city?: string;
  activeRides: number;
  openSos: number;
  searching: number;
  inProgress?: number;
};

export type LiveOperationsSnapshot = {
  zoneId: ZoneId | "all" | string;
  activeRides: Ride[];
  openSos: SosIncident[];
  pilots?: LivePilotPin[];
  generatedAt?: string;
  isLive?: boolean;
  /** Selected ops city at fetch time. */
  opsCityId?: string;
  counts: {
    activeRides: number;
    searching: number;
    inProgress: number;
    openSos: number;
    criticalSos: number;
    onlinePilots?: number;
    busyPilots?: number;
    stalePilotLocations?: number;
  };
  /** Per-zone rollup used by the zone strip on Live Operations. */
  byZone: LiveZoneActivity[];
};

export type TicketPriority = "p1" | "p2" | "p3" | "p4";
export type TicketStatus =
  | "open"
  | "investigating"
  | "pending"
  | "awaiting_info"
  | "escalated"
  | "resolved";
export type TicketCategory =
  | "rider_experience"
  | "pilot_ops"
  | "payments"
  | "safety"
  | "app_bug"
  | "other";
export type TicketChannel = "in_app" | "phone" | "chatbot" | "web" | "email";

export type SupportTicket = {
  id: string;
  subject: string;
  description: string;
  category: TicketCategory;
  requesterName: string;
  requesterId: string;
  requesterType: "customer" | "pilot";
  requesterTier: string;
  rideId: string | null;
  channel: TicketChannel;
  status: TicketStatus;
  priority: TicketPriority;
  agentName: string | null;
  /** Minutes remaining on SLA; null when resolved / not tracked. */
  slaMinutesLeft: number | null;
  city: string;
  createdAt: string;
  updatedAt: string;
};

export type CmsBanner = {
  id: string;
  title: string;
  placement: "home_hero" | "promotions" | "pilot_home";
  status: "draft" | "scheduled" | "live" | "expired";
  startsAt: string;
  endsAt: string | null;
  imageUrl: string | null;
};

export type PromoCode = {
  id: string;
  code: string;
  discountType: "percent" | "flat";
  discountValue: number;
  status: "active" | "paused" | "expired";
  usageCount: number;
  maxUsage: number | null;
  endsAt: string | null;
};

export type AdminRoleName =
  | "super_admin"
  | "ops_manager"
  | "support"
  | "finance"
  | "safety_operator"
  | "city_manager"
  | "viewer";

export type AdminAccountStatus =
  | "active"
  | "invited"
  | "pending_acceptance"
  | "suspended"
  | "deactivated";

export type AdminUser = {
  id: string;
  userId?: string;
  name: string;
  email: string;
  role: AdminRoleName;
  roles?: string[];
  permissions?: string[];
  allowedCityIds?: string[];
  status: AdminAccountStatus;
  invitationStatus?: {
    invitationId: string;
    expiresAt: string;
    lastSentAt: string | null;
    sendCount: number;
  } | null;
  lastActiveAt: string | null;
  createdAt?: string;
};

export type AdminUserDetail = AdminUser & {
  roleDescription?: string | null;
  recentActivity?: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
    outcome?: string | null;
  }>;
};

export type AuditLog = {
  id: string;
  actorName: string;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entity: string;
  entityId: string;
  module?: string;
  outcome?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

export type DashboardKpis = {
  ridesToday: number;
  activeRides: number;
  searchingRides?: number;
  scheduledRides?: number;
  completedRides: number;
  cancelledRides: number;
  completedRidesToday?: number;
  cancelledRidesToday?: number;
  onlinePilots: number;
  offlinePilots?: number;
  busyPilots?: number;
  totalPilots?: number;
  approvedPilots?: number;
  totalCustomers?: number;
  activeCustomers?: number;
  registeredCustomers: number;
  grossBookingValueInr: number;
  flytCommission?: number;
  pilotEarnings?: number;
  pendingPayments?: number;
  pilotPayoutsPendingInr: number;
  openSos: number;
  pendingPilotVerifications: number;
};

export type DashboardCharts = {
  rideVolume: Array<{ day: string; total: number; completed: number; cancelled: number }>;
  demandByHour: Array<{ hour: number; rides: number }>;
  revenueTrends: Array<{ day: string; gross: number; commission: number }>;
  registrations: Array<{ day: string; customers: number; pilots: number }>;
  modeDistribution: Array<{ mode: string; count: number }>;
};

export type RideTimelineEvent = {
  id: string;
  label: string;
  at: string;
  detail?: string;
};

export type AdminNotificationCategory =
  | "safety"
  | "ops"
  | "verification"
  | "finance"
  | "system";

/** Automatic location / trip events that fan out push + in-app copy. */
export type LocationAlertTrigger = "ride_completed" | "route_changed" | "long_stop";

export type AdminNotification = {
  id: string;
  title: string;
  body: string;
  category: AdminNotificationCategory;
  href: string;
  createdAt: string;
  read: boolean;
  /** Present when the inbox row was produced by an auto location alert. */
  trigger?: LocationAlertTrigger;
  rideId?: string;
};

export type OutboundNotificationAudience = "customer" | "pilot";

/** Queued push / in-app message that would be delivered to an end user. */
export type OutboundNotification = {
  id: string;
  trigger: LocationAlertTrigger | "manual";
  audience: OutboundNotificationAudience | "all";
  title: string;
  body: string;
  rideId?: string;
  createdAt: string;
};

export type DataMode = "demo" | "cached" | "live";

/** Hyderabad operational zones (Service Areas + analytics). */
export type ZoneId =
  | "hitec-city"
  | "madhapur"
  | "gachibowli"
  | "financial-district"
  | "kondapur"
  | "jubilee-hills"
  | "banjara-hills"
  | "ameerpet"
  | "begumpet"
  | "secunderabad"
  | "necklace-road"
  | "kukatpally"
  | "charminar"
  | "mindspace"
  | "inorbit-mall"
  | "durgam-cheruvu"
  | "uppal"
  | "lb-nagar"
  | "rgia";

export type ZoneServiceStatus = "active" | "paused" | "planned";

export type DemandLevel = "low" | "moderate" | "high";

export type CustomerOnboardingStatus =
  | "registered"
  | "pending"
  | "incomplete"
  | "completed";

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export type ReportingDateRange = {
  preset: DateRangePreset;
  /** Inclusive start (ISO date YYYY-MM-DD). */
  from: string;
  /** Inclusive end (ISO date YYYY-MM-DD). */
  to: string;
};

export type OperationalZone = {
  id: ZoneId;
  name: string;
  city: string;
  state: string;
  status: ZoneServiceStatus;
  shortLabel: string;
};

export type ZoneCustomerOnboarding = {
  totalRegistered: number;
  onboardedInPeriod: number;
  pending: number;
  incomplete: number;
  /** completed / totalRegistered × 100; null when total is 0. */
  completionRatePct: number | null;
};

export type ZonePilotOnboarding = {
  totalRegistered: number;
  onboardedInPeriod: number;
  pendingVerification: number;
  approvedReady: number;
  currentlyOnline: number;
  onActiveTrip: number;
  /** approvedReady / totalRegistered × 100; null when total is 0. */
  completionRatePct: number | null;
};

export type ZoneRideStats = {
  totalRides: number;
  completed: number;
  active: number;
  cancelled: number;
  /** acceptedOffers / totalOffers × 100; null when unavailable. */
  acceptanceRatePct: number | null;
  /** Minutes; null when timestamps unreliable. */
  avgPickupMinutes: number | null;
  grossBookingValueInr: number;
  /** cancelled / (completed + cancelled) × 100; null when no final outcomes. */
  cancellationRatePct: number | null;
  /** completed / (completed + cancelled) × 100; null when no final outcomes. */
  completionRatePct: number | null;
  avgTripDistanceKm: number | null;
  avgTripDurationMinutes: number | null;
};

export type ZoneDemandSupply = {
  demandLevel: DemandLevel;
  availableEligiblePilots: number;
  activeRideRequests: number;
  /** Ratio demand requests / available pilots; higher = tighter supply. */
  demandSupplyRatio: number | null;
  peakRideHours: string[];
  mostRequestedVehicleCategory: VehicleCategory | null;
};

export type HourlyRidePoint = {
  hour: string;
  rides: number;
};

export type DailyOnboardingPoint = {
  date: string;
  customers: number;
  pilots: number;
};

export type VehicleCategoryShare = {
  category: VehicleCategory;
  rides: number;
  sharePct: number;
};

export type ZoneActivityEvent = {
  id: string;
  zoneId: ZoneId | string;
  at: string;
  title: string;
  category: "onboarding" | "ops" | "rides" | "verification";
  tone: "info" | "success" | "warning" | "danger";
};

export type ZoneAnalytics = {
  zoneId: ZoneId | "all" | string;
  zoneName: string;
  status: ZoneServiceStatus;
  isDemo: boolean;
  period: ReportingDateRange;
  customers: ZoneCustomerOnboarding;
  pilots: ZonePilotOnboarding;
  rides: ZoneRideStats;
  demandSupply: ZoneDemandSupply;
  activity: HourlyRidePoint[];
  onboardingTrend: DailyOnboardingPoint[];
  vehicleDistribution: VehicleCategoryShare[];
  recentEvents: ZoneActivityEvent[];
};

export type ZoneComparisonRow = {
  zoneId: ZoneId | string;
  zoneName: string;
  customersRegistered: number;
  customersOnboardedInPeriod: number;
  customersPending: number;
  pilotsRegistered: number;
  pilotsOnboardedInPeriod: number;
  pilotsPendingVerification: number;
  pilotsApproved: number;
  demandLevel: DemandLevel;
};

export type ZoneReportRow = {
  id: ZoneId | string;
  zone: string;
  registeredCustomers: number;
  customersOnboardedInPeriod: number;
  registeredPilots: number;
  pilotsOnboardedInPeriod: number;
  pilotsPendingVerification: number;
  onlinePilots: number;
  totalRides: number;
  completedRides: number;
  cancelledRides: number;
  grossBookingValueInr: number;
  demandLevel: DemandLevel;
};

export type ZoneAnalyticsBundle = {
  mode: DataMode;
  isDemo: boolean;
  selection: ZoneId | "all" | string;
  period: ReportingDateRange;
  analytics: ZoneAnalytics;
  comparison: ZoneComparisonRow[];
  report: ZoneReportRow[];
  zones: OperationalZone[];
};
