import {
  DEFAULT_LOCAL_BRAND_IDS,
  SEED_BRANDS,
  SEED_OWNER_BOOKINGS,
  SEED_PUBLIC_SHOPS,
} from '../data/phase8Seed';
import { supabase } from '../lib/supabase';
import type {
  BookingConfirmation,
  BookingStatus,
  Brand,
  BrandCategory,
  PublicRepairShop,
  RepairBooking,
} from '../types';
import {
  filterLocalShops,
  formatBookingReference,
} from '../utils/phase8Helpers';
import { enrichShopsWithPreviewRatings, getPreviewShopRating } from './phase9Service';

const LOCAL_BRANDS_KEY = 'repairproof_phase8_business_brands_v1';
const LOCAL_BOOKINGS_KEY = 'repairproof_phase8_bookings_v1';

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

function readLocalBrandIds(): string[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_BRANDS_KEY);
    if (!raw) return DEFAULT_LOCAL_BRAND_IDS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCAL_BRAND_IDS;
}

function writeLocalBrandIds(ids: string[]) {
  try {
    window.localStorage.setItem(LOCAL_BRANDS_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export function readLocalBookings(): RepairBooking[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_BOOKINGS_KEY);
    if (!raw) return SEED_OWNER_BOOKINGS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as RepairBooking[];
  } catch {
    // ignore storage errors
  }
  return SEED_OWNER_BOOKINGS;
}

function writeLocalBookings(list: RepairBooking[]) {
  try {
    window.localStorage.setItem(LOCAL_BOOKINGS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function mapSupportedBrands(raw: unknown): PublicRepairShop['supportedBrands'] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    const cat = String(obj.category ?? 'both');
    return {
      id: typeof obj.id === 'string' ? obj.id : `br-${idx}`,
      name: String(obj.name ?? ''),
      category: (cat === 'smartphone' || cat === 'laptop' ? cat : 'both') as BrandCategory,
      logoSlug: typeof obj.logo_slug === 'string' ? obj.logo_slug : null,
    };
  });
}

function mapPublicShopRow(raw: Record<string, unknown>): PublicRepairShop {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? 'RepairProof Service Center'),
    phone: String(raw.phone ?? ''),
    addressLine: String(raw.address_line ?? raw.address ?? ''),
    city: String(raw.city ?? ''),
    state: String(raw.state ?? ''),
    pincode: String(raw.pincode ?? ''),
    latitude: typeof raw.latitude === 'number' ? raw.latitude : null,
    longitude: typeof raw.longitude === 'number' ? raw.longitude : null,
    googleMapsUrl: typeof raw.google_maps_url === 'string' ? raw.google_maps_url : null,
    distanceKm: typeof raw.distance_km === 'number' ? raw.distance_km : null,
    avgRating:
      raw.avg_rating !== undefined && raw.avg_rating !== null
        ? Number(raw.avg_rating)
        : 0,
    reviewCount:
      raw.review_count !== undefined && raw.review_count !== null
        ? Number(raw.review_count)
        : 0,
    supportedBrands: mapSupportedBrands(raw.supported_brands),
  };
}

function mapBookingRow(raw: Record<string, unknown>): RepairBooking {
  const statusStr = String(raw.status ?? 'Pending');
  const status: BookingStatus =
    statusStr === 'Confirmed' || statusStr === 'Checked In' || statusStr === 'Cancelled'
      ? statusStr
      : 'Pending';
  const biz = raw.businesses as Record<string, unknown> | null | undefined;
  return {
    id: String(raw.id ?? ''),
    businessId: String(raw.business_id ?? ''),
    shopName: biz ? String(biz.name ?? '') : undefined,
    shopAddress: biz
      ? [biz.address_line ?? biz.address, biz.city, biz.state, biz.pincode]
          .filter((x) => typeof x === 'string' && x.trim().length > 0)
          .join(', ')
      : undefined,
    shopPhone: biz && typeof biz.phone === 'string' ? biz.phone : undefined,
    shopGoogleMapsUrl:
      biz && typeof biz.google_maps_url === 'string' ? biz.google_maps_url : null,
    customerUserId: typeof raw.customer_user_id === 'string' ? raw.customer_user_id : null,
    customerName: String(raw.customer_name ?? ''),
    customerPhone: String(raw.customer_phone ?? ''),
    customerEmail: typeof raw.customer_email === 'string' ? raw.customer_email : null,
    deviceType: raw.device_type === 'laptop' ? 'laptop' : 'smartphone',
    brandName: String(raw.brand_name ?? ''),
    model: String(raw.model ?? ''),
    reportedIssue: String(raw.reported_issue ?? ''),
    preferredDropoffDate: String(raw.preferred_dropoff_date ?? ''),
    preferredDropoffSlot: String(raw.preferred_dropoff_slot ?? ''),
    status,
    convertedRepairJobId:
      typeof raw.converted_repair_job_id === 'string' ? raw.converted_repair_job_id : null,
    createdAt: String(raw.created_at ?? new Date().toISOString()),
  };
}

/**
 * Load all active brands from the master catalog (or seed fallback before migration 006).
 */
export async function listBrands(): Promise<{
  brands: Brand[];
  isFallback: boolean;
}> {
  if (!supabase) return { brands: SEED_BRANDS, isFallback: true };
  const { data, error } = await supabase
    .from('brands')
    .select('id, name, category, logo_slug, is_active')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { brands: SEED_BRANDS, isFallback: true };
    }
    throw new Error(error.message);
  }

  const rows = (data ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    category: (r.category === 'smartphone' || r.category === 'laptop'
      ? r.category
      : 'both') as BrandCategory,
    logoSlug: typeof r.logo_slug === 'string' ? r.logo_slug : null,
    isActive: Boolean(r.is_active),
  }));
  return { brands: rows.length > 0 ? rows : SEED_BRANDS, isFallback: rows.length === 0 };
}

/**
 * Fetch the selected brand IDs for an owner's workspace.
 */
export async function fetchBusinessBrandIds(businessId: string | null): Promise<{
  brandIds: string[];
  isFallback: boolean;
}> {
  if (!supabase || !businessId) {
    return { brandIds: readLocalBrandIds(), isFallback: true };
  }
  const { data, error } = await supabase
    .from('business_brands')
    .select('brand_id')
    .eq('business_id', businessId);

  if (error) {
    if (isMissingSchemaError(error)) {
      return { brandIds: readLocalBrandIds(), isFallback: true };
    }
    throw new Error(error.message);
  }

  return { brandIds: (data ?? []).map((r) => String(r.brand_id)), isFallback: false };
}

/**
 * Save owner-selected brand IDs safely by diffing against existing rows in `business_brands`.
 */
export async function saveBusinessBrands(
  businessId: string | null,
  selectedBrandIds: string[],
  isFallbackMode: boolean
): Promise<{ isFallback: boolean }> {
  const uniqueIds = Array.from(new Set(selectedBrandIds));
  if (!supabase || !businessId || isFallbackMode) {
    writeLocalBrandIds(uniqueIds);
    return { isFallback: true };
  }

  const { data: existingRows, error: readErr } = await supabase
    .from('business_brands')
    .select('brand_id')
    .eq('business_id', businessId);

  if (readErr) {
    if (isMissingSchemaError(readErr)) {
      writeLocalBrandIds(uniqueIds);
      return { isFallback: true };
    }
    throw new Error(readErr.message);
  }

  const existingSet = new Set((existingRows ?? []).map((r) => String(r.brand_id)));
  const targetSet = new Set(uniqueIds);

  const toInsert = uniqueIds
    .filter((id) => !existingSet.has(id))
    .map((brand_id) => ({ business_id: businessId, brand_id }));
  const toDelete = Array.from(existingSet).filter((id) => !targetSet.has(id));

  if (toInsert.length > 0) {
    const { error: insErr } = await supabase.from('business_brands').insert(toInsert);
    if (insErr) throw new Error(insErr.message);
  }

  if (toDelete.length > 0) {
    const { error: delErr } = await supabase
      .from('business_brands')
      .delete()
      .eq('business_id', businessId)
      .in('brand_id', toDelete);
    if (delErr) throw new Error(delErr.message);
  }

  return { isFallback: false };
}

/**
 * Find publicly listed repair shops near coordinates using Haversine SQL RPC.
 */
export async function discoverRepairShops(options: {
  coords: { lat: number; lng: number } | null;
  radiusKm: number;
  query?: string;
  brand?: string;
  category?: 'all' | 'smartphone' | 'laptop';
}): Promise<{ shops: PublicRepairShop[]; isFallback: boolean; error?: string }> {
  const categoryArg =
    options.category === 'smartphone' || options.category === 'laptop'
      ? options.category
      : null;
  const brandArg = options.brand?.trim() || null;

  if (!supabase) {
    return {
      shops: enrichShopsWithPreviewRatings(
        filterLocalShops(SEED_PUBLIC_SHOPS, {
          query: options.query,
          category: options.category,
          brand: options.brand,
          userCoords: options.coords,
          radiusKm: options.radiusKm,
        })
      ),
      isFallback: true,
    };
  }

  if (options.coords) {
    const { data, error } = await supabase.rpc('find_nearby_repair_shops', {
      p_lat: options.coords.lat,
      p_lng: options.coords.lng,
      p_radius_km: options.radiusKm,
      p_brand: brandArg,
      p_category: categoryArg,
    });
    if (error) {
      if (isMissingSchemaError(error)) {
        return {
          shops: enrichShopsWithPreviewRatings(
            filterLocalShops(SEED_PUBLIC_SHOPS, {
              query: options.query,
              category: options.category,
              brand: options.brand,
              userCoords: options.coords,
              radiusKm: options.radiusKm,
            })
          ),
          isFallback: true,
        };
      }
      return { shops: [], isFallback: false, error: error.message };
    }
    const rows = Array.isArray(data)
      ? data.map((r) => mapPublicShopRow((r ?? {}) as Record<string, unknown>))
      : [];
    return { shops: rows, isFallback: false };
  }

  const { data, error } = await supabase.rpc('search_public_repair_shops', {
    p_query: options.query?.trim() || null,
    p_brand: brandArg,
    p_category: categoryArg,
  });

  if (error) {
    if (isMissingSchemaError(error)) {
      return {
        shops: enrichShopsWithPreviewRatings(
          filterLocalShops(SEED_PUBLIC_SHOPS, {
            query: options.query,
            category: options.category,
            brand: options.brand,
            userCoords: null,
            radiusKm: options.radiusKm,
          })
        ),
        isFallback: true,
      };
    }
    return { shops: [], isFallback: false, error: error.message };
  }

  const rows = Array.isArray(data)
    ? data.map((r) => mapPublicShopRow((r ?? {}) as Record<string, unknown>))
    : [];
  return { shops: rows, isFallback: false };
}

/**
 * Load a single publicly listed shop's details & supported brands for `/shops/:shopId/book`.
 */
export async function fetchPublicShopDetail(shopId: string): Promise<{
  shop: PublicRepairShop | null;
  isFallback: boolean;
}> {
  const rawLocalMatch = SEED_PUBLIC_SHOPS.find((s) => s.id === shopId) ?? null;
  const localMatch = rawLocalMatch
    ? { ...rawLocalMatch, ...getPreviewShopRating(rawLocalMatch.id) }
    : null;

  if (!supabase || shopId.startsWith('shop-')) {
    return { shop: localMatch, isFallback: true };
  }

  const { data, error } = await supabase.rpc('get_public_shop_detail', {
    p_business_id: shopId,
  });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { shop: localMatch, isFallback: true };
    }
    throw new Error(error.message);
  }

  if (!data || typeof data !== 'object') {
    return { shop: null, isFallback: false };
  }

  return {
    shop: mapPublicShopRow(data as Record<string, unknown>),
    isFallback: false,
  };
}

/**
 * Submit a customer self-service drop-off booking (guest or logged-in customer).
 */
export async function submitRepairBooking(input: {
  shop: PublicRepairShop;
  customerUserId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deviceType: 'smartphone' | 'laptop';
  brandName: string;
  model: string;
  reportedIssue: string;
  preferredDropoffDate: string;
  preferredDropoffSlot: string;
  isFallbackShop?: boolean;
}): Promise<{ confirmation: BookingConfirmation; isFallback: boolean }> {
  const saveLocal = (): { confirmation: BookingConfirmation; isFallback: boolean } => {
    const id = `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const record: RepairBooking = {
      id,
      businessId: input.shop.id,
      shopName: input.shop.name,
      shopAddress: [input.shop.addressLine, input.shop.city, input.shop.state, input.shop.pincode]
        .filter(Boolean)
        .join(', '),
      shopPhone: input.shop.phone,
      shopGoogleMapsUrl: input.shop.googleMapsUrl,
      customerUserId: input.customerUserId ?? null,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      customerEmail: input.customerEmail?.trim() || null,
      deviceType: input.deviceType,
      brandName: input.brandName.trim(),
      model: input.model.trim(),
      reportedIssue: input.reportedIssue.trim(),
      preferredDropoffDate: input.preferredDropoffDate,
      preferredDropoffSlot: input.preferredDropoffSlot,
      status: 'Pending',
      convertedRepairJobId: null,
      createdAt: now,
    };
    const existing = readLocalBookings();
    writeLocalBookings([record, ...existing]);
    return {
      isFallback: true,
      confirmation: {
        id,
        referenceCode: formatBookingReference(id),
        status: 'Pending',
        preferredDropoffDate: record.preferredDropoffDate,
        preferredDropoffSlot: record.preferredDropoffSlot,
        createdAt: now,
        shop: {
          id: input.shop.id,
          name: input.shop.name,
          phone: input.shop.phone,
          addressLine: input.shop.addressLine,
          city: input.shop.city,
          state: input.shop.state,
          pincode: input.shop.pincode,
          latitude: input.shop.latitude,
          longitude: input.shop.longitude,
          googleMapsUrl: input.shop.googleMapsUrl,
        },
      },
    };
  };

  if (!supabase || input.isFallbackShop || input.shop.id.startsWith('shop-')) {
    return saveLocal();
  }

  const { data, error } = await supabase.rpc('create_repair_booking', {
    p_business_id: input.shop.id,
    p_customer_name: input.customerName.trim(),
    p_customer_phone: input.customerPhone.trim(),
    p_customer_email: input.customerEmail?.trim() || null,
    p_device_type: input.deviceType,
    p_brand_name: input.brandName.trim(),
    p_model: input.model.trim(),
    p_reported_issue: input.reportedIssue.trim(),
    p_preferred_dropoff_date: input.preferredDropoffDate,
    p_preferred_dropoff_slot: input.preferredDropoffSlot,
  });

  if (error) {
    if (isMissingSchemaError(error)) {
      return saveLocal();
    }
    throw new Error(error.message);
  }

  const obj = (data ?? {}) as Record<string, unknown>;
  const shopObj = (obj.shop ?? {}) as Record<string, unknown>;
  return {
    isFallback: false,
    confirmation: {
      id: String(obj.id ?? ''),
      referenceCode: String(obj.reference_code ?? formatBookingReference(String(obj.id ?? ''))),
      status: (obj.status === 'Confirmed' ? 'Confirmed' : 'Pending') as BookingStatus,
      preferredDropoffDate: String(obj.preferred_dropoff_date ?? input.preferredDropoffDate),
      preferredDropoffSlot: String(obj.preferred_dropoff_slot ?? input.preferredDropoffSlot),
      createdAt: String(obj.created_at ?? new Date().toISOString()),
      shop: {
        id: String(shopObj.id ?? input.shop.id),
        name: String(shopObj.name ?? input.shop.name),
        phone: String(shopObj.phone ?? input.shop.phone),
        addressLine: String(shopObj.address_line ?? input.shop.addressLine),
        city: String(shopObj.city ?? input.shop.city),
        state: String(shopObj.state ?? input.shop.state),
        pincode: String(shopObj.pincode ?? input.shop.pincode),
        latitude: typeof shopObj.latitude === 'number' ? shopObj.latitude : input.shop.latitude,
        longitude: typeof shopObj.longitude === 'number' ? shopObj.longitude : input.shop.longitude,
        googleMapsUrl:
          typeof shopObj.google_maps_url === 'string'
            ? shopObj.google_maps_url
            : input.shop.googleMapsUrl,
      },
    },
  };
}

/**
 * List incoming drop-off bookings for the signed-in owner's workspace.
 */
export async function listBusinessBookings(businessId: string | null): Promise<{
  bookings: RepairBooking[];
  isFallback: boolean;
}> {
  if (!supabase || !businessId) {
    return { bookings: readLocalBookings(), isFallback: true };
  }

  const { data, error } = await supabase
    .from('repair_bookings')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { bookings: readLocalBookings(), isFallback: true };
    }
    throw new Error(error.message);
  }

  return {
    bookings: (data ?? []).map((r) => mapBookingRow(r as Record<string, unknown>)),
    isFallback: false,
  };
}

/**
 * List a logged-in customer's own drop-off bookings.
 */
export async function listMyCustomerBookings(userId: string, email?: string | null): Promise<{
  bookings: RepairBooking[];
  isFallback: boolean;
}> {
  const localFilter = () =>
    readLocalBookings().filter(
      (b) =>
        b.customerUserId === userId ||
        (email && b.customerEmail && b.customerEmail.toLowerCase() === email.toLowerCase())
    );

  if (!supabase) {
    return { bookings: localFilter(), isFallback: true };
  }

  const { data, error } = await supabase
    .from('repair_bookings')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { bookings: localFilter(), isFallback: true };
    }
    return { bookings: [], isFallback: false };
  }

  const rows = (data ?? []).map((r) => mapBookingRow(r as Record<string, unknown>));
  const own = rows.filter(
    (b) =>
      b.customerUserId === userId ||
      (email && b.customerEmail && b.customerEmail.toLowerCase() === email.toLowerCase())
  );
  return { bookings: own, isFallback: false };
}

/**
 * Update a booking's status (owner action: Confirm or Cancel).
 */
export async function updateBookingStatus(
  bookingId: string,
  status: BookingStatus,
  isFallbackMode: boolean,
  convertedRepairJobId?: string | null
): Promise<void> {
  if (!supabase || isFallbackMode) {
    const updated = readLocalBookings().map((b) =>
      b.id === bookingId
        ? {
            ...b,
            status,
            ...(convertedRepairJobId !== undefined
              ? { convertedRepairJobId }
              : {}),
          }
        : b
    );
    writeLocalBookings(updated);
    return;
  }

  const { error } = await supabase
    .from('repair_bookings')
    .update({ status })
    .eq('id', bookingId);

  if (error) throw new Error(error.message);
}

/**
 * Convert an owner's drop-off booking into a live repair job (`convert_booking_to_job` RPC).
 */
export async function convertBookingToJobRpc(bookingId: string): Promise<{
  repairJobId: string;
  repairNumber: string;
  customerId: string;
}> {
  if (!supabase) {
    throw new Error('Supabase not configured');
  }
  const { data, error } = await supabase.rpc('convert_booking_to_job', {
    p_booking_id: bookingId,
  });
  if (error) throw new Error(error.message);
  const obj = (data ?? {}) as Record<string, unknown>;
  return {
    repairJobId: String(obj.repair_job_id ?? ''),
    repairNumber: String(obj.repair_number ?? ''),
    customerId: String(obj.customer_id ?? ''),
  };
}
