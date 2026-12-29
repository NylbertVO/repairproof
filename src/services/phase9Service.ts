import { SEED_REVIEWS, SEED_SHOP_RATING_DEFAULTS, SEED_SPARE_PARTS } from '../data/phase9Seed';
import { supabase } from '../lib/supabase';
import type {
  JobPartUsed,
  PublicRepairShop,
  ShopRatingSummary,
  ShopReview,
  SparePart,
  SparePartCategory,
} from '../types';
import {
  computeShopRatingSummary,
  isLowStock,
  SPARE_PART_CATEGORIES,
  validateSparePartInput,
} from '../utils/phase9Helpers';

const LOCAL_PARTS_KEY = 'repairproof_phase9_spare_parts_v1';
const LOCAL_JOB_PARTS_KEY = 'repairproof_phase9_job_parts_used_v1';
const LOCAL_REVIEWS_KEY = 'repairproof_phase9_reviews_v1';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42883' ||
    code === '42P01' ||
    code === '42703' ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function normalizeCategory(raw: unknown): SparePartCategory {
  const value = String(raw ?? 'Other');
  return SPARE_PART_CATEGORIES.includes(value as SparePartCategory)
    ? (value as SparePartCategory)
    : 'Other';
}

function readLocalParts(businessId: string | null): SparePart[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PARTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as SparePart[];
    }
  } catch {
    // ignore storage errors
  }
  return SEED_SPARE_PARTS.map((p) => ({
    ...p,
    businessId: businessId ?? p.businessId,
  }));
}

function writeLocalParts(parts: SparePart[]) {
  try {
    window.localStorage.setItem(LOCAL_PARTS_KEY, JSON.stringify(parts));
  } catch {
    // ignore storage errors
  }
}

function readLocalJobParts(): JobPartUsed[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_JOB_PARTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as JobPartUsed[];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function writeLocalJobParts(rows: JobPartUsed[]) {
  try {
    window.localStorage.setItem(LOCAL_JOB_PARTS_KEY, JSON.stringify(rows));
  } catch {
    // ignore storage errors
  }
}

export function readLocalReviews(): Record<string, ShopReview> {
  try {
    const raw = window.localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, ShopReview>;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeLocalReviews(map: Record<string, ShopReview>) {
  try {
    window.localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function mapSparePartRow(row: Record<string, unknown>): SparePart {
  return {
    id: String(row.id ?? ''),
    businessId: String(row.business_id ?? ''),
    sku: typeof row.sku === 'string' && row.sku.trim() ? row.sku : null,
    name: String(row.name ?? ''),
    category: normalizeCategory(row.category),
    compatibleBrands: Array.isArray(row.compatible_brands)
      ? row.compatible_brands.map(String)
      : [],
    stockQty: Math.max(0, Number(row.stock_qty ?? 0)),
    lowStockThreshold: Math.max(0, Number(row.low_stock_threshold ?? 3)),
    unitCost: Math.max(0, Number(row.unit_cost ?? 0)),
    sellingPrice: Math.max(0, Number(row.selling_price ?? 0)),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function getPreviewShopRating(shopId: string): ShopRatingSummary {
  const localMap = readLocalReviews();
  const matchingLocal = Object.values(localMap).filter((r) => r.businessId === shopId);
  const matchingSeed = SEED_REVIEWS.filter((r) => r.businessId === shopId);
  const defaultSummary = SEED_SHOP_RATING_DEFAULTS[shopId];
  return computeShopRatingSummary([...matchingSeed, ...matchingLocal], defaultSummary);
}

export function enrichShopsWithPreviewRatings(shops: PublicRepairShop[]): PublicRepairShop[] {
  return shops.map((shop) => {
    const summary = getPreviewShopRating(shop.id);
    return {
      ...shop,
      avgRating: summary.avgRating,
      reviewCount: summary.reviewCount,
    };
  });
}

export async function listSpareParts(businessId: string | null): Promise<{
  parts: SparePart[];
  isFallback: boolean;
}> {
  if (!supabase || !businessId) {
    return { parts: readLocalParts(businessId), isFallback: true };
  }

  const { data, error } = await supabase
    .from('spare_parts')
    .select('*')
    .eq('business_id', businessId)
    .order('name', { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { parts: readLocalParts(businessId), isFallback: true };
    }
    throw new Error(error.message);
  }

  return {
    parts: (data ?? []).map((row) => mapSparePartRow(row as Record<string, unknown>)),
    isFallback: false,
  };
}

export interface SaveSparePartInput {
  id?: string;
  businessId: string | null;
  sku?: string;
  name: string;
  category: SparePartCategory;
  compatibleBrands: string[];
  stockQty: number;
  lowStockThreshold: number;
  unitCost: number;
  sellingPrice: number;
}

export async function saveSparePart(
  input: SaveSparePartInput,
  isFallbackMode: boolean
): Promise<{ part: SparePart; isFallback: boolean }> {
  const validationError = validateSparePartInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const now = new Date().toISOString();
  const cleanSku = input.sku?.trim() || null;
  const cleanName = input.name.trim();

  const saveLocal = (): { part: SparePart; isFallback: boolean } => {
    const current = readLocalParts(input.businessId);
    let saved: SparePart;
    let next: SparePart[];
    if (input.id) {
      saved = {
        id: input.id,
        businessId: input.businessId ?? 'preview-business',
        sku: cleanSku,
        name: cleanName,
        category: input.category,
        compatibleBrands: input.compatibleBrands,
        stockQty: input.stockQty,
        lowStockThreshold: input.lowStockThreshold,
        unitCost: input.unitCost,
        sellingPrice: input.sellingPrice,
        updatedAt: now,
        createdAt: current.find((p) => p.id === input.id)?.createdAt ?? now,
      };
      next = current.map((p) => (p.id === input.id ? saved : p));
    } else {
      saved = {
        id: `part-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        businessId: input.businessId ?? 'preview-business',
        sku: cleanSku,
        name: cleanName,
        category: input.category,
        compatibleBrands: input.compatibleBrands,
        stockQty: input.stockQty,
        lowStockThreshold: input.lowStockThreshold,
        unitCost: input.unitCost,
        sellingPrice: input.sellingPrice,
        updatedAt: now,
        createdAt: now,
      };
      next = [saved, ...current];
    }
    writeLocalParts(next);
    return { part: saved, isFallback: true };
  };

  if (!supabase || !input.businessId || isFallbackMode) {
    return saveLocal();
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('spare_parts')
      .update({
        sku: cleanSku,
        name: cleanName,
        category: input.category,
        compatible_brands: input.compatibleBrands,
        stock_qty: input.stockQty,
        low_stock_threshold: input.lowStockThreshold,
        unit_cost: input.unitCost,
        selling_price: input.sellingPrice,
      })
      .eq('id', input.id)
      .eq('business_id', input.businessId)
      .select('*')
      .single();

    if (error) {
      if (isMissingSchemaError(error)) return saveLocal();
      throw new Error(error.message);
    }
    return { part: mapSparePartRow(data as Record<string, unknown>), isFallback: false };
  }

  const { data, error } = await supabase
    .from('spare_parts')
    .insert({
      business_id: input.businessId,
      sku: cleanSku,
      name: cleanName,
      category: input.category,
      compatible_brands: input.compatibleBrands,
      stock_qty: input.stockQty,
      low_stock_threshold: input.lowStockThreshold,
      unit_cost: input.unitCost,
      selling_price: input.sellingPrice,
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) return saveLocal();
    throw new Error(error.message);
  }
  return { part: mapSparePartRow(data as Record<string, unknown>), isFallback: false };
}

export async function restockSparePart(
  part: SparePart,
  addQty: number,
  isFallbackMode: boolean
): Promise<{ part: SparePart; isFallback: boolean }> {
  if (!Number.isInteger(addQty) || addQty <= 0) {
    throw new Error('Restock quantity must be a positive whole number.');
  }
  const newQty = part.stockQty + addQty;
  return saveSparePart(
    {
      id: part.id,
      businessId: part.businessId,
      sku: part.sku ?? undefined,
      name: part.name,
      category: part.category,
      compatibleBrands: part.compatibleBrands,
      stockQty: newQty,
      lowStockThreshold: part.lowStockThreshold,
      unitCost: part.unitCost,
      sellingPrice: part.sellingPrice,
    },
    isFallbackMode
  );
}

export async function deleteSparePart(
  businessId: string | null,
  partId: string,
  isFallbackMode: boolean
): Promise<void> {
  if (!supabase || !businessId || isFallbackMode) {
    writeLocalParts(readLocalParts(businessId).filter((p) => p.id !== partId));
    return;
  }

  const { error } = await supabase
    .from('spare_parts')
    .delete()
    .eq('id', partId)
    .eq('business_id', businessId);

  if (error) {
    if (error.code === '23503') {
      throw new Error('This part has already been used on a repair job and cannot be deleted.');
    }
    throw new Error(error.message);
  }
}

export async function listJobPartsUsed(
  businessId: string | null,
  repairJobId: string
): Promise<{ items: JobPartUsed[]; isFallback: boolean }> {
  const localItems = () => readLocalJobParts().filter((i) => i.repairJobId === repairJobId);

  if (!supabase || !businessId) {
    return { items: localItems(), isFallback: true };
  }

  const { data, error } = await supabase
    .from('job_parts_used')
    .select('id, business_id, repair_job_id, spare_part_id, qty_used, unit_price, created_at, spare_parts(name, sku, category)')
    .eq('business_id', businessId)
    .eq('repair_job_id', repairJobId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { items: localItems(), isFallback: true };
    }
    throw new Error(error.message);
  }

  const items: JobPartUsed[] = (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const partMeta = (r.spare_parts ?? {}) as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      businessId: String(r.business_id ?? ''),
      repairJobId: String(r.repair_job_id ?? ''),
      sparePartId: String(r.spare_part_id ?? ''),
      partName: String(partMeta.name ?? 'Spare Part'),
      sku: typeof partMeta.sku === 'string' ? partMeta.sku : null,
      category: normalizeCategory(partMeta.category),
      qtyUsed: Number(r.qty_used ?? 0),
      unitPrice: Number(r.unit_price ?? 0),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    };
  });

  return { items, isFallback: false };
}

export async function useSparePartOnJob(input: {
  businessId: string | null;
  repairJobId: string;
  part: SparePart;
  qty: number;
  isFallbackMode: boolean;
}): Promise<{
  usage: JobPartUsed;
  remainingStock: number;
  isLowStockAlert: boolean;
  isFallback: boolean;
}> {
  if (!Number.isInteger(input.qty) || input.qty <= 0) {
    throw new Error('Quantity must be a positive whole number.');
  }

  const applyLocal = () => {
    const parts = readLocalParts(input.businessId);
    const target = parts.find((p) => p.id === input.part.id);
    if (!target) throw new Error('Spare part not found in inventory.');
    if (target.stockQty < input.qty) {
      throw new Error(`Insufficient stock for ${target.name}. Available: ${target.stockQty}.`);
    }
    const remainingStock = target.stockQty - input.qty;
    const now = new Date().toISOString();
    const updatedParts = parts.map((p) =>
      p.id === target.id ? { ...p, stockQty: remainingStock, updatedAt: now } : p
    );
    writeLocalParts(updatedParts);

    const usage: JobPartUsed = {
      id: `jpu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      businessId: input.businessId ?? 'preview-business',
      repairJobId: input.repairJobId,
      sparePartId: target.id,
      partName: target.name,
      sku: target.sku,
      category: target.category,
      qtyUsed: input.qty,
      unitPrice: target.sellingPrice,
      createdAt: now,
    };
    writeLocalJobParts([usage, ...readLocalJobParts()]);
    return {
      usage,
      remainingStock,
      isLowStockAlert: isLowStock({
        stockQty: remainingStock,
        lowStockThreshold: target.lowStockThreshold,
      }),
      isFallback: true,
    };
  };

  if (!supabase || !input.businessId || input.isFallbackMode) {
    return applyLocal();
  }

  const { data, error } = await supabase.rpc('use_spare_part_on_job', {
    p_business_id: input.businessId,
    p_job_id: input.repairJobId,
    p_part_id: input.part.id,
    p_qty: input.qty,
  });

  if (error) {
    if (isMissingSchemaError(error)) {
      return applyLocal();
    }
    throw new Error(error.message);
  }

  const obj = (data ?? {}) as Record<string, unknown>;
  const remainingStock = Number(obj.remaining_stock ?? Math.max(0, input.part.stockQty - input.qty));
  const usage: JobPartUsed = {
    id: String(obj.usage_id ?? ''),
    businessId: input.businessId,
    repairJobId: input.repairJobId,
    sparePartId: String(obj.spare_part_id ?? input.part.id),
    partName: String(obj.part_name ?? input.part.name),
    sku: typeof obj.sku === 'string' ? obj.sku : input.part.sku,
    category: normalizeCategory(obj.category ?? input.part.category),
    qtyUsed: Number(obj.qty_used ?? input.qty),
    unitPrice: Number(obj.unit_price ?? input.part.sellingPrice),
    createdAt: String(obj.created_at ?? new Date().toISOString()),
  };

  return {
    usage,
    remainingStock,
    isLowStockAlert: Boolean(obj.is_low_stock),
    isFallback: false,
  };
}

export async function submitJobReview(input: {
  token: string;
  rating: number;
  feedback?: string;
  customerDisplayName?: string;
  previewBusinessId?: string;
  previewJobId?: string;
}): Promise<{ review: ShopReview; isFallback: boolean }> {
  const rating = Math.round(input.rating);
  if (rating < 1 || rating > 5) {
    throw new Error('Please choose a rating between 1 and 5 stars.');
  }
  const cleanFeedback = input.feedback?.trim() || null;

  const saveLocal = () => {
    const existing = readLocalReviews();
    if (existing[input.token]) {
      throw new Error('A verified review has already been submitted for this repair.');
    }
    const review: ShopReview = {
      id: `rev-${Date.now().toString(36)}`,
      businessId: input.previewBusinessId,
      repairJobId: input.previewJobId,
      rating,
      feedback: cleanFeedback,
      customerDisplayName: input.customerDisplayName?.trim() || 'Verified Customer',
      createdAt: new Date().toISOString(),
    };
    writeLocalReviews({ ...existing, [input.token]: review });
    return { review, isFallback: true };
  };

  if (!supabase) {
    return saveLocal();
  }

  const { data, error } = await supabase.rpc('submit_job_review', {
    p_token: input.token,
    p_rating: rating,
    p_feedback: cleanFeedback,
  });

  if (error) {
    if (isMissingSchemaError(error)) {
      return saveLocal();
    }
    throw new Error(error.message);
  }

  const obj = (data ?? {}) as Record<string, unknown>;
  const status = String(obj.status ?? '');
  if (status !== 'ok') {
    throw new Error(String(obj.message ?? 'Could not submit your review right now.'));
  }

  const r = (obj.review ?? {}) as Record<string, unknown>;
  return {
    isFallback: false,
    review: {
      id: String(r.id ?? ''),
      rating: Number(r.rating ?? rating),
      feedback: typeof r.feedback === 'string' ? r.feedback : null,
      customerDisplayName: String(r.customer_display_name ?? 'Verified Customer'),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    },
  };
}
