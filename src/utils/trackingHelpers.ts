import type { EstimateItem, EstimateVersion, TrackingTokenRecord } from '../types';

export interface EstimatePreset {
  id: string;
  label: string;
  description: string;
  type: EstimateItem['type'];
  defaultUnitPrice: number;
}

/**
 * Smartphone & Laptop repair estimate presets (strict vertical scope).
 */
export const ESTIMATE_PRESETS: EstimatePreset[] = [
  {
    id: 'screen-oled',
    label: 'Screen / OLED',
    description: 'OLED / LCD Display Assembly Replacement',
    type: 'part',
    defaultUnitPrice: 12500,
  },
  {
    id: 'battery',
    label: 'Battery',
    description: 'OEM-Grade Lithium-Ion Battery Pack',
    type: 'part',
    defaultUnitPrice: 3800,
  },
  {
    id: 'charging-port',
    label: 'Charging Port',
    description: 'USB-C / Lightning Charging Flex Module',
    type: 'part',
    defaultUnitPrice: 2200,
  },
  {
    id: 'logic-board',
    label: 'Logic Board Repair',
    description: 'Micro-Soldering & Logic Board IC Repair',
    type: 'labor',
    defaultUnitPrice: 5500,
  },
  {
    id: 'thermal-paste',
    label: 'Thermal Paste & Cleaning',
    description: 'Deep Fan Cleaning & High-Conductivity Thermal Paste',
    type: 'labor',
    defaultUnitPrice: 1500,
  },
  {
    id: 'hinges-body',
    label: 'Hinges / Body',
    description: 'Laptop Hinge Reinforcement / Chassis Alignment',
    type: 'part',
    defaultUnitPrice: 3200,
  },
  {
    id: 'diagnostic-fee',
    label: 'Diagnostic Fee',
    description: 'Bench Diagnostic & Power-Rail Inspection',
    type: 'diagnostic',
    defaultUnitPrice: 600,
  },
];

export type TrackingTokenStatus = 'active' | 'expired' | 'revoked';

/**
 * Encode raw bytes to URL-safe unpadded Base64 (RFC 4648 §5).
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Generate a cryptographically secure, unguessable URL-safe tracking token
 * with at least 32 bytes (256 bits) of entropy.
 */
export function generateRawTrackingToken(byteLength = 32): string {
  const safeLength = Math.max(32, Math.floor(byteLength));
  const bytes = new Uint8Array(safeLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Compute the total amount (in INR) for a versioned estimate's line items.
 */
export function computeEstimateVersionTotal(lineItems: EstimateItem[]): number {
  return lineItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
    0
  );
}

/**
 * Compute the next strictly increasing estimate version number (1-indexed).
 */
export function getNextEstimateVersion(
  versions: Array<Pick<EstimateVersion, 'estimateVersion'>>
): number {
  let maxVersion = 0;
  for (const v of versions) {
    if (Number.isFinite(v.estimateVersion) && v.estimateVersion > maxVersion) {
      maxVersion = v.estimateVersion;
    }
  }
  return maxVersion + 1;
}

/**
 * Determine the status of a tracking token record relative to a given timestamp.
 */
export function getTokenStatus(
  token: Pick<TrackingTokenRecord, 'expiresAt' | 'revokedAt'>,
  nowIso: string = new Date().toISOString()
): TrackingTokenStatus {
  if (token.revokedAt) return 'revoked';
  const nowMs = new Date(nowIso).getTime();
  const expiresMs = new Date(token.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) return 'expired';
  return 'active';
}

export function isTokenActive(
  token: Pick<TrackingTokenRecord, 'expiresAt' | 'revokedAt'>,
  nowIso: string = new Date().toISOString()
): boolean {
  return getTokenStatus(token, nowIso) === 'active';
}

/**
 * Normalize an Indian phone number to wa.me-compatible digits (country code 91).
 */
export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/**
 * Build a WhatsApp share deep link containing the Repair ID and tracking portal URL.
 */
export function buildWhatsAppShareUrl(
  phone: string,
  repairId: string,
  trackingUrl: string,
  businessName: string
): string {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const message = `Hi! Here is your live repair tracking link for ${repairId} at ${businessName}:\n${trackingUrl}\n\nYou can view progress updates, bench evidence photos, and approve your estimate directly.`;
  const encodedText = encodeURIComponent(message);
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}
