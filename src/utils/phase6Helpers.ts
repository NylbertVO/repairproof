import type { RepairJob } from '../types';

export type ReportDateRange = '7d' | '30d' | 'all';

export interface WarrantyPreset {
  id: string;
  label: string;
  durationDays: number;
  coveredComponents: string;
  exclusions: string;
}

/**
 * Laptop & Smartphone repair warranty presets (strict vertical scope).
 */
export const WARRANTY_PRESETS: WarrantyPreset[] = [
  {
    id: 'phone-screen-90',
    label: 'Phone Screen (90d)',
    durationDays: 90,
    coveredComponents: 'Replaced OLED / LCD display assembly, touch digitizer response, and perimeter seal.',
    exclusions: 'Cracked glass, pressure spots, frame bend, or liquid ingress after handover.',
  },
  {
    id: 'battery-180',
    label: 'Battery (180d)',
    durationDays: 180,
    coveredComponents: 'Installed lithium-ion battery pack against swelling or premature capacity drop (<80%).',
    exclusions: 'Physical puncture, liquid exposure, or non-certified high-voltage chargers.',
  },
  {
    id: 'motherboard-30',
    label: 'Motherboard / Logic Board (30d)',
    durationDays: 30,
    coveredComponents: 'Specific repaired power rail, IC, or micro-soldered joint listed on this job sheet.',
    exclusions: 'Unrelated board faults, surges, or progressive corrosion from prior liquid spills.',
  },
  {
    id: 'laptop-hinge-ssd-90',
    label: 'Laptop Hinge / SSD (90d)',
    durationDays: 90,
    coveredComponents: 'Reinforced hinge mount, bezel alignment, or newly fitted NVMe SSD module.',
    exclusions: 'Impact drops, forceful lid twisting, or accidental data deletion.',
  },
  {
    id: 'charging-port-90',
    label: 'Charging Port (90d)',
    durationDays: 90,
    coveredComponents: 'USB-C / Lightning charging daughterboard and fast-charge negotiation contacts.',
    exclusions: 'Broken internal connector tongue from forced cable insertion or moisture.',
  },
];

/**
 * Calculate expiry YYYY-MM-DD from start YYYY-MM-DD and durationDays.
 */
export function computeWarrantyExpiryDate(startDateIso: string, durationDays: number): string {
  const safeDays = Math.max(0, Math.floor(Number(durationDays) || 0));
  const parsed = new Date(startDateIso.length === 10 ? `${startDateIso}T00:00:00.000Z` : startDateIso);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Date.now() + safeDays * 86_400_000).toISOString().slice(0, 10);
  }
  parsed.setUTCDate(parsed.getUTCDate() + safeDays);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Derive active vs expired warranty status against a reference date.
 */
export function deriveWarrantyState(
  expiryDateIso: string,
  durationDays: number,
  nowIso: string = new Date().toISOString()
): 'active' | 'expired' {
  if (durationDays <= 0) return 'expired';
  const expiryDay = expiryDateIso.slice(0, 10);
  const nowDay = nowIso.slice(0, 10);
  return expiryDay >= nowDay ? 'active' : 'expired';
}

/**
 * Validate and build a safe Google Maps Directions URL.
 * Rejects non-http(s) URLs to prevent javascript: or data: injection.
 */
export function buildDirectionsUrl(location: {
  googleMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  city?: string | null;
  pincode?: string | null;
}): string | null {
  const explicit = (location.googleMapsUrl ?? '').trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit;
  }
  if (
    typeof location.latitude === 'number' &&
    Number.isFinite(location.latitude) &&
    typeof location.longitude === 'number' &&
    Number.isFinite(location.longitude)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`;
  }
  const query = [location.address, location.city, location.pincode]
    .filter((s): s is string => Boolean(s && s.trim()))
    .join(', ');
  if (query.length > 0) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }
  return null;
}

/**
 * Build a lightweight OpenStreetMap embed URL around saved coordinates.
 */
export function buildOsmEmbedUrl(
  latitude?: number | null,
  longitude?: number | null,
  delta = 0.008
): string | null {
  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }
  const left = (longitude - delta).toFixed(5);
  const bottom = (latitude - delta).toFixed(5);
  const right = (longitude + delta).toFixed(5);
  const top = (latitude + delta).toFixed(5);
  const lat = latitude.toFixed(5);
  const lon = longitude.toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${lat}%2C${lon}`;
}

/**
 * Filter jobs by report date range ('7d', '30d', 'all').
 */
export function filterJobsByDateRange(
  jobs: RepairJob[],
  range: ReportDateRange,
  nowIso: string = new Date().toISOString()
): RepairJob[] {
  if (range === 'all') return jobs;
  const days = range === '7d' ? 7 : 30;
  const cutoffMs = new Date(nowIso).getTime() - days * 86_400_000;
  return jobs.filter((job) => {
    const t = new Date(job.createdAt).getTime();
    return Number.isFinite(t) && t >= cutoffMs;
  });
}

/**
 * Compute average turnaround time in hours across completed jobs.
 */
export function computeAverageTurnaroundHours(jobs: RepairJob[]): number {
  const finished = jobs.filter((j) => Boolean(j.completedAt));
  if (finished.length === 0) return 0;
  let validCount = 0;
  let sumHours = 0;
  for (const job of finished) {
    const start = new Date(job.createdAt).getTime();
    const end = new Date(job.completedAt as string).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    sumHours += (end - start) / 3_600_000;
    validCount += 1;
  }
  if (validCount === 0) return 0;
  return Math.round((sumHours / validCount) * 10) / 10;
}

/**
 * Format turnaround hours cleanly as e.g. "18.5 hrs" or "3.0 days (72 hrs)".
 */
export function formatTurnaroundDisplay(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0 hrs';
  if (hours < 48) return `${hours.toFixed(hours % 1 === 0 ? 0 : 1)} hrs`;
  const days = Math.round((hours / 24) * 10) / 10;
  return `${days} days`;
}

/**
 * Compute Smartphone vs Laptop repair category breakdown for Reports charts.
 */
export function computeDeviceCategoryBreakdown(
  jobs: RepairJob[]
): Array<{ category: 'Smartphone' | 'Laptop'; count: number; value: number }> {
  const phoneJobs = jobs.filter((j) => j.deviceType === 'Smartphone');
  const laptopJobs = jobs.filter((j) => j.deviceType === 'Laptop');
  const sumVal = (list: RepairJob[]) =>
    list.reduce(
      (acc, j) => acc + (j.status === 'Cancelled' ? 0 : j.finalCost || j.estimatedCost || 0),
      0
    );
  return [
    { category: 'Smartphone', count: phoneJobs.length, value: sumVal(phoneJobs) },
    { category: 'Laptop', count: laptopJobs.length, value: sumVal(laptopJobs) },
  ];
}
