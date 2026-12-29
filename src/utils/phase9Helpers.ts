import type {
  ShopRatingSummary,
  ShopReview,
  SparePart,
  SparePartCategory,
} from '../types';

export const SPARE_PART_CATEGORIES: SparePartCategory[] = [
  'Screen',
  'Battery',
  'Charging Port',
  'SSD/RAM',
  'Motherboard',
  'Body/Hinge',
  'Accessory',
  'Other',
];

export function isLowStock(part: Pick<SparePart, 'stockQty' | 'lowStockThreshold'>): boolean {
  return part.stockQty <= part.lowStockThreshold;
}

export function isOutOfStock(part: Pick<SparePart, 'stockQty'>): boolean {
  return part.stockQty <= 0;
}

export function countLowStockParts(parts: Pick<SparePart, 'stockQty' | 'lowStockThreshold'>[]): number {
  return parts.filter(isLowStock).length;
}

export interface SparePartFilterOptions {
  query?: string;
  category?: SparePartCategory | 'All';
  lowStockOnly?: boolean;
}

export function filterSpareParts(parts: SparePart[], options: SparePartFilterOptions): SparePart[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const category = options.category ?? 'All';
  const lowStockOnly = Boolean(options.lowStockOnly);

  return parts.filter((part) => {
    if (lowStockOnly && !isLowStock(part)) return false;
    if (category !== 'All' && part.category !== category) return false;
    if (!q) return true;

    const haystacks = [
      part.name,
      part.sku ?? '',
      part.category,
      ...part.compatibleBrands,
    ];
    return haystacks.some((value) => value.toLowerCase().includes(q));
  });
}

export interface SparePartDraftInput {
  name: string;
  sku?: string;
  category: SparePartCategory;
  compatibleBrands: string[];
  stockQty: number;
  lowStockThreshold: number;
  unitCost: number;
  sellingPrice: number;
}

export function validateSparePartInput(input: SparePartDraftInput): string | null {
  const name = input.name.trim();
  if (name.length < 2) {
    return 'Part name must be at least 2 characters.';
  }
  if (!SPARE_PART_CATEGORIES.includes(input.category)) {
    return 'Please select a valid spare part category.';
  }
  if (!Number.isInteger(input.stockQty) || input.stockQty < 0) {
    return 'Stock quantity must be a whole number of 0 or higher.';
  }
  if (!Number.isInteger(input.lowStockThreshold) || input.lowStockThreshold < 0) {
    return 'Low stock threshold must be a whole number of 0 or higher.';
  }
  if (!Number.isFinite(input.unitCost) || input.unitCost < 0) {
    return 'Unit cost cannot be negative.';
  }
  if (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0) {
    return 'Selling price cannot be negative.';
  }
  return null;
}

export function parseCompatibleBrands(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function computeShopRatingSummary(
  reviews: Pick<ShopReview, 'rating'>[],
  seedFallback?: ShopRatingSummary
): ShopRatingSummary {
  const validRatings = reviews
    .map((r) => Number(r.rating))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);

  const baseCount = seedFallback?.reviewCount ?? 0;
  const baseSum = (seedFallback?.avgRating ?? 0) * baseCount;

  const totalCount = baseCount + validRatings.length;
  if (totalCount === 0) {
    return { avgRating: 0, reviewCount: 0 };
  }

  const totalSum = baseSum + validRatings.reduce((acc, n) => acc + n, 0);
  return {
    avgRating: Math.round((totalSum / totalCount) * 10) / 10,
    reviewCount: totalCount,
  };
}

export function formatRatingBadge(avgRating?: number, reviewCount?: number): string {
  const count = Number(reviewCount ?? 0);
  const avg = Number(avgRating ?? 0);
  if (!count || count <= 0 || !avg) {
    return 'New';
  }
  return `${avg.toFixed(1)} ★ (${count} ${count === 1 ? 'review' : 'reviews'})`;
}

export function isWarrantyActiveForClaim(
  warranty: { durationDays: number; endDate: string; status?: string },
  now: Date = new Date()
): boolean {
  if (!warranty || warranty.durationDays <= 0 || !warranty.endDate) return false;
  if (warranty.status === 'pending-delivery' || warranty.status === 'expired') return false;
  const expiry = new Date(warranty.endDate);
  if (Number.isNaN(expiry.getTime())) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const expiryEnd = new Date(expiry.getFullYear(), expiry.getMonth(), expiry.getDate(), 23, 59, 59, 999).getTime();
  return expiryEnd >= todayStart;
}

export function buildWarrantyClaimNote(parentRepairId: string, reason?: string): string {
  const cleanedReason = (reason ?? '').trim();
  const base = `Warranty Claim linked to ${parentRepairId}`;
  return cleanedReason ? `${base} — ${cleanedReason}` : base;
}

export function sanitizeScannedCode(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 64);
}
