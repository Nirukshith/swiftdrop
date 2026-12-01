export type DeliveryStatus =
  | 'CREATED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  // Legacy aliases for backwards compatibility
  | 'ASSIGNED'
  | 'FAILED_DELIVERY';

export type FailureReasonCode =
  | 'RECIPIENT_UNAVAILABLE'
  | 'INCORRECT_ADDRESS'
  | 'CUSTOMER_REJECTED'
  | 'ACCESS_RESTRICTED'
  | 'OTHER';

export const FAILURE_REASON_CODES = [
  'RECIPIENT_UNAVAILABLE',
  'INCORRECT_ADDRESS',
  'CUSTOMER_REJECTED',
  'ACCESS_RESTRICTED',
  'OTHER',
] as const satisfies readonly FailureReasonCode[];

export interface FailedDeliveryRequest {
  reasonCode: FailureReasonCode;
  note?: string;
}

export function isValidFailedDeliveryRequest(request: FailedDeliveryRequest): boolean {
  return request.reasonCode !== 'OTHER' || Boolean(request.note?.trim());
}

export interface CourierProfile {
  userId: string;
  /** Stable human-readable courier identifier; userId remains the internal UUID. */
  courierId?: string;
  name: string;
  phone: string | null;
  zone: string | null;
  availability: boolean;
  vehicle: string | null;
}

const GOOGLE_MAPS_HOSTS = new Set(['google.com', 'www.google.com', 'maps.google.com']);
const DESTINATION_QUERY_KEYS = ['query', 'destination', 'q', 'daddr'];

/** Return a safe, actionable Google Maps destination URL or null. */
export function normalizeGoogleMapsUrl(value?: string | null): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    const isGoogleMapsPath = host !== 'maps.google.com' && url.pathname.toLowerCase().startsWith('/maps/');
    if (url.protocol !== 'https:' || !GOOGLE_MAPS_HOSTS.has(host) || (host !== 'maps.google.com' && !isGoogleMapsPath)) {
      return null;
    }

    return DESTINATION_QUERY_KEYS.some((key) => Boolean(url.searchParams.get(key)?.trim())) ? url.href : null;
  } catch {
    return null;
  }
}

export interface CourierDeliveryCard {
  parcelId: string;
  trackingNumber: string;
  status: string;
  recipientName: string;
  recipientPhone: string | null;
  pickupAddress?: string;
  dropoffAddress: string;
  googleMapsUrl?: string | null;
  weightKg: number;
  attemptCount: number;
  sequenceOrder: number;
  completedAt?: string | null;
  /** When the parcel was assigned to this courier. */
  assignedAt?: string | null;
  /** True when the parcel is still open more than 2 days after assignment. */
  overdue?: boolean;
}

export interface CourierDailySummary {
  date: string;
  totalDeliveries: number;
  pendingCount: number;
  completedCount: number;
  deliveries: CourierDeliveryCard[];
}

export interface CourierDeliveriesResponse {
  date: string;
  totalDeliveries: number;
  pendingCount: number;
  completedCount: number;
  deliveries: CourierDeliveryCard[];
}

export interface DeliveryProofInfo {
  proofId: string;
  proofType?: string;
  proofUrl: string;
  recipientName: string;
  uploadedAt: string;
}

export interface CourierDeliveryDetail {
  parcelId: string;
  trackingNumber: string;
  status: string;
  recipientName: string;
  recipientPhone: string;
  senderName?: string;
  senderPhone?: string;
  pickupAddress: string;
  dropoffAddress: string;
  googleMapsUrl?: string | null;
  specialInstructions?: string | null;
  weightKg: number;
  attemptCount: number;
  allowedNextStatuses: string[];
  proofRequired?: boolean;
  proof?: DeliveryProofInfo | null;
  failureReason?: string | null;
}

export interface CourierStatusUpdateRequest {
  status: string;
  reason?: string;
  recipientName?: string;
  idempotencyKey?: string;
}

export interface CourierStatusUpdateResponse {
  parcelId: string;
  trackingNumber: string;
  previousStatus: string;
  currentStatus: string;
  updatedAt: string;
  allowedNextStatuses: string[];
}

export interface ProofUploadPayload {
  file: File;
  recipientName?: string;
  notes?: string;
  deliveryNotes?: string;
  idempotencyKey?: string;
}

export interface ProofUploadResponse {
  proofId: string;
  parcelId: string;
  proofUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
}

export interface CourierAddress {
  line1: string;
  line2?: string | null;
  city: string;
  district: string;
  postalCode?: string | null;
}

export interface DeliveryProof {
  id: string;
  parcelId: string;
  courierId: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  recipientName: string;
  deliveryNotes?: string | null;
  uploadedAt: string;
  proofUrl?: string;
}

export interface CourierDelivery {
  parcelId: string;
  trackingNumber: string;
  courierId?: string;
  status: DeliveryStatus;
  recipientName: string;
  recipientPhone: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  recipientAddress?: CourierAddress;
  senderName?: string;
  senderPhone?: string;
  senderAddress?: CourierAddress;
  specialInstructions?: string | null;
  weightKg: number;
  sizeCategory?: 'SMALL' | 'MEDIUM' | 'LARGE';
  timeSlot?: string | null;
  allowedNextStatuses?: string[];
  proofRequired?: boolean;
  proof?: DeliveryProofInfo | DeliveryProof | null;
  failureReason?: string | null;
  googleMapsUrl?: string | null;
  attemptCount?: number;
  sequenceOrder?: number;
  updatedAt?: string;
  createdAt?: string;
  assignedAt?: string | null;
  overdue?: boolean;
}

export interface StatusUpdateRequest {
  status: DeliveryStatus;
  idempotencyKey?: string;
  reason?: string;
  recipientName?: string;
}

export interface CourierStats {
  total: number;
  created: number;
  assigned: number; // alias for created
  pickedUp: number;
  inTransit: number;
  outForDelivery: number;
  delivered: number;
  failed: number;
}
